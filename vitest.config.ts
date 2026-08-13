import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
    // Los tests no dependen del .env real: config/env.ts valida al importarse.
    env: {
      NODE_ENV: 'test',
      OWNER_PHONE: '5490000000000',
      SETTINGS_PANEL_TOKEN: 'token-de-pruebas-con-largo-suficiente',
      DATA_DIR: './data/test',
      BOT_TIMEZONE: 'America/Argentina/Buenos_Aires',
      LOG_LEVEL: 'fatal',
    },
  },
});
