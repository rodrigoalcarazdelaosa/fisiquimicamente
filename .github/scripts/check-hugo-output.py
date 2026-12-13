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
from urllib.parse import quote, unquote, urljoin, urlsplit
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


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = Counter()
        self.duplicate_attributes = Counter()
        self.anchors = set()
        self.links = set()
        self.metadata = {}
        self.refresh = ""
        self.reveal = False
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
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


def public_url(lang, file):
    route = re.sub(r"(^|/)index\.html$", r"\1", file)
    return f"https://{HOSTS[lang]}/{quote(route)}"


def internal_url(source, href):
    url = urlsplit(urljoin(source, href))
    if url.scheme not in {"http", "https"} or url.hostname not in LANGUAGES:
        return None
    fragment = unquote(url.fragment).partition(":~:")[0]
    return LANGUAGES[url.hostname], normalize("NFC", unquote(url.path or "/")), fragment


class Build:
    def __init__(self, output, log):
        self.issues = Counter()
        self.files = {}
        self.pages = {}
        self.redirects = {}
        self.artifacts = {}
        self.sitemaps = {}
        self.search_links = {}
        self.edges = Counter()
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
            return name, {item["relpermalink"] for item in index if item["relpermalink"]}

        if index["lang"] != lang or not index["pages"] or not index["lens"]:
            raise ValueError(f"Índice de búsqueda de Hugo vacío o con idioma incorrecto: {lang}/{name}")
        links = [url for url, _ in index["pages"]]
        self.report_duplicates("URL de búsqueda duplicada", f"{lang}/{name}", links)
        files = [chunk[2] for chunk in index.get("chunks", [])] + index.get("recordBuckets", [])
        if index.get("facetsFile"):
            files.append(index["facetsFile"])
        return name, set(links) | {f"/_search/{file}" for file in files}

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

    def link_error(self, target):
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
                if target and fragment and not target[2]:
                    target = (*target[:2], fragment)
                continue
            if not file:
                return "Ruta interna ausente"
            if fragment and page and not valid_fragment(page, fragment):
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
        index_name, links = self.search_links[lang]
        self.check_links(lang, f"{lang}/{index_name}", origin, links)
        for source, target in self.redirects[lang].items():
            self.check_links(lang, f"{lang}/_redirects:{source}", urljoin(origin, source), [target])

    def check_links(self, lang, label, base, links):
        for href in links:
            try:
                target = internal_url(base, href)
                if not target:
                    continue
                self.edges[lang] += 1
                error = self.link_error(target)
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
        }


def issue_list(issues):
    return [{"kind": kind, "source": source, "target": target, "count": count}
            for (kind, source, target), count in sorted(issues.items())]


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
    report = {"base_sha": os.environ.get("BASE_SHA"), "candidate_sha": os.environ.get("GITHUB_SHA"),
              "editions": {}, "base_issues": issue_list(before.issues),
              "candidate_issues": issue_list(after.issues), "regressions": issue_list(new_issues),
              "resolved": issue_list(removed_issues), "featured_images": featured_images}
    summary = ["### Salida de Hugo", "",
               "| Edición | Archivos base → PR | Añadidos | Retirados | Páginas con cambios de metadatos | Enlaces internos revisados en la PR |",
               "| --- | ---: | ---: | ---: | ---: | ---: |"]
    for lang in HOSTS:
        left, right = before.manifest(lang), after.manifest(lang)
        added = sorted(set(right["files"]) - set(left["files"]))
        removed = sorted(set(left["files"]) - set(right["files"]))
        metadata_changes = sorted(file for file in left["metadata"].keys() | right["metadata"].keys()
                                  if left["metadata"].get(file) != right["metadata"].get(file))
        root_changes = sorted(name for name in left["root_sha256"].keys() | right["root_sha256"].keys()
                              if left["root_sha256"].get(name) != right["root_sha256"].get(name))
        report["editions"][lang] = {"base": left, "candidate": right, "added": added, "removed": removed,
                                    "metadata_changes": metadata_changes, "root_changes": root_changes}
        summary.append(f"| {lang} | {len(left['files'])} → {len(right['files'])} | {len(added)} | "
                       f"{len(removed)} | {len(metadata_changes)} | {right['internal_references']} |")
    output = work / "hugo-output-comparison.json.gz"
    with gzip.open(output, "wt", encoding="utf-8") as file:
        json.dump(report, file, ensure_ascii=False, sort_keys=True)
    cover_errors = [f"- Error de portada en `{check['artifact']}`. {check['error']}"
                    for check in featured_images if check["error"]]
    summary += ["", f"Hallazgos nuevos: {sum(new_issues.values())}. Resueltos: {sum(removed_issues.values())}.",
                "", f"Controles de portadas ES, EN y CA: {len(featured_images)}. Errores: {len(cover_errors)}.",
                *cover_errors, "",
                f"Comparación e informe: {perf_counter() - started:.2f} s."]
    print("\n".join(summary), flush=True)
    if path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(path).open("a", encoding="utf-8") as file:
            file.write("\n".join(summary) + "\n")
    for record in report["regressions"][:20]:
        print(f"{record['kind']}: {record['source']} → {record['target']!r} ({record['count']})")
    return bool(new_issues or cover_errors)


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
