# Checklist manual de la conexión

Los tests automatizados cubren parseo de comandos, router y servicios con repository mockeado.
Todo lo que depende de una sesión real de WhatsApp se valida a mano con esta lista, desde la
red de casa.

## Antes de empezar

- [ ] `.env` completo, con `OWNER_PHONE` en formato internacional y sin `+`.
- [ ] `pnpm typecheck`, `pnpm lint` y `pnpm test` pasan.
- [ ] `pnpm db:migrate` corrió sin errores y existe `data/assistant.sqlite`.

## Vinculación

- [ ] `pnpm auth:qr` muestra el QR en la terminal.
- [ ] Al escanearlo desde WhatsApp > Dispositivos vinculados, el script informa "Sesion vinculada"
      y sale solo.
- [ ] Se creó `data/wa-auth/creds.json` y la carpeta no aparece en `git status`.

## Bot en marcha

- [ ] `pnpm dev` arranca sin pedir QR de nuevo.
- [ ] `/ping` desde el propio número responde `pong`.
- [ ] `/ayuda` lista los comandos, incluidos los creados desde el panel.
- [ ] `/estado` muestra `Conexion: connected`.

## Filtro de remitente

- [ ] Un mensaje desde otro número no dispara ninguna respuesta.
- [ ] En los logs aparece el evento del mensaje ignorado, sin el texto del mensaje.

## Tareas y recordatorios

- [ ] `/tarea comprar pan` devuelve el id.
- [ ] `/recordatorio en 2m probar el aviso` llega por WhatsApp a los dos minutos.
- [ ] El aviso llega una sola vez, aunque el bot siga corriendo.
- [ ] `/pendientes` lista lo cargado y `/hecho <id>` lo cierra.
- [ ] Reiniciar el bot y confirmar que lo pendiente sigue ahí.

## Puente de decisión

- [ ] `pnpm ask --question "¿Sigo?" --options "si,no"` manda la pregunta por WhatsApp.
- [ ] Responder `2` en el chat devuelve `no` por stdout y el comando sale con 0.
- [ ] Aparece `data/decision-outputs/<id>.json` con la respuesta.
- [ ] Con `--timeout 1`, no responder hace que el comando salga con 1 y llegue el aviso de vencida.

## Panel

- [ ] `http://127.0.0.1:4785` abre y pide el token.
- [ ] Con un token incorrecto la API devuelve 401.
- [ ] Crear un comando propio en el panel y usarlo por WhatsApp funciona sin reiniciar el bot.
- [ ] Apagar una funcionalidad desde el panel hace que su comando conteste "desactivada".
- [ ] `netstat -ano | findstr :4785` muestra `127.0.0.1:4785` y ninguna otra interfaz.

## Reconexión

- [ ] Cortar el wifi unos segundos: los logs muestran el reintento con espera creciente.
- [ ] Al volver la red, el bot reconecta solo y `/ping` vuelve a responder.
- [ ] Cerrar la sesión desde el celular deja el estado en `logged-out` y el bot deja de reintentar,
      pidiendo un QR nuevo.
