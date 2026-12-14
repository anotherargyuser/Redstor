# Contribuir a Redstor

Podés participar en español o inglés. Una buena primera contribución es probar la demo desde cero e identificar un paso que no se entienda.

## Reproducir un problema

1. Con Node.js 24, ejecutá `node demo.js` y usá contenido ficticio.
2. Indicá la versión de Node, navegador, sistema operativo y si usaste demo o un proveedor real.
3. Describí los pasos mínimos, el resultado esperado y lo que ocurrió. Si afecta la agenda, incluí la zona horaria y una fecha ficticia.

Para problemas de seguridad consultá [SECURITY.md](SECURITY.md). No adjuntes bases de datos, secretos, mensajes privados ni direcciones OAuth con parámetros.

## Enviar un cambio

Trabajá en una rama separada. Agregá una prueba que demuestre el comportamiento esperado y ejecutá `node --test`. Si cambiaste el panel, ejecutá también `node scripts/check-ui.js /ruta/a/chrome` con Chrome o Chromium disponible. La prueba abre un perfil temporal y usa datos simulados.

En el pull request, explicá el impacto para el usuario, cómo verificaste el cambio y si requiere migraciones o permisos nuevos. Si un proveedor exige credenciales, simulá las respuestas en las pruebas públicas. Antes de publicar revisá los archivos incluidos y el correo del autor del commit.
