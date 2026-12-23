"""Compare two Hugo multihost builds and reject new broken links and collisions."""

from collections import Counter
import gzip
from hashlib import sha256
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import sys
from time import perf_counter
from unicodedata import normalize
from urllib.parse import parse_qs, quote, unquote, urljoin, urlsplit
from xml.etree import ElementTree

HOSTS = {
    "es": "fisiquimicamente.com",
    "en": "physichemically.com",
    "ca": "fisiquimicament.com",
}
LANGUAGES = {host: lang for lang, host in HOSTS.items()}
ROOT_FILES = ("_headers", "_redirects", "index.xml",
              "manifest.webmanifest", "robots.txt", "sitemap.xml")
FEATURED_IMAGES = {
    "tabla-periodica-elementos": ("featured.jpg", "2020/08/23", {
        "es": "tabla-periodica-de-los-elementos", "en": "periodic-table-of-elements",
        "ca": "taula-periodica-dels-elements",
    }),
    "hola-mundo": ("featured.webp", "2020/04/28", {
        "es": "hola-mundo", "en": "hello-world", "ca": "hola-mon",
    }),
}
META = {"description", "robots", "og:title", "og:description", "og:url", "og:image",
        "twitter:card", "twitter:title", "twitter:description", "twitter:image"}
RESOURCE_ATTRS = {
    "audio": ("src",), "embed": ("src",), "iframe": ("src", "data-phet-src"),
    "img": ("src",), "input": ("data-search-client",), "object": ("data",), "script": ("src",),
    "source": ("src",), "track": ("src",), "video": ("src", "poster"),
}
X_POST = re.compile(r"https://x\.com/([A-Za-z0-9_]{1,15})/status/[0-9]+")
X_WARNING = re.compile(r"^WARN\s+Unable to retrieve the X post at ")
X_OEMBED = re.compile(r'https://publish\.x\.com/oembed\?[^"\s]+')
LEGACY_RELATED_TITLES = {"Relacionado", "Related", "Relacionat"}


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = Counter()
        self.duplicate_attributes = Counter()
        self.anchors = set()
        self.links = set()
        self.related_links = []
        self.related_depth = 0
        self.in_related = False
        self.related_heading = None
        self.x_posts = Counter()
        self.x_quote_depth = 0
        self.legacy_x_link = None
        self.legacy_x_text = ""
        self.metadata = {}
        self.refresh = ""
        self.reveal = False
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        self.legacy_x_link = None
        values = {}
        for key, value in attrs:
            if key in values:
                self.duplicate_attributes[tag, key] += 1
            values[key] = value or ""
        if element_id := values.get("id"):
            self.ids[element_id] += 1
        if tag == "a" and (name := values.get("name")):
            self.anchors.add(name)
        keys = RESOURCE_ATTRS.get(tag, ())
        if tag in {"a", "area", "link"}:
            keys = ("href",)
        self.links.update(values[key] for key in (*keys, "data-pdf-url") if values.get(key))
        if tag == "div":
            if self.related_depth:
                self.related_depth += 1
            elif "data-related-links" in values or {"article-widget", "content-widget-hr"} <= set(values.get("class", "").split()):
                self.related_depth = 1
                self.in_related = "data-related-links" in values
        if self.related_depth:
            if tag == "h3" and not self.in_related:
                self.related_heading = []
            if tag == "a" and self.in_related and values.get("href"):
                self.related_links.append(values["href"])
        if tag == "blockquote" and (self.x_quote_depth or "data-x-post" in values or "data-x-quote" in values):
            self.x_quote_depth += 1
        if tag == "a" and (post := X_POST.fullmatch(values.get("href", ""))):
            url = post[0]
            if "data-x-fallback" in values:
                self.x_posts[url, values["data-x-fallback"]] += 1
            elif self.x_quote_depth:
                self.x_posts[url, "quote"] += 1
            elif len(attrs) == 1:
                # The earlier shortcode used a bare link with the account name.
                self.legacy_x_link = (url, "@" + post[1])
                self.legacy_x_text = ""
        if tag == "link" and values.get("href"):
            self.reveal |= "data-reveal-style" in values
            if values.get("rel") == "canonical":
                self.metadata.setdefault("canonical", []).append(values["href"])
            if values.get("rel") == "alternate" and values.get("hreflang"):
                self.metadata.setdefault("hreflang", []).append([values["hreflang"], values["href"]])
        if tag == "meta":
            key = values.get("property", values.get("name", "")).lower()
            if key in META:
                self.metadata.setdefault(key, []).append(values.get("content", ""))
            if values.get("http-equiv", "").lower() == "refresh":
                match = re.search(r";\s*url\s*=\s*(.+)", values.get("content", ""), re.I)
                if match:
                    self.refresh = match[1].strip().strip("\"'")

    def handle_data(self, data):
        if self.related_heading is not None:
            self.related_heading.append(data)
        if self.legacy_x_link:
            self.legacy_x_text += data

    def handle_endtag(self, tag):
        if tag == "h3" and self.related_heading is not None:
            self.in_related = "".join(self.related_heading).strip() in LEGACY_RELATED_TITLES
            self.related_heading = None
        if tag == "div" and self.related_depth:
            self.related_depth -= 1
            if not self.related_depth:
                self.in_related = False
                self.related_heading = None
        if tag == "blockquote" and self.x_quote_depth:
            self.x_quote_depth -= 1
        if tag == "a" and self.legacy_x_link:
            url, label = self.legacy_x_link
            if self.legacy_x_text == label:
                self.x_posts[url, "legacy-link"] += 1
            self.legacy_x_link = None


def public_url(lang, file):
    route = re.sub(r"(^|/)index\.html$", r"\1", file)
    return f"https://{HOSTS[lang]}/{quote(route)}"


def internal_url(source, href):
    url = urlsplit(urljoin(source, href))
    if url.scheme not in {"http", "https"} or url.hostname not in LANGUAGES:
        return None
    fragment = unquote(url.fragment).partition(":~:")[0]
    return LANGUAGES[url.hostname], normalize("NFC", unquote(url.path or "/")), fragment


def search_records(index, directory):
    if index.get("records") is not None:
        return "embedded", index["records"]

    buckets = index.get("recordBuckets")
    size = index.get("recordBucketSize")
    total = len(index["lens"])
    if type(size) is not int or size < 1 or not isinstance(buckets, list) or len(buckets) != (total + size - 1) // size:
        raise ValueError("Número o tamaño inválido de bloques de registros")
    records = []
    for name in buckets:
        if not isinstance(name, str) or not re.fullmatch(r"[a-zA-Z0-9_.-]+\.json", name):
            raise ValueError("Nombre inválido de bloque de registros")
        try:
            chunk = json.loads((directory / name).read_bytes())
        except (OSError, ValueError) as error:
            raise ValueError(f"No se pudo leer el bloque {name}") from error
        if not isinstance(chunk, list) or len(chunk) != min(size, total - len(records)):
            raise ValueError(f"Número inválido de registros en {name}")
        records.extend(chunk)
    return "buckets", records


def search_destinations(index, links, directory):
    storage, records = search_records(index, directory)
    if not isinstance(records, list) or len(records) != len(index["lens"]):
        raise ValueError("El número de registros no coincide con lens")
    offsets = index.get("pageOffsets")
    if offsets is None and len(records) == len(links):
        offsets = list(range(len(links)))
    if (not isinstance(offsets, list) or len(offsets) != len(links)
            or any(type(offset) is not int for offset in offsets)
            or offsets[0] != 0 or offsets[-1] >= len(records)
            or any(a >= b for a, b in zip(offsets, offsets[1:]))):
        raise ValueError("Los desplazamientos de página no corresponden a los registros")

    destinations = set(links)
    fragments = 0
    for url, start, end in zip(links, offsets, [*offsets[1:], len(records)]):
        for number in range(start, end):
            record = records[number]
            if not isinstance(record, list) or not record or not isinstance(record[0], str):
                raise ValueError(f"Ancla inválida en el registro {number}")
            anchor = record[0]
            if anchor:
                destinations.add(f"{url}#{anchor}")
                fragments += 1
    return destinations, {"storage": storage, "pages": len(links), "records": len(records), "fragments": fragments}


class Build:
    def __init__(self, output, log):
        self.issues = Counter()
        self.files = {}
        self.pages = {}
        self.redirects = {}
        self.artifacts = {}
        self.sitemaps = {}
        self.search_links = {}
        self.search_index = {}
        self.edges = Counter()
        self.x_warnings = 0
        self.x_warning_urls = set()
        for lang in HOSTS:
            root = output / lang
            self.files[lang] = {
                normalize("NFC", file.relative_to(root).as_posix()): file
                for file in root.rglob("*") if file.is_file()
            }
            self.artifacts[lang] = {
                name: sha256((root / name).read_bytes()).hexdigest()
                for name in ROOT_FILES
            }
            self.pages[lang] = {
                name: Page(file) for name, file in self.files[lang].items()
                if name.endswith(".html")
            }
            for name in ("index.html", "404.html"):
                if name not in self.pages[lang]:
                    raise ValueError(f"Falta {lang}/{name} en {output.name}")
            self.redirects[lang] = self.read_redirects(lang, root / "_redirects")
            sitemap = ElementTree.parse(root / "sitemap.xml")
            self.sitemaps[lang] = [entry.text.strip() for entry in sitemap.findall("{*}url/{*}loc")
                                   if entry.text and entry.text.strip()]
            if not self.sitemaps[lang]:
                raise ValueError(f"{lang}/sitemap.xml no contiene URL en {output.name}")
            self.report_duplicates("URL de sitemap duplicada", f"{lang}/sitemap.xml", self.sitemaps[lang])
            self.search_links[lang] = self.read_search(lang, root)
        for line in log.read_text(encoding="utf-8").splitlines():
            if X_WARNING.match(line):
                self.x_warnings += 1
                if request := X_OEMBED.search(line):
                    self.x_warning_urls.update(parse_qs(urlsplit(request[0]).query).get("url", ()))
            if "Duplicate target paths:" in line:
                paths = line.split("Duplicate target paths:", 1)[1].strip()
                for file, count in re.findall(r"(.+?) \((\d+)\)(?:, |$)", paths):
                    self.issues[("Destino de Hugo duplicado", file, "")] += int(count) - 1
        for lang in HOSTS:
            self.check_pages(lang)

    def report_duplicates(self, kind, source, values):
        for value, count in Counter(values).items():
            if count > 1:
                self.issues[(kind, source, value)] += count - 1

    def read_search(self, lang, root):
        native = "_search/meta.json"
        # The base of the migration can still publish the previous JSON index.
        name = native if (root / native).is_file() else "index.json"
        data = (root / name).read_bytes()
        self.artifacts[lang][name] = sha256(data).hexdigest()
        index = json.loads(data)
        if name != native:
            self.report_duplicates("ID de búsqueda duplicado", f"{lang}/{name}",
                                   [item["objectID"] for item in index])
            return name, {item["relpermalink"] for item in index if item["relpermalink"]}, set()

        if index["lang"] != lang or not index["pages"] or not index["lens"]:
            raise ValueError(f"Índice de búsqueda de Hugo vacío o con idioma incorrecto: {lang}/{name}")
        links = [url for url, _ in index["pages"]]
        self.report_duplicates("URL de búsqueda duplicada", f"{lang}/{name}", links)
        try:
            destinations, inventory = search_destinations(index, links, root / "_search")
        except ValueError as error:
            raise ValueError(f"{lang}/{name}: {error}") from error
        chunks = [chunk[2] for chunk in index.get("chunks") or []]
        self.search_index[lang] = dict(inventory, chunks=sorted(chunks))
        files = chunks + (index.get("recordBuckets") or []) + (index.get("metaBuckets") or [])
        if index.get("facetsFile"):
            files.append(index["facetsFile"])
        return name, destinations, {f"/_search/{file}" for file in files}

    def read_redirects(self, lang, file):
        redirects = {}
        for line in file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            source, target, *status = line.split()
            # The site's generated rules are literal paths; wildcard rules are outside this check.
            if not source.startswith("/") or re.search(r"\*|/:", source):
                continue
            if status and status[0].removesuffix("!") == "200":
                continue
            if source in redirects:
                self.issues[("Origen de redirección duplicado", f"{lang}/_redirects", source)] += 1
            redirects[source] = target
        return redirects

    def link_error(self, target, *, search=False):
        visited = set()
        while target:
            lang, path, fragment = target
            if (lang, path) in visited:
                return "Redirección circular"
            visited.add((lang, path))
            relative = path[1:]
            index = relative.rstrip("/") + "/index.html" if relative else "index.html"
            file = next((name for name in (relative, index, relative + ".html")
                         if name in self.files[lang]), None)
            page = self.pages[lang].get(file)
            redirect = self.redirects[lang].get(path) or (page and page.refresh)
            if redirect:
                target = internal_url(f"https://{HOSTS[lang]}{quote(path)}", redirect)
                if search and (not target or target[0] != lang):
                    return "Destino del índice fuera de la edición"
                if target and fragment and not target[2]:
                    target = (*target[:2], fragment)
                continue
            if not file:
                return "Ruta interna ausente"
            if search and not page:
                return "Destino del índice sin HTML"
            if fragment and page:
                valid = (fragment in page.ids or fragment in page.anchors) if search else valid_fragment(page, fragment)
                if not valid:
                    return "Ancla interna ausente"
            return ""
        return ""

    def check_pages(self, lang):
        for file, page in self.pages[lang].items():
            source = f"{lang}/{file}"
            self.report_duplicates("ID HTML duplicado", source, page.ids.elements())
            for (tag, attribute), count in page.duplicate_attributes.items():
                self.issues["Atributo HTML duplicado", source, f"{tag}[{attribute}]"] += count
            self.check_links(lang, source, public_url(lang, file), page.links | ({page.refresh} - {""}))
        origin = f"https://{HOSTS[lang]}/"
        self.check_links(lang, f"{lang}/sitemap.xml", origin, self.sitemaps[lang])
        index_name, links, assets = self.search_links[lang]
        self.check_links(lang, f"{lang}/{index_name}", origin, links, search=index_name == "_search/meta.json")
        self.check_links(lang, f"{lang}/{index_name}", origin, assets)
        for source, target in self.redirects[lang].items():
            self.check_links(lang, f"{lang}/_redirects:{source}", urljoin(origin, source), [target])

    def check_links(self, lang, label, base, links, *, search=False):
        for href in links:
            try:
                target = internal_url(base, href)
                if search and (not target or target[0] != lang):
                    self.issues["Destino del índice fuera de la edición", label, href] += 1
                    continue
                if not target:
                    continue
                self.edges[lang] += 1
                error = self.link_error(target, search=search)
                if error:
                    edition, route, fragment = target
                    destination = edition + route + ("#" + fragment if fragment else "")
                    self.issues[(error, label, destination)] += 1
            except ValueError:
                self.issues[("URL inválida", label, href)] += 1

    def manifest(self, lang):
        return {
            "files": sorted(self.files[lang]),
            "root_sha256": self.artifacts[lang],
            "metadata": {file: page.metadata for file, page in self.pages[lang].items()
                         if page.metadata},
            "sitemap": sorted(self.sitemaps[lang]),
            "internal_references": self.edges[lang],
            "search_index": self.search_index.get(lang),
        }


def issue_list(issues):
    return [{"kind": kind, "source": source, "target": target, "count": count}
            for (kind, source, target), count in sorted(issues.items())]


def related_changes(before, after):
    changes = []
    for file in sorted(before.keys() | after.keys()):
        left = before[file].related_links if file in before else []
        right = after[file].related_links if file in after else []
        if left != right:
            kind = "order" if Counter(left) == Counter(right) else "destinations"
            changes.append({"page": file, "kind": kind, "base": left, "candidate": right})
    return changes


def x_post_inventory(build):
    report = {"warnings": build.x_warnings, "quotes": 0, "fallbacks": []}
    references = Counter()
    for lang, pages in build.pages.items():
        for file, page in sorted(pages.items()):
            source = f"{lang}/{file}"
            for (post, state), count in sorted(page.x_posts.items()):
                references[source, post] += count
                if state == "quote":
                    report["quotes"] += count
                else:
                    if state == "legacy-link":
                        state = "request-error" if post in build.x_warning_urls else "unknown-legacy"
                    report["fallbacks"].append({"source": source, "post": post, "reason": state, "count": count})
    return report, references


def compare_x_posts(before, after):
    base, base_references = x_post_inventory(before)
    candidate, candidate_references = x_post_inventory(after)
    removed = [
        {"source": source, "post": post, "count": count}
        for (source, post), count in sorted((base_references - candidate_references).items())
    ]
    return {"base": base, "candidate": candidate, "removed": removed}


def x_post_summary(report):
    lines = ["", "### Citas de X", "",
             "| Compilación | Avisos de Hugo | Citas publicadas | Enlaces alternativos | Páginas afectadas |",
             "| --- | ---: | ---: | ---: | ---: |"]
    details = []
    reasons = {
        "request-error": "Fallo al recuperar el recurso",
        "not-found": "Publicación no disponible",
        "invalid-response": "Respuesta ilegible",
        "missing-quote": "Respuesta sin texto de la cita",
        "unknown-legacy": "Enlace de la plantilla anterior sin causa identificada",
    }
    for name, label in (("base", "Base"), ("candidate", "Candidato")):
        tree = report[name]
        fallbacks = tree["fallbacks"]
        total = sum(item["count"] for item in fallbacks)
        pages = len({item["source"] for item in fallbacks})
        lines.append(f"| {label} | {tree['warnings']} | {tree['quotes']} | {total} | {pages} |")
    for name, label in (("base", "Base"), ("candidate", "Candidato"), ("removed", "Ausentes en el candidato")):
        entries = report[name] if name == "removed" else report[name]["fallbacks"]
        if not entries:
            continue
        details.extend(["", "<details>", f"<summary>{label} · {len(entries)} entradas</summary>", ""])
        for entry in entries:
            lang, file = entry["source"].split("/", 1)
            reason = "Referencia ausente" if name == "removed" else reasons.get(entry["reason"], "Causa sin identificar")
            details.append(f"- [{lang.upper()} {quote(file)}]({public_url(lang, file)}) · "
                           f"[Publicación]({entry['post']}) · {reason} · {entry['count']}")
        details.extend(["", "</details>"])
    return lines, details


def valid_fragment(page, fragment):
    if page.reveal and fragment.startswith("/"):
        fragment = fragment[1:]
        # Reveal interprets numeric fragments as slide coordinates, independently of HTML IDs.
        if re.fullmatch(r"\d+(?:/\d+){0,2}", fragment):
            return True
    return fragment.lower() == "top" or fragment in page.ids or fragment in page.anchors


def sha256_if_file(path):
    return sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def check_featured_images(source, output):
    checks = []
    for bundle, (filename, date, slugs) in FEATURED_IMAGES.items():
        extension = Path(filename).suffix
        sources = {lang: Path("content", lang, "blog", bundle, f"featured-{lang}{extension}")
                   for lang in ("es", "en")}
        expected = {lang: sha256_if_file(source / path) for lang, path in sources.items()}
        for lang, slug in slugs.items():
            source_lang = "en" if lang == "ca" else lang
            artifact = Path(lang, "blog", date, slug, filename)
            actual = sha256_if_file(output / artifact)
            other_lang = "es" if source_lang == "en" else "en"
            error = None
            if expected[source_lang] is None:
                error = f"Falta la fuente `{sources[source_lang].as_posix()}`."
            elif actual is None:
                error = "Falta la portada en los archivos generados."
            elif actual != expected[source_lang]:
                if actual == expected[other_lang]:
                    error = f"Coincide con la fuente {other_lang.upper()} `{sources[other_lang].as_posix()}`."
                else:
                    error = f"No coincide con su fuente `{sources[source_lang].as_posix()}`."
            checks.append({
                "language": lang,
                "source_language": source_lang,
                "source": sources[source_lang].as_posix(),
                "source_sha256": expected[source_lang],
                "artifact": artifact.as_posix(),
                "artifact_sha256": actual,
                "error": error,
            })
    return checks


def main(work):
    started = perf_counter()
    before = Build(work / "hugo-base", work / "hugo-base.log")
    after = Build(work / "hugo-audit", work / "hugo-audit.log")
    new_issues = after.issues - before.issues
    removed_issues = before.issues - after.issues
    featured_images = check_featured_images(Path(__file__).resolve().parents[2], work / "hugo-audit")
    x_posts = compare_x_posts(before, after)
    report = {"base_sha": os.environ.get("BASE_SHA"), "candidate_sha": os.environ.get("GITHUB_SHA"),
              "editions": {}, "base_issues": issue_list(before.issues),
              "candidate_issues": issue_list(after.issues), "regressions": issue_list(new_issues),
              "resolved": issue_list(removed_issues), "featured_images": featured_images, "x_posts": x_posts}
    summary = ["### Salida de Hugo", "",
               "| Edición | Archivos base → PR | Añadidos | Retirados | Páginas con cambios de metadatos | Enlaces internos revisados en la PR |",
               "| --- | ---: | ---: | ---: | ---: | ---: |"]
    search_summary = ["", "### Índice nativo y enlaces relacionados", "",
                      "| Edición | Registros | Fragmentos | Chunks añadidos | Chunks retirados | Destinos relacionados distintos | Solo cambia el orden |",
                      "| --- | ---: | ---: | ---: | ---: | ---: | ---: |"]
    for lang in HOSTS:
        left, right = before.manifest(lang), after.manifest(lang)
        added = sorted(set(right["files"]) - set(left["files"]))
        removed = sorted(set(left["files"]) - set(right["files"]))
        metadata_changes = sorted(file for file in left["metadata"].keys() | right["metadata"].keys()
                                  if left["metadata"].get(file) != right["metadata"].get(file))
        root_changes = sorted(name for name in left["root_sha256"].keys() | right["root_sha256"].keys()
                              if left["root_sha256"].get(name) != right["root_sha256"].get(name))
        base_search, candidate_search = left["search_index"] or {}, right["search_index"] or {}
        base_chunks = set(base_search.get("chunks", ()))
        candidate_chunks = set(candidate_search.get("chunks", ()))
        chunk_changes = {"added": sorted(candidate_chunks - base_chunks),
                         "removed": sorted(base_chunks - candidate_chunks)}
        related = related_changes(before.pages[lang], after.pages[lang])
        related_counts = Counter(item["kind"] for item in related)
        report["editions"][lang] = {"base": left, "candidate": right, "added": added, "removed": removed,
                                    "metadata_changes": metadata_changes, "root_changes": root_changes,
                                    "search_chunk_changes": chunk_changes, "related_changes": related}
        summary.append(f"| {lang} | {len(left['files'])} → {len(right['files'])} | {len(added)} | "
                       f"{len(removed)} | {len(metadata_changes)} | {right['internal_references']} |")
        search_summary.append(f"| {lang} | {candidate_search.get('records', '—')} | "
                              f"{candidate_search.get('fragments', '—')} | {len(chunk_changes['added'])} | "
                              f"{len(chunk_changes['removed'])} | {related_counts['destinations']} | "
                              f"{related_counts['order']} |")
    output = work / "hugo-output-comparison.json.gz"
    with gzip.open(output, "wt", encoding="utf-8") as file:
        json.dump(report, file, ensure_ascii=False, sort_keys=True)
    cover_errors = [f"- Error de portada en `{check['artifact']}`. {check['error']}"
                    for check in featured_images if check["error"]]
    x_summary, x_details = x_post_summary(x_posts)
    summary += ["", f"Hallazgos nuevos: {sum(new_issues.values())}. Resueltos: {sum(removed_issues.values())}.",
                "", f"Controles de portadas ES, EN y CA: {len(featured_images)}. Errores: {len(cover_errors)}.",
                *cover_errors, *search_summary, *x_summary]
    timing = ["", f"Comparación e informe: {perf_counter() - started:.2f} s."]
    print("\n".join(summary + timing), flush=True)
    if path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(path).open("a", encoding="utf-8") as file:
            file.write("\n".join(summary + x_details + timing) + "\n")
    for record in report["regressions"][:20]:
        print(f"{record['kind']}: {record['source']} → {record['target']!r} ({record['count']})")
    return bool(new_issues or cover_errors)


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
