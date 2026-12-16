# Redstor

**Programá videos de YouTube y publicaciones de Mastodon desde tu propio servidor.** Redstor organiza borradores, envíos y respuestas en un panel en español.

[English quick start](docs/english.md) · [Demo local](#probar-sin-cuentas) · [Despliegue](#desplegar-una-instancia-persistente) · [Seguridad](SECURITY.md)

Versión experimental 0.5.0 · MIT · Node.js 24 · SQLite.

Para probarlo sin cuentas, ejecutá `node demo.js` desde la carpeta del proyecto. Abrí <http://localhost:3000> con la clave temporal que aparece en la terminal. La demo funciona en memoria y simula los envíos.

![Panel de Redstor con el editor, la búsqueda y la opción de devolver un envío a borradores. Datos simulados.](docs/panel.png)

**Probá este recorrido.** Escribí una publicación y programala para mañana. Abrí Agenda y elegí **Volver a borrador**. En Actividad, editá el texto y seleccioná **Preparar envío**. Vas a encontrar la fecha original y, si habías adjuntado un video, se conserva sin volver a subirlo.

Si Redstor te sirve, podés [darle una estrella en GitHub](https://github.com/anotherargyuser/Redstor) o [contarnos qué paso te resultó difícil](https://github.com/anotherargyuser/Redstor/issues/new). Evitá incluir credenciales o contenido privado.

## Alcance actual

Redstor busca servir de puente entre tus redes sociales y asistentes como Duet, Dots y Grokbot. Al usar las API oficiales y OAuth, reduce la dependencia de sesiones de navegador que pueden interrumpirse con pedidos de inicio de sesión o CAPTCHA que un agente no puede completar por sí solo.

Hoy podés gestionar YouTube y Mastodon desde el panel. La conexión directa con agentes está en desarrollo. Si una plataforma exige verificar tu identidad o renovar el acceso, tendrás que completar ese paso en el proveedor.

Un administrador por instalación, varias cuentas y hasta cinco destinos por envío. Cada persona puede desplegar su propia copia. El servidor mantiene la agenda aunque se cierre el navegador.

### Probar un envío a varias cuentas

1. En la demo, elegí **Estudio Aurora**, abrí **Agregar destinos** y marcá **Radio Sur**.
2. Escribí un texto y elegí una hora futura. Revisá las dos cuentas antes de confirmar. También podés guardar borradores independientes.
3. En Actividad, abrí **Destinos** para comparar los estados. Para editar, pausar o reintentar una copia, elegí su cuenta en la barra superior. Eliminar una copia la quita del resumen.

Todas las cuentas reciben el mismo texto, archivo, horario y visibilidad. Si incluís YouTube, agregá un título y un video MP4. El título solo se usa en YouTube. La opción Privado se limita a YouTube y los mensajes directos a una sola cuenta. Las cuentas de prueba no se mezclan con las reales.

El navegador carga el archivo una vez. El servidor guarda una copia cifrada por destino, por lo que cinco videos de 64 MiB pueden ocupar unos 320 MiB más el espacio del diario de SQLite. El guardado es conjunto. La entrega se realiza en serie y cada proveedor puede aceptar o rechazar su copia de forma independiente.

| Función | YouTube | Mastodon |
| --- | --- | --- |
| Publicar ahora o programar | MP4 con título y descripción | Texto con MP4 opcional |
| Editar desde el historial | Descripción | Texto de publicaciones que no sean directas |
| Bandeja y respuestas | Comentarios principales recientes del canal | Menciones recientes, incluidas directas |
| Mensajes directos | Sin soporte | Elegir Mensaje directo y empezar con @usuario@servidor |

Los conectores usan API oficiales. Las pruebas usan simulaciones. Validá cada integración con cuentas de prueba antes de usarla con contenido real. La bandeja recupera una página al abrirla. La edición se limita a publicaciones enviadas desde esta instalación. El estado publicado indica aceptación de la API, el proveedor aún puede procesar o restringir el video.

## Trabajo editorial

### Planificar el mes

En **Agenda → Ver mes**, cada número naranja indica cuántos envíos tiene ese día la cuenta actual. Seleccioná una fecha para ver sus publicaciones. **Usar fecha en el editor** conserva la hora elegida o propone las 09:00. Si esa hora ya pasó hoy, propone un horario dentro de 15 minutos cuando aún queda tiempo. Revisá el horario antes de confirmar.

![Vista mensual de la agenda con datos de prueba](docs/agenda.png)

**Exportar .ics** descarga los horarios visibles según la cuenta, el período y la búsqueda. Cada evento tiene un nombre genérico, sin contenido, nombres de cuenta ni videos. Es una copia estática. Si cambiás una publicación en Redstor, actualizá también tu calendario externo.

**Duplicar** guarda una copia independiente como borrador sin programarla. Los borradores y pendientes duplicados conservan el MP4 y ocupan espacio adicional. Una vez aceptado el envío, el servidor elimina el archivo, así que solo podés reutilizar el texto en Mastodon. Para YouTube volvé a adjuntar el video desde el editor.

Al crear una publicación, revisá destino, audiencia, texto, horario y nombre del archivo en la confirmación. **Volver a editar** conserva el formulario. La confirmación no reproduce el archivo ni imita el diseño de la red.

### Ajustes y cuentas

El panel principal reúne el editor, la actividad, la agenda y la bandeja. Abrí **Avanzado** para conectar cuentas, ver el resumen por estado, ordenar el historial o acotarlo por fechas. Los atajos **En una hora** y **Mañana, 09:00** completan el editor sin enviar contenido.

La vista compacta y la confirmación de borradores se recuerdan en el navegador. El filtro de fechas usa la hora local y afecta tanto a Actividad como a Agenda. Para retirarlo usá **Quitar filtros de fecha**.

Para desconectar una cuenta, primero completá o descartá sus borradores y envíos en revisión, cancelá los programados que no quieras enviar y esperá a que terminen los que están en curso. Redstor protege esos registros y sus archivos hasta que los resuelvas. Desconectar elimina el historial local de la cuenta.

- Elegí la cuenta de destino antes de escribir. Si hay contenido sin guardar, el panel pide confirmación antes de cambiar de cuenta.
- Buscá por título o texto y filtrá por estado en Actividad. La búsqueda ignora mayúsculas y tildes. Si otra pestaña cambió el registro, revisá la versión actual antes de guardar o eliminar.
- En Actividad podés editar un borrador o preparar su envío. YouTube requiere título, descripción y video. Si querés cambiar el archivo o la visibilidad, creá otro registro y descartá el anterior.
- Agenda agrupa los próximos envíos de la cuenta por día y hora del navegador. Reprogramar permite modificar el texto y el horario mientras el envío siga pendiente. Volver a borrador detiene el envío y conserva el horario como sugerencia si todavía está en el futuro. Eliminar borra también el archivo local.
- En Revisar, verificá el resultado directamente en la red. Si el contenido ya está publicado, descartá el registro local. Si falta, podés reutilizar el archivo con Reintentar. Un reintento manual puede duplicar publicaciones.
- Bandeja recupera la primera página de comentarios o menciones al pulsar el botón. La respuesta en Mastodon hereda la visibilidad de la publicación de origen y menciona al autor.

## Probar sin cuentas

Con Node.js 24 disponible, ejecutá desde la raíz del proyecto. No hay paquetes npm para instalar.

```sh
node --test
node demo.js
```

Abrí http://localhost:3000 y usá la clave temporal que muestra la terminal. La demo guarda todo en memoria y se pierde al cerrar el proceso. Usá la cuenta Estudio Aurora para simular publicaciones. Las conexiones externas están desactivadas en este modo.

## Actualizar desde 0.1.0

Detené la instancia anterior, respaldá data/ y conservá las claves y el origen de Mastodon. Reservá espacio adicional para los videos pendientes y el diario de SQLite. En el primer arranque se comprueba DATA_KEY, se cifran los videos pendientes existentes y los envíos interrumpidos pasan a revisión. Los respaldos anteriores pueden contener videos sin cifrar. Para volver a 0.1.0 restaurá una copia previa a la migración. No apuntes el servidor anterior a la base convertida.

## Desplegar una instancia persistente

1. Elegí un servidor con Docker Compose o un servicio que ejecute procesos Node 24 continuos, volumen persistente y HTTPS. GitHub aloja el código. GitHub Pages por sí solo no ejecuta el servidor.
2. Generá dos valores independientes ejecutando dos veces el siguiente comando en el entorno de destino. Guardá uno como ADMIN_KEY y el otro como DATA_KEY en el gestor de secretos del host. La primera permite entrar al panel. La segunda debe tener 64 caracteres hexadecimales y permite recuperar los datos cifrados.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

3. Definí ORIGIN con la URL pública exacta, por ejemplo https://social.example.org sin barra final. Con Compose podés usar un archivo privado .env en la raíz con una línea NOMBRE=valor por variable. No lo subas al repositorio.
4. Ejecutá `docker compose up -d --build`. Configurá un proxy HTTPS hacia 127.0.0.1:3000 con límite de solicitud de 65 MiB y tiempo suficiente para subir videos. Evitá registrar las consultas de /callback. Con un host Node usá `node server.js`, HOST=0.0.0.0 en la red privada del servicio, PORT según el proveedor y disco persistente en data/. En contenedor montá /app/data con permiso de escritura para node.
5. Usá una sola réplica, sin suspensión automática. Comprobá /health y configurá alertas externas y reinicio ante caídas. La cola revisa vencimientos cada dos segundos en serie. Tras una caída, envía los pendientes vencidos. Revisá manualmente los envíos interrumpidos o fallidos en la red antes de reprogramarlos. El botón Eliminar borra la copia local.
6. Verificá el acceso, los respaldos y el reinicio antes de depender del servicio. El funcionamiento 24/7 depende del host. En entornos como Duet o Dots comprobá que admitan estos requisitos o accedé al panel alojado en otro servidor. No hay integración nativa con esos productos.

## Conectar cuentas

El administrador inicia sesión con la clave de la instalación. Las contraseñas sociales se ingresan únicamente en el proveedor. Redstor usa OAuth con estado de un solo uso y PKCE. Volvé a pulsar el botón de conexión para agregar otra cuenta.

### Mastodon

La instancia predeterminada es https://mastodon.social. Configurá MASTODON_ORIGIN antes de conectar para usar otra instancia HTTPS de confianza que admita PKCE y registro de aplicaciones. Mantené la misma instancia mientras existan cuentas vinculadas. Pulsá + Mastodon y autorizá el acceso. Los límites de texto y archivo dependen de la instancia. Las publicaciones directas son visibles para las cuentas mencionadas y carecen de cifrado de extremo a extremo.

[OAuth](https://docs.joinmastodon.org/methods/oauth/) · [Publicaciones](https://docs.joinmastodon.org/methods/statuses/) · [Videos](https://docs.joinmastodon.org/methods/media/)

### YouTube

Habilitá YouTube Data API v3 en un proyecto propio de Google Cloud. Configurá la pantalla de consentimiento y un cliente OAuth de aplicación web. Registrá la URL exacta ORIGIN seguida de /callback, por ejemplo https://social.example.org/callback. Cargá GOOGLE_ID y GOOGLE_SECRET como secretos del servidor y reiniciá. Pulsá + YouTube y elegí un canal. El permiso youtube.force-ssl permite gestionar videos y comentarios. Comprobá cuotas, caducidad de autorizaciones de prueba, requisitos de verificación y restricciones de privacidad del proyecto antes de publicar.

[OAuth de Google](https://developers.google.com/identity/protocols/oauth2/web-server) · [Subidas](https://developers.google.com/youtube/v3/docs/videos/insert) · [Edición](https://developers.google.com/youtube/v3/docs/videos/update) · [Respuestas](https://developers.google.com/youtube/v3/docs/comments/insert)

## Desarrollo

El servidor y el trabajador están en server.js, los adaptadores en networks.js y la interfaz en public/. Las pruebas en test/ se ejecutan con node --test. Para contribuir, agregá pruebas con identidades ficticias, describí los permisos adicionales y verificá que el flujo de demo siga funcionando. Consultá [seguridad](SECURITY.md) y [plan](ROADMAP.md).

## Contribuir

Consultá la [guía para contribuir](CONTRIBUTING.md). La prueba visual usa Chrome o Chromium ya instalado y una cuenta simulada. Para regenerar la imagen del panel, ejecutá `node scripts/check-ui.js /ruta/a/chrome --capture`.

El flujo de GitHub Actions ejecuta pruebas y construye la imagen en cada push o pull request. No despliega servicios ni publica imágenes en registros.

Proyecto creado con asistencia de ChatGPT y Codex.
