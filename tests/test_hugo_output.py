from hashlib import sha256
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / ".github/scripts/check-hugo-output.py"
check_featured_images = runpy.run_path(str(SCRIPT))["check_featured_images"]

SOURCES = (
    "content/es/blog/tabla-periodica-elementos/featured.jpg",
    "content/en/blog/tabla-periodica-elementos/featured.jpg",
    "content/es/blog/hola-mundo/featured.webp",
    "content/en/blog/hola-mundo/featured.webp",
)
ARTIFACTS = (
    "es/blog/2020/08/23/tabla-periodica-de-los-elementos/featured.jpg",
    "en/blog/2020/08/23/periodic-table-of-elements/featured.jpg",
    "es/blog/2020/04/28/hola-mundo/featured.webp",
    "en/blog/2020/04/28/hello-world/featured.webp",
)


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

    def test_records_both_editions_and_their_hashes(self):
        checks = self.checks()
        self.assertEqual(set(checks), set(ARTIFACTS))
        for source, artifact in zip(SOURCES, ARTIFACTS):
            with self.subTest(artifact=artifact):
                expected = sha256(source.encode()).hexdigest()
                self.assertEqual(checks[artifact]["source"], source)
                self.assertEqual(checks[artifact]["source_sha256"], expected)
                self.assertEqual(checks[artifact]["artifact_sha256"], expected)
                self.assertIsNone(checks[artifact]["warning"])

    def test_warns_when_the_english_covers_contain_the_spanish_images(self):
        for spanish, english in ((0, 1), (2, 3)):
            (self.output / ARTIFACTS[english]).write_bytes((self.source / SOURCES[spanish]).read_bytes())
        warnings = {path: check["warning"] for path, check in self.checks().items() if check["warning"]}
        self.assertEqual(set(warnings), {ARTIFACTS[1], ARTIFACTS[3]})
        self.assertIn(f"fuente ES `{SOURCES[0]}`", warnings[ARTIFACTS[1]])
        self.assertIn(f"fuente ES `{SOURCES[2]}`", warnings[ARTIFACTS[3]])

    def test_accepts_a_new_source_and_an_intentionally_shared_cover(self):
        for path in (self.source / SOURCES[1], self.output / ARTIFACTS[1]):
            path.write_bytes(b"new cover for this revision")
        self.assertIsNone(self.checks()[ARTIFACTS[1]]["warning"])
        for path in (self.source / SOURCES[1], self.output / ARTIFACTS[1]):
            path.write_bytes((self.source / SOURCES[0]).read_bytes())
        self.assertIsNone(self.checks()[ARTIFACTS[1]]["warning"])

    def test_reports_missing_files_and_an_unidentified_image(self):
        (self.source / SOURCES[0]).unlink()
        (self.output / ARTIFACTS[1]).unlink()
        (self.output / ARTIFACTS[2]).write_bytes(b"unidentified cover")
        checks = self.checks()
        self.assertIsNone(checks[ARTIFACTS[0]]["source_sha256"])
        self.assertIn("Falta la fuente", checks[ARTIFACTS[0]]["warning"])
        self.assertIsNone(checks[ARTIFACTS[1]]["artifact_sha256"])
        self.assertIn("Falta la portada", checks[ARTIFACTS[1]]["warning"])
        self.assertIn("No coincide con su fuente", checks[ARTIFACTS[2]]["warning"])
