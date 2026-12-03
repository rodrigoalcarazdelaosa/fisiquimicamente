---
title: "🕵️ Política de privacidad"
url: "/privacidad/"
reading_time: false  # Show estimated reading time?
share: false  # Show social sharing links?
profile: false  # Show author profile?
commentable: false  # Allow visitors to comment? Supported by the Page, Post, and Docs content types.
editable: false  # Allow visitors to edit the page? Supported by the Page, Post, and Docs content types.

---

[<img draggable="false" class="icon" alt="fisiquimicamente" src="/icon/logo-fisiquimicamente.svg">](/) está publicada con [**Hugo Blox**](https://hugoblox.com?aff=K4VGj)[^1] para [<img draggable="false" class="icon" alt="hugo" src="/icon/hugo.svg">](https://gohugo.io). El formulario, el tutor y la analítica utilizan los servicios que se describen a continuación.

## Formulario de contacto

Cuando envías el [formulario de contacto](/#contacto), Formspree recibe tu nombre, correo electrónico y mensaje para que podamos tramitar tu consulta y responderte. Formspree almacena los envíos y puede enviar una copia al buzón de contacto. Hemos fijado un plazo de borrado de 30 días desde la recepción para los envíos y las copias del buzón. Formspree explica sus propios criterios de conservación en su [política de privacidad](https://formspree.io/legal/privacy-policy/#retention).

## Tutor de los apuntes

Cuando preguntas al tutor, tu navegador envía a Cloudflare la pregunta, el título, la URL, el idioma y las etiquetas de los apuntes, el nombre y un extracto del apartado, el texto que hayas seleccionado y hasta seis mensajes anteriores. Cloudflare Workers AI usa esos datos para generar la respuesta. Evita incluir datos personales. La IA puede equivocarse.

El historial se mantiene en la memoria de la página hasta que lo borras o sales de ella. El Worker usa la dirección IP para limitar la frecuencia de las consultas. Para diagnosticar el servicio guarda métricas como tiempos, estado y número de tokens en Workers Logs, con una retención de siete días en el plan actual. El texto de la conversación, el extracto y la selección quedan fuera de ese registro. Para la inferencia estándar, Cloudflare indica que conserva las entradas y salidas el tiempo necesario para responder, con las excepciones previstas en su política. [Datos en Workers AI](https://developers.cloudflare.com/workers-ai/platform/data-usage/) · [Retención de los registros](https://developers.cloudflare.com/observability/pricing/#plans).

## Analítica y preferencias

Usamos Counterscale, alojado en Cloudflare, para medir las visitas y conocer su procedencia. Registra el dominio y la ruta visitados, la referencia externa o de campaña y datos como el navegador, el tipo de dispositivo y el país aproximado. Puede incluir parámetros UTM de origen, medio, campaña, término y contenido. Workers Analytics Engine conserva los datos durante tres meses. Las estadísticas del archivo diario de Cloudflare R2 tienen una caducidad configurada de 90 días desde la creación de cada archivo. [Retención de Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/limits/#data-retention).

Tu navegador guarda tu preferencia de tema en el almacenamiento local.

## Servicios y contenidos externos

Algunas páginas cargan visores PDF de Adobe, vídeos de YouTube o Vimeo, publicaciones de X y contenidos interactivos de CodePen, Imgur o H5P. Cuando se carga uno de estos contenidos, el proveedor puede recibir datos de conexión, como la dirección IP y la información del navegador, y aplicar su propia política de privacidad. Algunos se cargan al abrir la página y otros al interactuar con ellos. Estos son otros servicios que utiliza el sitio, con enlaces a sus políticas[^2].

[^1]: <a href="https://hugoblox.com/sponsor/?aff=K4VGj">Únete a <strong><em>All Access</em></strong> para desbloquear blox y plantillas exclusivas</a>.

[^2]: Se enlazan también sus respectivas políticas de privacidad.

- [<img draggable="false" class="icon" alt="github" src="/icon/github.svg"> GitHub](https://docs.github.com/es/github/site-policy/github-privacy-statement) para el alojamiento de su [código fuente](https://github.com/rodrigoalcarazdelaosa/fisiquimicamente).
- [<img draggable="false" class="icon" alt="cloudflare" src="/icon/cloudflare.svg"> Cloudflare](https://www.cloudflare.com/es-es/privacypolicy/) para alojar el sitio y Counterscale y ejecutar el tutor.
- [<img draggable="false" class="icon" alt="formspree" src="/icon/formspree.svg"> Formspree](https://formspree.io/legal/privacy-policy/) para el [formulario de contacto](/#contacto).
- [<img draggable="false" class="icon" alt="google-fonts" src="/icon/google-fonts.svg"> Google Fonts](https://policies.google.com/privacy) para tipografías[^3].
- [<img draggable="false" class="icon" alt="paypal" src="/icon/paypal.svg"> Paypal](https://www.paypal.com/es/webapps/mpp/ua/privacy-full) para los *cafés* ([donativos](/donativos))[^4].
- [<img draggable="false" class="icon" alt="cc" src="/icon/cc.svg"> Creative Commons](https://creativecommons.org/privacy/) para la [licencia](/licencia).

[^3]: Actualmente la web utiliza las tipografías [Cabin Sketch](https://fonts.google.com/specimen/Cabin+Sketch), [EB Garamond](https://fonts.google.com/specimen/EB+Garamond) e [Inconsolata](https://fonts.google.com/specimen/Inconsolata). Además, [Cloudflare Fonts](https://www.cloudflare.com/es-es/cloudflare-fonts/) está activado.

[^4]: Con el fin de cubrir los gastos de la web relacionados con el dominio y el alojamiento. FisiQuímicamente funciona sin anuncios.
