#!/usr/bin/env bash
set -euo pipefail

source ./build-versions.env

hugo_archive="hugo_${HUGO_VERSION}_linux-amd64.deb"
sass_archive="dart-sass-${DART_SASS_VERSION}-linux-x64.tar.gz"

(
  cd "$RUNNER_TEMP"
  curl -fsSL "https://github.com/gohugoio/hugo/releases/download/v${HUGO_VERSION}/${hugo_archive}" -o "$hugo_archive"
  curl -fsSL "https://github.com/sass/dart-sass/releases/download/${DART_SASS_VERSION}/${sass_archive}" -o "$sass_archive"
  printf '%s  %s\n' "$HUGO_SHA256" "$hugo_archive" | sha256sum -c -
  printf '%s  %s\n' "$DART_SASS_SHA256" "$sass_archive" | sha256sum -c -
)

sudo dpkg -i "$RUNNER_TEMP/$hugo_archive"
tar -xzf "$RUNNER_TEMP/$sass_archive" -C "$RUNNER_TEMP"
echo "$RUNNER_TEMP/dart-sass" >> "$GITHUB_PATH"

hugo version
"$RUNNER_TEMP/dart-sass/sass" --embedded --version
