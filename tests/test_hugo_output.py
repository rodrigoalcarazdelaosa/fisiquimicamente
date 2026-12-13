from hashlib import sha256
import json
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / ".github/scripts/check-hugo-output.py"
checker = runpy.run_path(str(SCRIPT))
check_featured_images = checker["check_featured_images"]

SOURCES = (
    "content/es/blog/tabla-periodica-elementos/featured-es.jpg",
    "content/en/blog/tabla-periodica-elementos/featured-en.jpg",
    "content/en/blog/tabla-periodica-elementos/featured-en.jpg",
    "content/es/blog/hola-mundo/featured-es.webp",
    "content/en/blog/hola-mundo/featured-en.webp",
    "content/en/blog/hola-mundo/featured-en.webp",
)
ARTIFACTS = (
    "es/blog/2020/08/23/tabla-periodica-de-los-elementos/featured.jpg",
    "en/blog/2020/08/23/periodic-table-of-elements/featured.jpg",
    "ca/blog/2020/08/23/taula-periodica-dels-elements/featured.jpg",
    "es/blog/2020/04/28/hola-mundo/featured.webp",
    "en/blog/2020/04/28/hello-world/featured.webp",
    "ca/blog/2020/04/28/hola-mon/featured.webp",
)


class MarkupTests(unittest.TestCase):
    def test_counts_repeated_attributes_in_the_source_start_tag(self):
        with TemporaryDirectory() as work:
            path = Path(work) / "index.html"
            path.write_text('''
                <!-- <a title="ignored" title="ignored"> -->
                <a aria-label="Email" ARIA-LABEL="Icon" aria-label="Another">Email</a>
                <a aria-label="Facebook">Facebook</a>
                <img alt="A caption with aria-label in it" loading="lazy" LOADING="eager" />
                <input disabled DISABLED>
            ''', encoding="utf-8")
            self.assertEqual(checker["Page"](path).duplicate_attributes, {
                ("a", "aria-label"): 2, ("img", "loading"): 1, ("input", "disabled"): 1,
            })

    def test_x_report_distinguishes_fallbacks_from_removed_references(self):
        unavailable = "https://x.com/Example/status/1"
        removed = "https://x.com/Example/status/2"
        link_only = "https://x.com/Example/status/3"
        regular = "https://x.com/Example/status/4"
        before = f'''
            <blockquote data-x-post><p>A quote</p><a href="{unavailable}">@Example</a></blockquote>
            <blockquote data-x-post><p>Another quote</p><a href="{removed}">@Example</a></blockquote>
            <a href="{link_only}">@Example</a>
            <a href="{regular}" target="_blank" rel="noopener">@Example</a>
            <a href="{regular}"><em>@Example</em></a>
        '''
        after = f'''
            <a href="{unavailable}" data-x-fallback="not-found">@Example</a>
            <blockquote data-x-quote><p>Recovered text</p><a href="{link_only}">@Example</a></blockquote>
            <a href="{regular}" target="_blank" rel="noopener">@Example</a>
        '''
        with TemporaryDirectory() as work:
            builds = []
            for name, markup, failing in [("base", before, link_only), ("candidate", after, unavailable)]:
                path = Path(work) / (name + ".html")
                path.write_text(markup, encoding="utf-8")
                builds.append(SimpleNamespace(
                    pages={"es": {"article/index.html": checker["Page"](path)}},
                    x_warnings=1, x_warning_urls={failing},
                ))
            report = checker["compare_x_posts"](*builds)

        source = "es/article/index.html"
        self.assertEqual(report["base"], {"warnings": 1, "quotes": 2, "fallbacks": [
            {"source": source, "post": link_only, "reason": "request-error", "count": 1},
        ]})
        self.assertEqual(report["candidate"], {"warnings": 1, "quotes": 1, "fallbacks": [
            {"source": source, "post": unavailable, "reason": "not-found", "count": 1},
        ]})
        self.assertEqual(report["removed"], [{"source": source, "post": removed, "count": 1}])

    def test_related_links_distinguish_reordering_from_changed_destinations(self):
        before = '''
            <div class="article-widget content-widget-hr">
              <h3>Relacionado</h3><ul><li><a href="/a/">A</a></li><li><a href="/b/">B</a></li></ul>
            </div>
            <div class="article-widget content-widget-hr">
              <h3>Latest</h3><ul><li><a href="/author/">Author</a></li></ul>
            </div>
        '''
        after = '''
            <div class="article-widget content-widget-hr" data-related-links>
              <h3>See also</h3><ul><li><a href="/b/">B</a></li><li><a href="/a/">A</a></li></ul>
            </div>
        '''
        with TemporaryDirectory() as work:
            path = Path(work) / "index.html"
            pages = []
            for markup in (before, after, after.replace('href="/a/"', 'href="/c/"')):
                path.write_text(markup, encoding="utf-8")
                pages.append(checker["Page"](path))
        original, reordered, changed = ({"index.html": page} for page in pages)
        self.assertEqual(checker["related_changes"](original, reordered), [{
            "page": "index.html", "kind": "order", "base": ["/a/", "/b/"], "candidate": ["/b/", "/a/"],
        }])
        self.assertEqual(checker["related_changes"](original, changed), [{
            "page": "index.html", "kind": "destinations", "base": ["/a/", "/b/"], "candidate": ["/b/", "/c/"],
        }])


class SearchIndexTests(unittest.TestCase):
    def test_maps_embedded_and_bucketed_fragments_with_the_same_offsets(self):
        records = [[""], ["catal%C3%A0"], ["seccio"], ["final"]]
        pages = ["/primera/", "/segona/"]
        structure = {"lens": [1] * 4, "pageOffsets": [0, 3]}
        with TemporaryDirectory() as work:
            directory = Path(work)
            names = ["r_0.json", "r_1.json"]
            for name, bucket in zip(names, (records[:2], records[2:])):
                (directory / name).write_text(json.dumps(bucket), encoding="utf-8")
            for storage, fields in [
                ("embedded", {"records": records}),
                ("buckets", {"recordBucketSize": 2, "recordBuckets": names}),
            ]:
                with self.subTest(storage=storage):
                    destinations, inventory = checker["search_destinations"](structure | fields, pages, directory)
                    self.assertEqual(destinations, {
                        "/primera/", "/primera/#catal%C3%A0", "/primera/#seccio", "/segona/", "/segona/#final",
                    })
                    self.assertEqual(inventory, {"storage": storage, "pages": 2, "records": 4, "fragments": 3})

    def test_rejects_a_short_bucket_that_would_shift_later_records(self):
        with TemporaryDirectory() as work:
            directory = Path(work)
            (directory / "r_0.json").write_text(json.dumps([[""]]), encoding="utf-8")
            (directory / "r_1.json").write_text(json.dumps([["uno"], ["dos"], ["tres"]]), encoding="utf-8")
            index = {"recordBucketSize": 2, "recordBuckets": ["r_0.json", "r_1.json"],
                     "lens": [1] * 4, "pageOffsets": [0]}
            with self.assertRaisesRegex(ValueError, "Número inválido de registros en r_0.json"):
                checker["search_destinations"](index, ["/pagina/"], directory)

    def test_rejects_offsets_that_leave_records_without_a_page(self):
        with TemporaryDirectory() as work:
            index = {"records": [[""], ["seccion"]], "lens": [1, 1], "pageOffsets": [1]}
            with self.assertRaisesRegex(ValueError, "desplazamientos de página"):
                checker["search_destinations"](index, ["/pagina/"], Path(work))

    def test_requires_an_html_anchor_in_the_same_edition_after_a_redirect(self):
        build = checker["Build"].__new__(checker["Build"])
        build.files = {"es": {"pagina/index.html": None}}
        build.redirects = {"es": {"/antigua/": "/pagina/", "/externa/": "https://example.com/"}}
        with TemporaryDirectory() as work:
            path = Path(work) / "index.html"
            path.write_text('<h2 id="seccion">Sección</h2><a name="anterior"></a>', encoding="utf-8")
            build.pages = {"es": {"pagina/index.html": checker["Page"](path)}}
        self.assertEqual(build.link_error(("es", "/antigua/", "seccion"), search=True), "")
        self.assertEqual(build.link_error(("es", "/antigua/", "anterior"), search=True), "")
        self.assertEqual(build.link_error(("es", "/antigua/", "top")), "")
        self.assertEqual(build.link_error(("es", "/antigua/", "top"), search=True), "Ancla interna ausente")
        self.assertEqual(build.link_error(("es", "/externa/", "seccion"), search=True),
                         "Destino del índice fuera de la edición")


class FeaturedImageTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        work = Path(temporary.name)
        self.source = work / "source"
        self.output = work / "output"
        for source, artifact in zip(SOURCES, ARTIFACTS):
            data = source.encode()
            for path in (self.source / source, self.output / artifact):
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)

    def checks(self):
        return {check["artifact"]: check for check in check_featured_images(self.source, self.output)}

    def test_records_three_editions_and_their_source_hashes(self):
        checks = self.checks()
        self.assertEqual(set(checks), set(ARTIFACTS))
        for source, artifact in zip(SOURCES, ARTIFACTS):
            with self.subTest(artifact=artifact):
                expected = sha256(source.encode()).hexdigest()
                self.assertEqual(checks[artifact]["source"], source)
                self.assertEqual(checks[artifact]["source_language"], source.split("/")[1])
                self.assertEqual(checks[artifact]["source_sha256"], expected)
                self.assertEqual(checks[artifact]["artifact_sha256"], expected)
                self.assertIsNone(checks[artifact]["error"])

    def test_rejects_spanish_images_on_english_and_catalan_cover_routes(self):
        substitutions = ((0, 1), (0, 2), (3, 4), (3, 5))
        for spanish, target in substitutions:
            (self.output / ARTIFACTS[target]).write_bytes((self.source / SOURCES[spanish]).read_bytes())
        errors = {path: check["error"] for path, check in self.checks().items() if check["error"]}
        self.assertEqual(set(errors), {ARTIFACTS[target] for _, target in substitutions})
        for spanish, target in substitutions:
            self.assertIn(f"fuente ES `{SOURCES[spanish]}`", errors[ARTIFACTS[target]])

    def test_accepts_a_new_source_and_an_intentionally_shared_cover(self):
        paths = (self.source / SOURCES[1], self.output / ARTIFACTS[1], self.output / ARTIFACTS[2])
        for path in paths:
            path.write_bytes(b"new cover for this revision")
        self.assertTrue(all(check["error"] is None for check in self.checks().values()))
        for path in paths:
            path.write_bytes((self.source / SOURCES[0]).read_bytes())
        self.assertTrue(all(check["error"] is None for check in self.checks().values()))

    def test_reports_missing_files_and_an_unidentified_image(self):
        (self.source / SOURCES[0]).unlink()
        (self.output / ARTIFACTS[1]).unlink()
        (self.output / ARTIFACTS[3]).write_bytes(b"unidentified cover")
        checks = self.checks()
        self.assertIsNone(checks[ARTIFACTS[0]]["source_sha256"])
        self.assertIn("Falta la fuente", checks[ARTIFACTS[0]]["error"])
        self.assertIsNone(checks[ARTIFACTS[1]]["artifact_sha256"])
        self.assertIn("Falta la portada", checks[ARTIFACTS[1]]["error"])
        self.assertIn("No coincide con su fuente", checks[ARTIFACTS[3]]["error"])
