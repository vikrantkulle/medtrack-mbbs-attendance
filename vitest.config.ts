import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const pwaRegisterMock = decodeURIComponent(
  new URL('./tests/mocks/pwa-register.ts', import.meta.url).pathname.replace(
    /^\/([A-Za-z]:)/,
    '$1'
  )
);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'virtual:pwa-register/react': pwaRegisterMock,
    },
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
