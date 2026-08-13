# Chatbot asistente

Bot personal de WhatsApp (Baileys) con panel de personalización local. Todo corre en la PC:
ningún servidor escucha fuera de `127.0.0.1` y no hay hosting, túneles ni dominios públicos.

## Qué hace

- Tareas y recordatorios por WhatsApp, con aviso en el horario indicado.
- Puente de decisión: un proceso local (Claude Code u otro) deja una pregunta, el bot la manda
  por WhatsApp, espera la respuesta y la deja disponible como archivo JSON o fila en la base.
- Panel local para crear comandos propios, activar o desactivar funcionalidades, ver eventos y
  guardar opciones nuevas descritas en lenguaje natural.

## Stack

Node 20 LTS · TypeScript strict (ESM) · pnpm · Baileys · Fastify (solo panel) · SQLite +
Drizzle · Zod · Pino · Vitest.

## Puesta en marcha

Todo esto se hace desde la red de casa, nunca desde la red o la VPN del trabajo: el QR vincula
el número personal.

```bash
pnpm install
cp .env.example .env      # completar OWNER_PHONE y SETTINGS_PANEL_TOKEN
pnpm db:migrate
pnpm auth:qr              # escanear el QR desde WhatsApp > Dispositivos vinculados
pnpm dev                  # bot + panel
```

Generar el token del panel:

```bash
node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"
```

El panel queda en `http://127.0.0.1:4785` y pide ese token la primera vez.

## Comandos del bot

Solo responde a `OWNER_PHONE` (y a los números de `EXTRA_ALLOWED_SENDERS`, si se agregan).

| Comando | Para qué |
| --- | --- |
| `/tarea comprar pan` | anota una tarea sin horario |
| `/recordatorio manana 9:00 llamar al banco` | programa un aviso |
| `/pendientes` | lista lo pendiente |
| `/hecho 12` · `/cancelar 12` | cierra un item |
| `/preguntas` · `/responder <id> <texto>` · `/descartar <id>` | puente de decisión |
| `/ayuda` · `/ping` · `/estado` | ayuda y diagnóstico |

Formatos de horario que entiende: `18:30`, `hoy 20:00`, `manana 9:00`, `pasado mañana 7:15`,
`en 45m`, `en 2 horas`, `en 3 dias`, `25/12 10:00`, `01/03/2027 10:00`.

Un mensaje suelto (sin `/`) se toma como respuesta a la pregunta abierta más vieja del puente.

## Puente de decisión

```bash
pnpm ask --question "¿Sigo con el refactor?" --options "si,no" --source claude-code
```

Bloquea hasta que llegue la respuesta por WhatsApp, la imprime por stdout y sale con 0. Si
vence o se cancela, sale con 1. Además deja `data/decision-outputs/<id>.json` para procesos que
prefieran leer un archivo.

## Scripts

| Script | Qué hace |
| --- | --- |
| `pnpm dev` | bot + panel con recarga |
| `pnpm panel` | solo el panel, sin conectarse a WhatsApp |
| `pnpm auth:qr` | vincula o renueva la sesión |
| `pnpm ask` | deja una pregunta y espera la respuesta |
| `pnpm backup` | copia la base a `data/backups/` |
| `pnpm db:generate` · `pnpm db:migrate` | migraciones de Drizzle |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | verificaciones |

## Estructura

```
src/
  config/        env validado con Zod (y TZ del proceso)
  db/            cliente sqlite, schema drizzle, migraciones
  whatsapp/      conexión Baileys, registro y router de comandos
  modules/       reminders · decision-bridge · settings · events · core
  panel/         servidor Fastify + frontend sin build
  bot.ts         arranque del proceso
scripts/         auth-qr, ask, panel, backup, migrate
```

Las dependencias van de router a service y de service a repository, nunca al revés. El router
solo parsea; la base se toca únicamente desde los repositories.

## Qué nunca sale de la PC

- `data/wa-auth/` tiene las credenciales de la sesión: quien las copie puede escribir como vos
  sin escanear ningún QR. Está en `.gitignore` y no se sube a ningún lado.
- `data/assistant.sqlite`, los backups y el `.env` tampoco se versionan.
- Si alguna vez se filtran: cerrar la sesión desde WhatsApp > Dispositivos vinculados, borrar
  `data/wa-auth/` y volver a correr `pnpm auth:qr`.

## Checklist manual de la conexión

La conexión real con Baileys no se testea automatizado. Ver `docs/checklist-manual.md`.
