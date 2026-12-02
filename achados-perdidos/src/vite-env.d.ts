/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** "hash" no build de arquivo único. */
  readonly VITE_ROTEAMENTO?: string
}
