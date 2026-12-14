# Seguridad y privacidad

Versión experimental para una instalación privada. Falta una auditoría independiente. No compartas la instalación entre usuarios que necesiten aislamiento. Quien administra el host puede acceder a los datos. Restringí el panel por VPN o un proxy de acceso con MFA y aplicá límites de tráfico y tamaño antes del servidor.

- Credenciales OAuth almacenadas en SQLite, textos de la cola y videos se cifran con AES-256-GCM mediante DATA_KEY. Los identificadores, nombres, horarios y estados permanecen sin cifrar en el volumen. Usá cifrado de disco y copias protegidas. Los archivos se cargan en memoria y se eliminan lógicamente tras la aceptación. Un fallo conserva el archivo hasta descartar el registro o completar un reintento. Las páginas antiguas de SQLite y respaldos anteriores a 0.2 pueden conservar restos sin cifrar.
- Respaldá data/ con el servicio detenido y guardá DATA_KEY por separado. Probá la restauración en un entorno aislado sin salida a proveedores. Cambiar o perder DATA_KEY impide leer los datos existentes.
- Las sesiones duran doce horas y se invalidan al reiniciar. La cookie es HttpOnly, SameSite=Lax y Secure en HTTPS. Se comprueba el origen en las escrituras. El límite de acceso es global y puede bloquear temporalmente al administrador.
- Para retirar una cuenta, cancelá los pendientes, desconectá en el panel y revocá la aplicación en el proveedor. La desconexión elimina el historial local, sin borrar publicaciones remotas ni copias de seguridad. En caso de exposición, revocá primero en el proveedor, reemplazá ADMIN_KEY y reiniciá. Si se filtró DATA_KEY, usá una base nueva con otra clave y reconectá las cuentas.
- No hay telemetría integrada. El servidor se comunica con las redes al vincular, consultar o enviar. Revisá los registros del proxy y del host. Nunca envíes secretos ni bases de datos en reportes.

Para reportar vulnerabilidades, usá el canal privado de seguridad del repositorio si está habilitado. Evitá publicar datos sensibles en incidencias.
