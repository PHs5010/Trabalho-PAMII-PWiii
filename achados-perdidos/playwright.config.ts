import { defineConfig, devices } from '@playwright/test'

/**
 * Dois conjuntos de testes de ponta a ponta, ambos no build de produção:
 *  - computador/celular: interface com a API do Supabase SIMULADA (tests/e2e/api-simulada.ts);
 *  - demonstracao: o site SEM Supabase, no modo demonstração (dados no navegador),
 *    sem nenhuma simulação de rede — é o que se mostra na apresentação.
 * A segurança do banco real é validada nos testes do banco (npm run test:db).
 */
const PORTA_API = 4180
const PORTA_DEMO = 4182
const PORTA_REAL = 4173

/**
 * `npm run test:supabase`: roda SÓ os testes contra um Supabase local de verdade
 * (`npx supabase start`, precisa do Docker). Usa a URL e a chave pública padrão do ambiente local.
 */
const supabaseReal = process.env.E2E_SUPABASE_REAL === '1'
export const SUPABASE_LOCAL = {
  VITE_SUPABASE_URL: process.env.E2E_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  VITE_SUPABASE_ANON_KEY:
    process.env.E2E_SUPABASE_ANON_KEY ??
    // Chave pública padrão de todo `supabase start` (não é segredo e não vale fora do computador local).
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
}

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: { locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', trace: 'off' },
  projects: supabaseReal
    ? [
        {
          name: 'supabase-real',
          testMatch: /supabase-real/,
          use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORTA_REAL}` },
        },
      ]
    : [
        {
          name: 'computador',
          testIgnore: /demonstracao|arquivo-unico|supabase-real/,
          use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORTA_API}` },
        },
        {
          name: 'celular',
          testIgnore: /demonstracao|arquivo-unico|supabase-real/,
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
  webServer: supabaseReal
    ? [
        {
          command: `vite build --outDir dist-real --emptyOutDir && vite preview --outDir dist-real --port ${PORTA_REAL} --strictPort`,
          port: PORTA_REAL,
          reuseExistingServer: false,
          timeout: 120_000,
          env: SUPABASE_LOCAL,
        },
      ]
    : [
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
