import { defineConfig } from 'drizzle-kit';

// drizzle-kit compila este archivo aparte y no resuelve los imports ESM del
// proyecto, asi que la ruta va literal. Es solo para generar SQL: el bot lee
// la ruta real de config/env.ts.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: './data/assistant.sqlite',
  },
});
