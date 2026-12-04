# Quizdown en FisiQuímicamente

Hugo publica el artefacto local de `assets/js/vendor/` con huella e integridad. La compilación habitual del sitio usa ese archivo directamente.

Para regenerarlo desde este directorio:

```sh
npm ci --ignore-scripts
npm run build
```

La reconstrucción usa la fuente de Quizdown 0.6.0 del commit fijo en `build.mjs`, verifica su SHA-256 y aplica `source.patch`. El lockfile fija las dependencias. Se genera un único script de navegador con su licencia y las de las dependencias incorporadas. Para usar un archivo de fuente local y elegir el destino, ejecutar `npm run build -- /tmp/quizdown /tmp/quizdown-source.tar.gz`.

`source.patch` adapta el renderizador de Quizdown a la API de Marked, muestra los errores de renderizado como texto e incorpora las hojas de estilo al componente. La compilación conserva la API de Quizdown que usan las plantillas y el cargador diferido. Al actualizar, comprobar en vista previa «Tipos de plásticos», «Grafeno» y las páginas de carga directa. Revisar los iconos en claro y oscuro, las traducciones, las fórmulas y la corrección de respuestas.
