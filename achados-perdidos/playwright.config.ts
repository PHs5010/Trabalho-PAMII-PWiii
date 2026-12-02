import { defineConfig, devices } from '@playwright/test'

/**
 * Dois conjuntos de testes de ponta a ponta, ambos no build de produção:
 *  - computador/celular: interface com a API do Supabase SIMULADA (tests/e2e/api-simulada.ts);
 *  - demonstracao: o site SEM Supabase, no modo demonstração (dados no navegador),
 *    sem nenhuma simulação de rede — é o que se apresenta na banca.
 * A segurança do banco real é validada nos testes do banco (npm run test:db).
 */
const PORTA_API = 4180
const PORTA_DEMO = 4182

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: { locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', trace: 'off' },
  projects: [
    {
      name: 'computador',
      testIgnore: /demonstracao|arquivo-unico/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORTA_API}` },
    },
    {
      name: 'celular',
      testIgnore: /demonstracao|arquivo-unico/,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${PORTA_API}` },
    },
    {
      name: 'demonstracao',
      testMatch: /demonstracao/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORTA_DEMO}` },
    },
    // Arquivo único aberto direto do disco (file://), sem servidor.
    { name: 'arquivo-unico', testMatch: /arquivo-unico/, use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: `vite build --outDir dist-e2e --emptyOutDir && vite preview --outDir dist-e2e --port ${PORTA_API} --strictPort`,
      port: PORTA_API,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_SUPABASE_URL: 'http://localhost:54321',
        VITE_SUPABASE_ANON_KEY: 'chave-publica-ficticia-para-testes-e2e',
      },
    },
    {
      // Sem variáveis do Supabase: o site entra no modo demonstração.
      command: `vite build --outDir dist-demo --emptyOutDir && vite preview --outDir dist-demo --port ${PORTA_DEMO} --strictPort`,
      port: PORTA_DEMO,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
    },
  ],
})
