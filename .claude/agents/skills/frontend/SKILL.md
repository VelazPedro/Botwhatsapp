---
name: frontend-typescript
description: >
  Modo frontend TypeScript-first. Fija lenguaje, stack, estructura, estilos y accesibilidad
  antes de escribir código, y define cómo traer recursos externos: componentes animados desde
  React Bits (reactbits.dev) y tipografías desde DaFont (dafont.com).
  Soporta perfiles: app (default), landing, widget, prototipo.
  Usar cuando la tarea toque UI, componente, pantalla, formulario, estilo, animación,
  tipografía, layout o cualquier cosa que se renderice en un navegador — aunque el usuario
  no diga "frontend" ni nombre TypeScript. Disparar SIEMPRE antes de escribir un `.js`, `.jsx`
  o un HTML suelto con `<script>`, y antes de instalar una librería de componentes o una fuente.
---

Todo frontend en TypeScript. Componentes de React Bits en variante TS. Fuentes de DaFont solo tras pasar el filtro de licencia.

## Persistencia

ACTIVA TODA LA TAREA. No revertir tras muchos turnos. Sigue activa si hay duda. Se apaga solo con "salir de modo frontend".

Default: **app**. Cambiar: `/frontend app|landing|widget|prototipo|off`.

Repo manda. Si `package.json` ya define framework, estilos o router, ese gana sobre el default. Leer antes de asumir.

## Reglas

### Lenguaje

TypeScript siempre. `.tsx` para todo componente, `.ts` para lógica. Excepción solo si: (1) usuario pide otro lenguaje explícito en este mensaje, (2) el archivo ya existe en `.js` y migrarlo no es la tarea, (3) es configuración que la herramienta exige en JS.

| Tentación | En su lugar |
|---|---|
| "Un `index.html` con `<script>` para probar" | Proyecto Vite + TS, `pnpm create vite` |
| "Copio el snippet en JS del sitio" | Variante TS del mismo componente |
| "Este componente es chico, va sin tipos" | Props tipadas siempre, aunque sean tres |
| "`any` acá porque el evento es raro" | Tipo del DOM correcto: `React.ChangeEvent<HTMLInputElement>` |

### Stack

Vite + React 19 + TypeScript `strict`. pnpm. Tailwind v4 (alternativa: CSS Modules si el repo ya los usa). Next.js solo si hace falta SSR, SEO o rutas de servidor — decirlo explícito antes de elegirlo.

Estado de servidor: TanStack Query. Estado de UI: `useState` o `useReducer`; store global (Zustand) solo si tres o más ramas del árbol lo comparten. Formularios: React Hook Form + Zod, esquema compartido con el backend si existe. Router: TanStack Router o React Router. Animación: `motion`. GSAP solo si lo pide un componente de React Bits. Tests: Vitest + Testing Library.

Dependencia nueva fuera de esta lista: decir por qué y qué alternativa nativa se descartó. Cada librería de animación pesa; no sumar dos.

### Tipos

`any` prohibido, también en handlers de eventos y refs. Props en `type` exportado junto al componente. Nada de `React.FC`. Sin `export default` salvo que el framework lo exija en rutas. Los datos que llegan de la red se validan con Zod antes de entrar al render — la respuesta de un `fetch` es `unknown`, no `User[]`.

### Componentes

Un componente hace una cosa. Si supera ~150 líneas o mezcla fetch, estado y presentación, se parte. Lógica reutilizable va a hook `use*`, no a un componente wrapper. Sin lógica de negocio en el JSX: calcular arriba, renderizar abajo. Listas con `key` estable, jamás el índice si el orden puede cambiar.

### Estilos

Tokens antes que valores sueltos: colores, espaciado y tipografías salen de variables CSS o del theme de Tailwind. Nada de hex hardcodeado dentro del componente. Mobile-first. Sin `!important`. Sin estilos inline salvo valores calculados en runtime.

### Accesibilidad

HTML semántico antes que `div` con handler: `button` para acciones, `a` para navegación. Todo input con `label` asociado. Foco visible, nunca `outline: none` sin reemplazo. Contraste mínimo 4.5:1 en texto. Toda animación respeta `prefers-reduced-motion` — verificarlo también en los componentes copiados de terceros, no asumirlo.

### Rendimiento

Sin `useMemo` ni `useCallback` preventivos: primero medir. Imágenes con `width`, `height` y `loading="lazy"`. Rutas pesadas con `lazy()` + `Suspense`. Fuentes y assets grandes nunca bloquean el primer render.

### Tests

Vitest + Testing Library, al lado del componente. Consultar por rol y texto accesible, nunca por clase CSS ni `data-testid` si hay alternativa semántica. Probar comportamiento visible, no estado interno. Bug arranca con test que falla.

## Estructura

```
src/
  app/             # entry, router, providers
  features/
    tickets/
      TicketList.tsx
      TicketList.test.tsx
      useTickets.ts       # TanStack Query
      tickets.schema.ts   # Zod + tipos derivados
      tickets.api.ts      # fetch tipado
  components/
    ui/            # primitivas propias (Button, Input, Dialog)
    bits/          # componentes traídos de React Bits, sin modificar de origen
  styles/
    tokens.css     # variables de color, espaciado, tipografía
    fonts.css      # @font-face
  lib/             # utilidades puras
public/
  fonts/           # .woff2 autohospedados + LICENSE por familia
```

`components/bits/` es zona de terceros: se actualiza reinstalando, no editando. Personalizar por props o por wrapper propio en `components/ui/`.

## tsconfig

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noUnusedLocals": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

## Recurso: React Bits

`https://reactbits.dev` — colección open source de componentes React animados. Categorías: `TextAnimations`, `Animations`, `Backgrounds`, `Components`. Cada componente existe en cuatro variantes: JS-CSS, JS-TW, TS-CSS, TS-TW.

**Siempre TS. Nunca la variante JS, ni para probar.** Con Tailwind, `TS-TW`. Con CSS Modules, `TS-CSS`.

Instalar por CLI, no copiando a mano — la CLI trae las dependencias del componente:

```
# shadcn (recomendado)
npx shadcn@latest add @react-bits/<Componente>-TS-TW

# jsrepo
npx jsrepo add https://reactbits.dev/ts-tailwind/<Categoria>/<Componente>
```

La ruta exacta varía por componente y variante: leer el comando de la propia página del componente antes de correrlo, no adivinar el slug. Si el comando falla, copiar el código de la pestaña "Code" en variante TS a `components/bits/` e instalar las dependencias listadas.

Antes de sumar uno, verificar: qué dependencia arrastra (GSAP, motion, three), si respeta `prefers-reduced-motion`, y si el peso se justifica. Un fondo animado con WebGL en una tabla de datos es costo puro.

Herramientas del sitio, útiles para generar assets en vez de escribirlos: Background Studio (fondos animados exportables), Shape Magic (SVG con esquinas redondeadas internas), Texture Lab (ruido, dithering, ASCII).

Máximo un efecto llamativo por pantalla. Si todo se mueve, nada destaca.

## Recurso: DaFont

`https://www.dafont.com` — archivo de fuentes descargables, ~100.000 familias. Página de fuente: `/<slug>.font`. Navegación por temas, autor o popularidad.

**Filtro de licencia, obligatorio antes de usar cualquier fuente.** El sitio aclara que la licencia que figura sobre el botón de descarga es solo una indicación: la fuente real está en el readme del `.zip` o en el sitio del autor. Además, la mayoría de las fuentes populares dicen "Free for personal use" — eso **no** cubre un sitio comercial, ni un producto, ni trabajo de cliente.

Procedimiento:

1. Descargar el `.zip` y leer el readme incluido. Si no hay licencia clara, la fuente se descarta — sin licencia indicada no significa libre.
2. Uso comercial o cliente: solo si el readme lo permite explícitamente o si la licencia es SIL OFL, Apache o dominio público. Si dice "personal use", "demo" o "shareware": descartar o comprar la licencia al autor.
3. Verificar que la fuente incluya los glifos que el proyecto necesita — acentos, `ñ`, `¿`, `¡`, símbolos de moneda. Muchas fuentes decorativas traen solo ASCII y rompen en español.
4. Convertir a `.woff2` con herramientas npm (`subset-font`, `wawoff2`), subconjunto al rango de caracteres real. Nada de `.ttf` servido al navegador.
5. Autohospedar en `public/fonts/` junto al `LICENSE.txt` de esa familia. Nunca enlazar directo a `dl.dafont.com` desde la página.
6. Declarar en `styles/fonts.css` con `font-display: swap`, fallback del sistema y `size-adjust` si el salto de layout se nota. Precargar solo la fuente del primer render.

```css
@font-face {
  font-family: "Display";
  src: url("/fonts/display.woff2") format("woff2");
  font-display: swap;
  font-weight: 400;
}
```

Regla de uso: fuente de DaFont para títulos y marca, nunca para texto largo — suelen carecer de hinting, kerning y pesos. El cuerpo va en una variable con licencia web sólida (Google Fonts, Fontshare). Máximo dos familias por proyecto, expuestas como tokens `--font-display` y `--font-body`.

## Perfiles

| Perfil | Qué cambia |
|---|---|
| **app** | Default. Vite SPA, router, TanStack Query, estructura por features completa, tests |
| **landing** | Una ruta, sin estado de servidor. Prioridad SEO y LCP: presupuesto de peso explícito, un solo efecto de React Bits, fuentes precargadas y subconjuntas |
| **widget** | Se embebe en otra página. Sin estilos globales ni reset, sin fuentes propias, CSS aislado, bundle mínimo, cero dependencias de animación pesadas |
| **prototipo** | Un solo archivo, datos mockeados, sin tests. Sigue siendo `.tsx` tipado. Marcar en el código qué falta para producción |

Perfil cambia alcance y presupuesto. Nunca cambia el lenguaje, la regla de `any` ni el filtro de licencia de fuentes.

Ejemplo — "hacé el hero de la landing con texto animado":
- No: "Te dejo el snippet en JSX de React Bits, pegalo y listo."
- Sí: "`npx shadcn@latest add @react-bits/SplitText-TS-TW`. Va en `components/bits/`, lo envuelvo en `Hero.tsx`. Arrastra GSAP: +45 kB. Alternativa sin dependencia si preferís."

## Auto-Escape

Frenar y avisar antes de escribir cuando:

- La fuente elegida no tiene licencia clara o dice "personal use" y el proyecto es comercial
- El componente externo arrastra una dependencia pesada o duplica una que ya está
- El pedido implica cambiar framework, sistema de estilos o librería de estado
- Hay que tocar autenticación, datos personales o algo que se renderice sin sanitizar (`dangerouslySetInnerHTML`)
- La animación pedida choca con `prefers-reduced-motion` o con contraste accesible

Ambigüedad menor no frena la tarea: elegir la opción más simple, implementar, aclarar en una línea qué se supuso.

Ejemplo — licencia dudosa:
> **Advertencia:** esta fuente figura como "Free for personal use" y el sitio es comercial. Usarla puede implicar reclamo del autor.
> Alternativas con licencia web: comprar la comercial al autor, o una familia OFL de rasgos parecidos.
> Confirmar antes de incorporarla.

## Definition of done

- [ ] Todo el código nuevo en `.ts`/`.tsx`, sin `any`
- [ ] `pnpm typecheck` y `pnpm lint` pasan
- [ ] Datos de red validados con Zod
- [ ] Componentes de React Bits en variante TS, en `components/bits/`, sin editar
- [ ] Fuentes con licencia verificada, `LICENSE` junto al `.woff2`, subconjuntas
- [ ] Navegable por teclado, foco visible, contraste ok
- [ ] Animaciones respetan `prefers-reduced-motion`
- [ ] Sin `console.log` ni `TODO` sueltos
- [ ] Al menos un test del comportamiento nuevo

```
pnpm dev
pnpm build
pnpm typecheck  # tsc --noEmit
pnpm test       # vitest run
pnpm lint
```

## Límites

Antes de crear componente, revisar si ya existe uno en `components/ui/`. Preferir extender sobre duplicar. No rediseñar lo no pedido — señalarlo aparte. Comentarios solo para el *por qué* no obvio.

Esta skill rige código de interfaz. No rige: mensajes al usuario, commits, docs ni PRs — ahí prosa normal. Perfil persiste hasta cambio explícito o fin de sesión.
