# Copilot instructions for FisiQuímicamente

## Site and content

FisiQuímicamente is a static site built with Hugo and Dart Sass. The Hugo Blox-derived templates, shortcodes and front-end code live in this repository. `config/_default/languages.yaml` maps Spanish, English and Catalan to their own domains and to `content/es`, `content/en` and `content/ca`. Hugo publishes them to `public/es`, `public/en` and `public/ca`.

- Add blog posts under `content/<lang>/blog/<slug>/index.md` with a front matter date. The dated public path `/blog/:year/:month/:day/:slug` comes from Hugo's permalink settings.
- Follow the existing structure under `content/<lang>/recursos-fisica-quimica/` for resources, courses and topics. Notes use `apuntes.md` in the topic folder. Keep the corresponding `diapositivas.md` (Spanish) or `diapositives.md` (Catalan) and shared attachments there when the topic has slides. The topic's unpublished `_index.md` sets `topic_bundle: true`, and `layouts/_partials/functions/page_resources.html` resolves resources from that bundle.
- Author profiles live under `content/<lang>/equipo/autores/`. The mounts in `config/_default/module.yaml` give Hugo the author taxonomy and preserve the public profile URLs.
- Preserve public URLs, translation keys and published fragment IDs when moving content. Use `relref` for internal Markdown links that resolve to Hugo pages. `layouts/index.redirects` generates Cloudflare Pages redirects from aliases and `data/legacy_sections.yaml`. The legacy rules match individual list, pagination and feed paths, so attachments under the old prefixes can still be served.
- Hugo generates the standard RSS feeds. Old archive feed URLs redirect to the main `/index.xml` of the same language.

## Navigation and assets

- Edit the language menus in `config/_default/menus.{es,en,ca}.yaml` and interface strings in `i18n/{es,en,ca}.yaml`. Use `pageRef` for internal menu entries and `url` for external ones. Shared navbar markup is in `layouts/_partials/components/headers/navbar.html`. The navbar uses SVG logos and a theme button that cycles through light, dark and automatic modes.
- Breadcrumbs come from `.Ancestors.Reverse` in `layouts/_partials/components/breadcrumb.html`. A section can set `breadcrumb_title` for a shorter label. The shared-course sections and the few explicit parent overrides illustrate exceptions. Keep the inline trail and the sticky header trail in sync.
- Keep processed resources and icon sources in `assets/`. The icon mounts in `config/_default/module.yaml` preserve public paths used by content and CSS. Use `static/` for downloads and standalone files served directly. `layouts/_partials/site_js.html` builds the main JavaScript with `js.Build`. `layouts/_partials/site_styles.html` selects the Sass bundles. Follow the layer order in `assets/scss/main.scss` and the Nord palette in `assets/scss/_nord.scss`. Preserve the light and dark states when editing a component.
- Search uses Fuse and Mark with the index from `layouts/index.json`. Listing filters use native JavaScript in `assets/js/wowchemy.js`. Preserve shared links that use the `categoria` query parameter in Recursos online.
- Use `data/assets.toml` for third-party browser dependencies. When updating a pinned CDN file, update its matching SRI value and check the script policy in `layouts/_partials/functions/csp_script_policy.html`. Cloudflare's generated `_headers` come from `layouts/index.headers`.
- Reveal.js decks use `type: slides` and take their options from `slides.reveal_options`. The layout is in `layouts/slides/` and the JavaScript entry point is `assets/js/wowchemy-slides.js`. Standalone Spanish decks live in `content/es/presentaciones/`. Hugo renders Markdown equations as KaTeX MathML with `transform.ToMath` via `layouts/_markup/render-passthrough.html` and `layouts/_partials/functions/render_math.html`.

## Build, tests and deployment

- Use the versions of Hugo and Dart Sass in `build-versions.env`. GitHub Actions installs them with `.github/scripts/install-hugo.sh`. Run `bash view.sh` for desktop preview or `bash view_mobile.sh` for LAN preview on macOS.
- Compile with `source get_last_commit_hash.sh && hugo --gc --minify`. Check the generated output for all affected languages. For site-wide changes, check all three. Keep generated `public/` and `resources/` files and local `.wrangler/` state out of commits.
- `.github/workflows/hugo-audit.yml` runs the required **Hugo audit** check on PRs into `main`. It compiles all three editions in a temporary directory, keeps HTML comments, exposes missing translation placeholders and fails when the scan finds a Hugo audit marker.
- `.github/workflows/publish-dev.yml` deploys the Spanish edition to `dev.fisiquimicamente.com` on pushes to `dev`, with indexing and the notes tutor disabled. `.github/workflows/publish-CFP.yml` deploys all three editions on pushes to `main` through Cloudflare Pages. The projects are `fisiquimicamente` (es), `physichemically` (en) and `fisiquimicament` (ca).
- The notes tutor front end uses `assets/js/notes-tutor-loader.mjs`, `assets/js/notes-tutor.mjs` and `layouts/_partials/notes_tutor.html`. The Worker in `workers/notes-tutor/` deploys separately from Pages. Read the current site settings in `config/_default/params.yaml` and the model and allowed origins in `workers/notes-tutor/wrangler.jsonc`. Run `node --test tests/*.test.mjs workers/notes-tutor/test/*.test.mjs` for tutor changes.
