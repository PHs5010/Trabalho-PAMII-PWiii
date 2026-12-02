import path from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const alias = { '@': path.resolve(__dirname, './src') }

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: 'unit',
          environment: 'jsdom',
          globals: true,
          include: ['src/**/*.test.{ts,tsx}'],
          setupFiles: ['src/test/setup.ts'],
        },
      },
      {
        test: {
          name: 'projeto',
          environment: 'node',
          include: ['tests/projeto/**/*.test.ts'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'db',
          environment: 'node',
          include: ['tests/banco/**/*.test.ts'],
          globalSetup: ['tests/banco/global-setup.ts'],
          fileParallelism: false,
          testTimeout: 20000,
        },
      },
    ],
  },
})
