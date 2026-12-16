# Plan de entrega

## 0.1 · Base implementada

Panel en español, simulación, OAuth, YouTube, Mastodon, programación local, historial, bandeja, Docker y pruebas. Límite de 64 MiB por MP4 y un envío simultáneo. La agenda usa la hora local del navegador convertida a tiempo absoluto.

## 0.2 · Implementada

Agenda diaria por cuenta, borradores, edición y reprogramación de pendientes, revisión de fallos y reintento manual. Cifrado de videos, migración automática desde 0.1 y comprobación de clave al inicio. Pruebas locales con proveedores simulados.

## Validación pendiente antes de producción

- Probar en HTTPS con cuentas de ensayo. Verificar consentimiento rechazado, renovación, revocación, caducidad, publicación privada, edición, respuesta y visibilidad real. Documentar cuotas y aprobaciones de cada proveedor.
- Probar reinicios durante una carga, restauración de copias, disco lleno y errores 429. Implementar conciliación antes de reintentar operaciones con resultado incierto.
- Incorporar cargas reanudables por streaming, control de espacio y borrado por antigüedad. Agregar pruebas de navegador, accesibilidad, auditoría de permisos y revisión independiente.
- Validar imagen de contenedor, alertas y operación continua con almacenamiento persistente.

## 0.3 · Implementada

Editor compacto, ajustes avanzados, búsqueda, filtros por estado y fecha, pausa de publicaciones sin perder el video y detección de ediciones simultáneas. Prueba de interfaz en Chrome con datos ficticios.

## 0.4 · Implementada

Calendario mensual con selección de día, exportación de horarios en iCalendar, revisión previa del editor y duplicación de publicaciones como borradores.

## 0.5 · Implementada

Publicación y borradores para hasta cinco cuentas, confirmación de destinos, guardado conjunto, seguimiento por cuenta y demo con dos perfiles.

## Próximas mejoras editoriales

Paginación de comentarios, filtros por conversación y textos específicos para cada red. Reducir el almacenamiento duplicado de videos sin perder la independencia de cada copia.

## Más redes

Evaluar primero Instagram profesional y páginas de Facebook, después LinkedIn y TikTok. Para cada proveedor verificar acceso oficial, revisión de aplicación, requisitos de mensajería y política de almacenamiento. Habilitar cada función solo después de pruebas de extremo a extremo. Sin recibir contraseñas ni automatizar sesiones web.

## 1.0 · Equipos e integraciones

Introducir espacios aislados, roles, aprobación editorial, registro de auditoría y autenticación multifactor. Exponer una API con credenciales revocables por alcance para clientes externos. Verificar compatibilidad en cada host y cliente antes de anunciar soporte.
