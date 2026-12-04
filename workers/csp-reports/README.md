# Informes de CSP de la vista previa

El Worker recibe informes CSP en `/csp-reports`. Los registros de Cloudflare guardan la directiva y el origen del recurso observado. El recolector descarta las rutas, parámetros de consulta, fragmentos, referencias y muestras de código. La consulta de los registros requiere acceso a la cuenta de Cloudflare.

Para activar la prueba en la edición de desarrollo, desplegar este Worker y configurar la variable de repositorio `CSP_REPORT_ENDPOINT` en GitHub con su URL HTTPS terminada en `/csp-reports`. El valor `PREVIEW_ORIGIN` de `wrangler.jsonc` tiene que corresponder al origen que sirve la vista previa. La publicación de `dev` usa esta variable para emitir la política de informe de `connect-src` y `frame-src`. La cabecera obligatoria sigue la configuración habitual.

Los informes se pueden consultar en **Workers → fisiquimicamente-csp-reports → Observability** filtrando por `csp_preview_report`. Para desactivar la prueba, vaciar `CSP_REPORT_ENDPOINT` y volver a generar la vista previa.
