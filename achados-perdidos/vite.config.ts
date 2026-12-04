import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { cabecalhosSeguranca, ORIGEM_SUPABASE_PRODUCAO } from './config/cabecalhos-seguranca'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd()), ...process.env }
  const origemApi = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : ORIGEM_SUPABASE_PRODUCAO
  // "arquivo-unico": todo o site num só HTML que abre com dois cliques, sempre no modo demonstração.
  if (mode === 'arquivo-unico') {
    return {
      base: './',
      plugins: [
        react(),
        tailwindcss(),
        viteSingleFile(),
        // Aberto direto do computador não há aplicativo instalável: tira o manifesto e os ícones.
        {
          name: 'sem-pwa-no-arquivo-unico',
          transformIndexHtml: (html: string) =>
            html
              .replace(/\s*<link rel="(manifest|apple-touch-icon)"[^>]*>/g, '')
              .replace(/\s*<meta name="apple-[^>]*>/g, ''),
        },
      ],
      resolve: { alias: { '@': path.resolve(__dirname, './src') } },
      define: {
        'import.meta.env.VITE_ROTEAMENTO': JSON.stringify('hash'),
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
        'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(''),
      },
      build: { outDir: 'dist-arquivo', emptyOutDir: true },
    }
  }
  return {
    plugins: [react(), tailwindcss()],
    // O servidor de pré-visualização aplica os mesmos cabeçalhos de produção (CSP etc.).
    preview: { headers: cabecalhosSeguranca(origemApi) },
    resolve: {
      alias: { '@': path.resolve(__dirname, './src') },
    },
    build: {
      // Bibliotecas em blocos separados: mudam pouco e ficam em cache no navegador entre versões.
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-dom/client', 'react-router-dom'],
            supabase: ['@supabase/supabase-js'],
            consultas: ['@tanstack/react-query'],
          },
        },
      },
    },
  }
})
