#!/usr/bin/env python3

import json
import os
import re
import subprocess
import tomllib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote


ROOT = Path(__file__).resolve().parents[2]
GITHUB_API = "https://api.github.com/repos/"
ACTION = re.compile(
    r"""^[ \t]*(?:-[ \t]+)?uses:[ \t]*["']?([\w.-]+/[\w.-]+)(?:/[\w./-]+)?@([^\s"'#]+)["']?"""
    r"(?:[ \t]+#[ \t]*(\S+))?",
    re.MULTILINE,
)
VERSION = re.compile(r"v?(\d+)\.(\d+)\.(\d+)")
NPM_CDN = re.compile(r"https://(?:cdn\.jsdelivr\.net/npm/|unpkg\.com/)(@[^/@]+/[^/@]+|[^/@]+)@%s(?:/|$)")

# Vendored packages without an npm CDN URL in data/assets.toml.
VENDORED_NPM = {
    "chartAnnotation": "chartjs-plugin-annotation",
    "chartSankey": "chartjs-chart-sankey",
    "fuse": "fuse.js",
    "mark": "mark.js",
    "mediumZoom": "medium-zoom",
    "quizdown": "quizdown",
}


def action_versions():
    references = set()
    for path in (ROOT / ".github/workflows").iterdir():
        if path.suffix not in (".yaml", ".yml"):
            continue
        references.update(ACTION.findall(path.read_text(encoding="utf-8")))
    for repository, reference, comment in sorted(references):
        version = comment if VERSION.fullmatch(comment) else reference
        yield repository, version, "github", repository


def build_versions():
    versions = dict(
        line.split("=", 1) for line in (ROOT / "build-versions.env").read_text().splitlines()
        if re.match(r"^(HUGO|DART_SASS)_VERSION=", line)
    )
    yield "Hugo", versions["HUGO_VERSION"], "github", "gohugoio/hugo"
    yield "Dart Sass", versions["DART_SASS_VERSION"], "github", "sass/dart-sass"


def browser_versions(omitted):
    with (ROOT / "data/assets.toml").open("rb") as file:
        assets = tomllib.load(file)["js"]
    for name, asset in sorted(assets.items()):
        package = VENDORED_NPM.get(name)
        if not package:
            for value in asset.values():
                if isinstance(value, str) and (match := NPM_CDN.match(value)):
                    package = match[1]
                    break
        if package and "version" in asset:
            yield package, asset["version"], "npm", package
        else:
            omitted.append(name)


def quizdown_versions():
    directory = ROOT / "tools/quizdown"
    manifest = json.loads((directory / "package.json").read_text())
    locked = json.loads((directory / "package-lock.json").read_text())["packages"]
    direct = manifest.get("dependencies", {}) | manifest.get("devDependencies", {})
    for package in sorted(direct):
        yield package, locked[f"node_modules/{package}"]["version"], "npm", package


def fetch_latest(source):
    registry, name = source
    if registry == "github":
        url = f"{GITHUB_API}{name}/releases/latest"
        field = "tag_name"
    else:
        url = f"https://registry.npmjs.org/-/package/{quote(name, safe='')}/dist-tags"
        field = "latest"

    command = ["curl", "-fsS", "--max-time", "20", url]
    token = os.environ.get("GH_TOKEN") if registry == "github" else None
    config = None
    if token:
        command.extend(["--config", "-"])
        config = f'header = "Authorization: Bearer {token}"\n'

    try:
        response = subprocess.run(command, input=config, capture_output=True, text=True, check=True)
        latest = json.loads(response.stdout)[field]
        if not isinstance(latest, str) or not re.fullmatch(r"[a-zA-Z0-9._+-]+", latest):
            raise ValueError(f"{field} no contiene una versión válida")
        return latest, None
    except subprocess.CalledProcessError as error:
        return None, error.stderr.strip() or f"curl terminó con código {error.returncode}"
    except (OSError, KeyError, TypeError, ValueError) as error:
        return None, str(error)


def status(current, latest):
    if current.removeprefix("v") == latest.removeprefix("v"):
        return "Al día"
    fixed, upstream = VERSION.fullmatch(current), VERSION.fullmatch(latest)
    if not (fixed and upstream):
        return "Revisar referencia"
    if tuple(map(int, fixed.groups())) < tuple(map(int, upstream.groups())):
        return "Hay actualización"
    return "Fijada más reciente"


def main():
    omitted = []
    groups = {
        "Acciones de GitHub": list(action_versions()),
        "Herramientas de compilación": list(build_versions()),
        "Bibliotecas del navegador": list(browser_versions(omitted)),
        "Dependencias directas de la compilación de Quizdown": list(quizdown_versions()),
    }
    sources = sorted({(registry, name) for rows in groups.values() for _, _, registry, name in rows})
    with ThreadPoolExecutor(max_workers=8) as pool:
        versions = dict(zip(sources, pool.map(fetch_latest, sources)))

    print("# Versiones de dependencias")
    for section, rows in groups.items():
        print(f"\n## {section}\n")
        print("| Dependencia | Fijada | Última publicada | Estado |")
        print("| --- | --- | --- | --- |")
        for label, current, registry, name in rows:
            latest, error = versions[registry, name]
            page = f"https://github.com/{name}/releases" if registry == "github" else f"https://www.npmjs.com/package/{name}"
            result = "Consulta fallida" if error else status(current, latest)
            print(f"| [{label}]({page}) | `{current}` | {latest or '—'} | {result} |")

    if omitted:
        print("\nSin publicación comparable: " + ", ".join(f"`{name}`" for name in omitted) + ".")
    errors = [(name, error) for (_, name), (_, error) in versions.items() if error]
    if errors:
        print("\n## Consultas fallidas\n")
        for name, error in errors:
            print(f"- `{name}`: {error}")
    return int(bool(errors))


if __name__ == "__main__":
    raise SystemExit(main())
