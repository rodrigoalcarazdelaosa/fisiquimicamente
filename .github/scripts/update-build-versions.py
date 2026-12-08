#!/usr/bin/env python3

import argparse
import json
import re
from pathlib import Path
from subprocess import CalledProcessError, check_output
from tempfile import NamedTemporaryFile


VERSIONS_FILE = Path(__file__).resolve().parents[2] / "build-versions.env"


def release_version(value):
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?", value):
        raise argparse.ArgumentTypeError(f"{value} no es una versión válida.")
    return value


def one_checksum(matches, archive):
    if len(matches) != 1 or not re.fullmatch(r"[0-9a-fA-F]{64}", matches[0]):
        raise ValueError(f"No se encontró un SHA-256 válido y único para {archive}.")
    return matches[0].lower()


def hugo_checksum(version):
    archive = f"hugo_{version}_linux-amd64.deb"
    url = f"https://github.com/gohugoio/hugo/releases/download/v{version}/hugo_{version}_checksums.txt"
    manifest = check_output(["curl", "-fsSL", "--max-time", "20", url], text=True)
    rows = [line.split() for line in manifest.splitlines()]
    matches = [row[0] for row in rows if len(row) == 2 and row[1].removeprefix("*") == archive]
    return one_checksum(matches, archive)


def dart_sass_checksum(version):
    archive = f"dart-sass-{version}-linux-x64.tar.gz"
    url = f"https://api.github.com/repos/sass/dart-sass/releases/tags/{version}"
    release = json.loads(check_output(["curl", "-fsSL", "--max-time", "20", url], text=True))
    matches = []
    for asset in release.get("assets", []):
        if asset["name"] == archive:
            digest = asset.get("digest") or ""
            matches.append(digest.removeprefix("sha256:") if digest.startswith("sha256:") else "")
    return one_checksum(matches, archive)


def update_versions(updates):
    original = VERSIONS_FILE.read_text(encoding="utf-8")
    contents = original
    for key, value in updates.items():
        contents, count = re.subn(rf"^{key}=.*$", f"{key}={value}", contents, flags=re.MULTILINE)
        if count != 1:
            raise ValueError(f"{key} debe aparecer una vez en {VERSIONS_FILE.name}.")

    if contents == original:
        return

    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=VERSIONS_FILE.parent, delete=False) as file:
        temporary = Path(file.name)
    try:
        temporary.write_text(contents, encoding="utf-8")
        temporary.chmod(VERSIONS_FILE.stat().st_mode & 0o777)
        if VERSIONS_FILE.read_text(encoding="utf-8") != original:
            raise ValueError(f"{VERSIONS_FILE.name} cambió durante la actualización. Vuelve a ejecutar el comando.")
        temporary.replace(VERSIONS_FILE)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description="Actualiza las versiones de compilación y sus SHA-256 oficiales.")
    parser.add_argument("--hugo", type=release_version, metavar="VERSION")
    parser.add_argument("--dart-sass", type=release_version, metavar="VERSION")
    args = parser.parse_args()
    if not (args.hugo or args.dart_sass):
        parser.error("Indica --hugo, --dart-sass o las dos opciones.")

    try:
        updates = {}
        if args.hugo:
            updates.update(HUGO_VERSION=args.hugo, HUGO_SHA256=hugo_checksum(args.hugo))
        if args.dart_sass:
            updates.update(DART_SASS_VERSION=args.dart_sass, DART_SASS_SHA256=dart_sass_checksum(args.dart_sass))
        update_versions(updates)
    except (CalledProcessError, OSError, ValueError) as error:
        parser.exit(1, f"No se pudo actualizar {VERSIONS_FILE.name}. {error}\n")

    print(f"Versiones y SHA-256 guardados en {VERSIONS_FILE.name}.")


if __name__ == "__main__":
    main()
