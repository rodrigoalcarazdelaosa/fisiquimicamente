[![Preview in vscode.dev](https://img.shields.io/badge/preview%20in-vscode.dev-blue)](https://vscode.dev/github/rodrigoalcarazdelaosa/fisiquimicamente) <a href="https://github.com/rodrigoalcarazdelaosa/fisiquimicamente/actions/workflows/publish-CFP.yml" target="_blank" rel="noopener"><img draggable="false" class="icon" alt="cloudflare-pages" src="https://github.com/rodrigoalcarazdelaosa/fisiquimicamente/actions/workflows/publish-CFP.yml/badge.svg"></a>

# [FisiQuímicamente](https://fisiquimicamente.com/)

Recursos de Física y Química, tutoriales y ciencia de actualidad.

&copy; 2020&ndash;2024 Rodrigo Alcaraz de la Osa.

Con stickers y emojis animados de <a href="https://telegram.org/blog/animated-stickers/blog/animated-stickers" target="_blank" rel="noopener" title="Telegram">Telegram</a> e imágenes de <a href="https://depositphotos.com/?ref=87801288&utm_source=linkCopy&utm_medium=referral" target="_blank" rel="noopener" title="DepositPhotos">DepositPhotos</a>.

Publicado con <a href="https://hugoblox.com?aff=K4VGj" target="_blank" rel="noopener"><strong>Hugo Blox</strong></a>&mdash;el constructor de sitios web gratuito y <a href="https://github.com/HugoBlox/hugo-blox-builder" target="_blank" rel="noopener">
de código abierto</a> para <a href="https://gohugo.io" target="_blank" rel="noopener">Hugo</a>.

<a href="https://hugoblox.com/sponsor/?aff=K4VGj">Únete a <strong><em>All Access</em></strong> para desbloquear blox y plantillas exclusivas</a>.

Alojado en <a href="https://github.com/rodrigoalcarazdelaosa/fisiquimicamente" target="_blank" rel="noopener">GitHub</a> · Servido por <a href="https://pages.cloudflare.com" target="_blank" rel="noopener">Cloudflare Pages</a>.

# [PhysiChemically](https://physichemically.com/)

Physics and Chemistry Resources, Tutorials and Current Science.

&copy; 2020&ndash;2024 Rodrigo Alcaraz de la Osa.

With animated stickers and emojis from <a href="https://telegram.org/blog/animated-stickers" target="_blank" rel="noopener" title="Telegram">Telegram</a> and images from <a href="https://depositphotos.com/?ref=87801288&utm_source=linkCopy&utm_medium=referral" target="_blank" rel="noopener" title="DepositPhotos">DepositPhotos</a>.

Published with <a href="https://hugoblox.com?aff=K4VGj" target="_blank" rel="noopener"><strong>Hugo Blox</strong></a>&mdash;the free, <a href="https://github.com/HugoBlox/hugo-blox-builder" target="_blank" rel="noopener">
open source</a> website builder for <a href="https://gohugo.io" target="_blank" rel="noopener">Hugo</a>.

<a href="https://hugoblox.com/sponsor/?aff=K4VGj">Join <strong><em>All Access</em></strong> to unlock exclusive blox and templates</a>.

Hosted on <a href="https://github.com/rodrigoalcarazdelaosa/fisiquimicamente" target="_blank" rel="noopener">GitHub</a> · Served by <a href="https://pages.cloudflare.com" target="_blank" rel="noopener">Cloudflare Pages</a>.

# [FisiQuímicament](https://fisiquimicament.com/)

Recursos de Física i Química, tutorials i ciència d'actualitat.

&copy; 2020&ndash;2024 Rodrigo Alcaraz de la Osa.

Amb stickers i emojis animats de <a href="https://telegram.org/blog/animated-stickers" target="_blank" rel="noopener" title="Telegram">Telegram</a> i imatges de <a href="https://depositphotos.com/?ref=87801288&utm_source=linkCopy&utm_medium=referral" target="_blank" rel="noopener" title="DepositPhotos">DepositPhotos</a>.

Publicat amb <a href="https://hugoblox.com?aff=K4VGj" target="_blank" rel="noopener"><strong>Hugo Blox</strong></a>&mdash;el constructor de llocs web gratuït i <a href="https://github.com/HugoBlox/hugo-blox-builder" target="_blank" rel="noopener">
de codi obert</a> per <a href="https://gohugo.io" target="_blank" rel="noopener">Hugo</a>.

<a href="https://hugoblox.com/sponsor/?aff=K4VGj">Uneix-te a <strong><em>All Access</em></strong> per desbloquejar blox i plantilles exclusives</a>.

Allotjat en <a href="https://github.com/rodrigoalcarazdelaosa/fisiquimicamente" target="_blank" rel="noopener">GitHub</a> · Servit per <a href="https://pages.cloudflare.com" target="_blank" rel="noopener">Cloudflare Pages</a>.


## Desarrollo local

Las versiones de Hugo y Dart Sass se fijan en [`build-versions.env`](build-versions.env). Usa `python3 .github/scripts/update-build-versions.py --hugo 0.173.1 --dart-sass 2.3.0` con las versiones que quieras fijar. Puedes indicar una sola opción. El script toma de GitHub los SHA-256 oficiales para Linux x86-64 y guarda cada versión con su hash. CI verifica las descargas contra esos valores antes de instalarlas.

Para compilar en local, instala las versiones indicadas y añade `hugo` y `sass` al `PATH`. Puedes comprobar tu instalación con `hugo version` y `sass --embedded --version`.

Los workflows de [`.github/workflows/`](.github/workflows/) fijan cada acción a un commit completo y anotan su versión. Al actualizar una acción, sustituye el SHA y el comentario por los de la nueva versión del repositorio oficial.

El workflow **Versiones de dependencias** compara las acciones, Hugo, Dart Sass, las bibliotecas versionadas del navegador y las dependencias directas de Quizdown con GitHub Releases o npm. El informe aparece en el resumen de cada ejecución. El control es semanal en la rama predeterminada, también se ejecuta al cambiar las referencias en `dev` o `main` y se puede lanzar manualmente desde GitHub Actions. En local, ejecuta `python3 .github/scripts/check-dependency-versions.py` con Python 3.11 o posterior. Los scripts que sirve cada proveedor sin una versión comparable aparecen al final del informe.

Si usas otra versión de Hugo en otros proyectos, puedes guardar el ejecutable de este sitio en `.local/bin/hugo` y ejecutar `PATH="$PWD/.local/bin:$PATH" bash view.sh` desde la raíz.

Las plantillas y los *shortcodes* derivados de Hugo Blox se mantienen en `layouts/`, y sus estilos y scripts en `assets/`. Hugo puede compilar las tres ediciones desde un clon limpio. Las bibliotecas especializadas, como Reveal.js, se cargan desde sus CDN.

El buscador nativo de Hugo genera un índice por edición en `/_search/`. La configuración `search` de `config/_default/hugo.yaml` controla qué páginas se indexan. Las fichas con `build.render: never` siguen disponibles en sus listados. Para excluir una página publicada del índice, añade su ruta lógica a `search.excludes`.

Para buscar una frase exacta, escríbela entre comillas, por ejemplo `"efecto fotoeléctrico"`. El hook [search-meta](layouts/_build/search-meta.html) usa los títulos de navegación de cada idioma para identificar la sección, el curso y la materia. Las diapositivas se distinguen de los apuntes aunque compartan título. El parámetro `q` de la URL permite compartir la búsqueda.

Con `hugo --minify`, el sitio usa `myminify` también para el HTML. Para comparar con la configuración anterior sin editar archivos, ejecuta `HUGOxMINIFYxMINIFIER=tdewolff HUGOxMINIFYxDISABLEHTML=true hugo --minify --destination /tmp/fq-tdewolff`.

En `config/_default/params.yaml`, `seasonal.halloween: true` activa la tipografía Eater para los encabezados y los murciélagos. `seasonal.christmas: true` activa la versión navideña. Si ambos parámetros están activos, se muestra Halloween. Con ambos desactivados se usa el tema habitual.

Goldmark reconoce las fórmulas delimitadas y Hugo las convierte a MathML durante la compilación con KaTeX y `transform.ToMath`. Si una expresión es incompatible, Hugo indica su ubicación. El Tutor IA usa KaTeX en el navegador al recibir fórmulas.

```sh
bash view.sh                # Vista previa
source get_last_commit_hash.sh && hugo --minify
node --test tests/*.test.mjs workers/notes-tutor/test/*.test.mjs
```

La compilación genera `public/es/`, `public/en/` y `public/ca/`. Cada subida a `main` publica las tres ediciones en producción. Cada subida a `dev` publica la edición española en [dev.fisiquimicamente.com](https://dev.fisiquimicamente.com/).
