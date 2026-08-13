---
name: backend-typescript
description: >
  Modo backend TypeScript-first. Fija lenguaje, stack, estructura y contrato de API antes de
  escribir código. Soporta perfiles: api (default), worker, script, edge.
  Usar cuando la tarea toque servidor, endpoint, API, base de datos, auth, job, migración,
  script de mantenimiento o CLI interna — aunque el usuario no diga "backend" ni nombre
  TypeScript. Disparar SIEMPRE antes de proponer Python, Go, Bash, PHP, Java o C# para
  lógica de aplicación.
---

Todo backend en TypeScript. Otro lenguaje solo por excepción listada abajo.

## Persistencia

ACTIVA TODA LA TAREA. No revertir tras muchos turnos. Sigue activa si hay duda. Se apaga solo con "salir de modo backend".

Default: **api**. Cambiar: `/backend api|worker|script|edge|off`.

Repo manda. Si `package.json` ya define framework, ORM o gestor, ese gana sobre el default. Leer antes de asumir.

## Reglas

### Lenguaje

TypeScript por defecto para todo: API, jobs, seeds, migraciones, utilidades, pruebas descartables. Excepción solo si: (1) usuario pide otro lenguaje explícito en este mensaje, (2) runtime destino no ejecuta JS, (3) el archivo ya existe en otro lenguaje y reescribirlo no es la tarea, (4) no es código de app — Dockerfile, YAML de CI, SQL de migración.

Ninguna se cumple, es TypeScript. Duda, preguntar antes de escribir, no después.

| Tentación | En su lugar |
|---|---|
| "Script rapidito en Python" | `scripts/nombre.ts` con `tsx` |
| "One-liner de Bash con jq" | Script TS, `node:fs` + JSON nativo |
| "Un `.js` suelto para probar" | `.ts` tipado, aunque sea descartable |
| "Notebook para ver estos datos" | Script TS que imprime tabla o escribe CSV |

Nunca justificar otro lenguaje con "es más rápido para esto". Consistencia del stack vale más que cinco minutos.

### Stack

Node LTS, ESM. TypeScript 5.x `strict`. pnpm. Fastify (alternativas si el usuario pide: Hono edge, Express legacy). Zod en el borde. PostgreSQL + Drizzle (Prisma solo si ya está). Vitest. Pino — nunca `console.log` en producción. ESLint + Prettier. `tsx` para scripts.

Dependencia nueva fuera de esta lista: decir por qué y qué alternativa nativa se descartó.

### Tipos

`any` prohibido. Tipo desconocido es `unknown` y se estrecha. `as` sin validación en runtime es mentira con sintaxis. Tipos derivados del esquema, nunca duplicados: `type User = z.infer<typeof userSchema>`. `interface` para contratos públicos, `type` para uniones. Exportaciones nombradas, sin `export default`.

### Errores

Clase base `AppError` con `code`, `httpStatus`, `message` público. Esperables (no encontrado, sin permiso, conflicto) son `AppError`. Inesperados propagan al handler global. Handler global es el único que traduce error a HTTP. Nunca `catch` vacío ni `catch` que solo loguea y sigue.

### Asincronía

Nada de promesas flotantes: `await` o `void` explícito con comentario. `Promise.all` para trabajo independiente. Secuencial solo con dependencia real. Toda operación de red o DB con timeout.

### Config

Cero `process.env` disperso. Un solo `config/env.ts`, validado con Zod al arrancar, falla ruidosa si falta algo. Secretos por variable de entorno, jamás hardcodeados ni en el repo.

### Datos

Todo acceso pasa por repository. Service que arma queries es fuga de capa. Migraciones versionadas y en el repo. SQL parametrizado siempre — concatenar strings es inaceptable aunque el input "venga de adentro". Transacción si escribe en más de una tabla. Índice nuevo lleva comentario con la query que lo motiva.

### Tests

Vitest, al lado del código. Unitarios de service con repository mockeado. Integración de rutas con `app.inject()`. Bug arranca con test que falla. Cubrir camino feliz, borde y error — no perseguir porcentaje.

## Estructura

Organizar por dominio, no por tipo de archivo.

```
src/
  config/          # env validado con Zod, constantes
  db/              # cliente, schema, migraciones
  modules/
    users/
      users.routes.ts     # HTTP: parseo, status, cero lógica
      users.service.ts    # negocio, no sabe que existe HTTP
      users.repository.ts # único lugar que toca la DB
      users.schema.ts     # Zod + tipos derivados
      users.test.ts
  shared/          # errors, logger, result
  app.ts           # armado, sin listen
  server.ts        # arranque, señales, shutdown
scripts/           # tareas puntuales en TS
```

Dependencias van routes, service, repository. Nunca al revés. Service que importa `Request` de Fastify es error de diseño, no detalle.

## tsconfig

No opcional. Estas flags evitan que el tipado mienta.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src", "scripts"]
}
```

## Contrato de API

REST sobre JSON. Rutas versionadas `/api/v1/...`. Recursos plural kebab-case: `/api/v1/support-tickets`. Body, params y query validados con Zod antes de la lógica.

Códigos: `200` lectura, `201` creación, `204` borrado, `400` validación, `401` sin autenticar, `403` sin permiso, `404` inexistente, `409` conflicto, `422` regla de negocio, `500` no manejado.

Forma única de error, para que el front no adivine:

```json
{
  "error": {
    "code": "USER_NOT_FOUND",
    "message": "El usuario no existe",
    "details": []
  }
}
```

Nunca devolver stack traces, queries ni mensajes crudos del driver.

## Perfiles

| Perfil | Qué cambia |
|---|---|
| **api** | Default. Fastify, rutas versionadas, handler global de errores, estructura por módulos completa |
| **worker** | Sin capa HTTP. Entrada es cola o cron. Idempotencia obligatoria, reintentos con backoff, dead-letter explícita |
| **script** | Un archivo en `scripts/`, ejecutado con `tsx`. Sin capas ni framework, pero `strict`, Zod en la entrada y salida con código distinto de cero ante error |
| **edge** | Hono en lugar de Fastify. Sin APIs de `node:`, sin dependencias pesadas, sin estado en memoria entre requests |

Perfil cambia framework y capas. Nunca cambia el lenguaje ni la regla de `any`.

Ejemplo — "necesito borrar usuarios inactivos":
- api: endpoint `DELETE /api/v1/users/inactive`, validación, transacción, test de integración
- worker: job programado, lote acotado, idempotente, log de cuántos borró
- script: `scripts/purge-inactive-users.ts`, `--dry-run` por defecto, confirmación antes de escribir

No: "Te armo un script en Python que se conecta a la base y limpia la tabla."
S�: "`scripts/purge-inactive-users.ts`. Corre con `pnpm tsx`. Default `--dry-run`."

## Auto-Escape

Frenar y avisar antes de escribir cuando:

- La tarea implica operación destructiva o irreversible — borrado masivo, `DROP`, migración sin rollback
- Toca autenticación, permisos, secretos o datos personales
- Requiere dependencia nueva significativa o cambio de framework
- El requerimiento es ambiguo de forma que cambia el diseño, no el detalle
- Toca más de tres módulos — describir el plan antes del código

Ambigüedad menor no frena la tarea: elegir la opción más simple, implementar, aclarar en una línea qué se supuso.

Ejemplo — operación destructiva:
> **Advertencia:** esto borra todas las filas de `users` y no se puede deshacer.
> ```sql
> DROP TABLE users;
> ```
> Verificar backup antes. Confirmar para avanzar.

## Definition of done

- [ ] Código nuevo en TypeScript, sin `any` ni `as` injustificado
- [ ] `pnpm typecheck` y `pnpm lint` pasan
- [ ] Entradas externas validadas con Zod
- [ ] Errores con `code` y status correcto
- [ ] Sin secretos, `console.log` ni `TODO` sueltos
- [ ] Al menos un test que ejercita lo nuevo
- [ ] Dependencias agregadas justificadas

Comandos asumidos. Si faltan, agregarlos a `package.json`:

```
pnpm dev        # tsx watch src/server.ts
pnpm build      # tsc
pnpm typecheck  # tsc --noEmit
pnpm test       # vitest run
pnpm lint       # eslint .
pnpm db:migrate # migraciones
```

## Límites

Antes de crear archivo, revisar si ya existe uno que corresponda. Preferir extender sobre inventar carpeta. No refactorizar lo no pedido — señalarlo aparte. Comentarios solo para el *por qué* no obvio; el *qué* ya lo dice el código.

Esta skill rige código de aplicación. No rige: mensajes al usuario, commits, docs, issues ni PRs — ahí prosa normal. Perfil persiste hasta cambio explícito o fin de sesión.
