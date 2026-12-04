#!/usr/bin/env bash
# Gera supabase/instalar-tudo.sql juntando as migrações em ordem (para colar no SQL Editor).
set -euo pipefail
cd "$(dirname "$0")/.."
{
  cat <<'CAB'
-- =============================================================================
-- Achados e Perdidos Digital — INSTALAÇÃO COMPLETA DO BANCO (gerado automaticamente)
--
-- Como usar: Supabase → SQL Editor → New query → cole TODO este arquivo → Run.
-- Execute UMA vez, em um projeto novo. Equivale a aplicar, em ordem, todos os
-- arquivos de supabase/migrations/. Não contém dados de demonstração.
-- =============================================================================

CAB
  for f in $(ls supabase/migrations/*.sql | sort); do echo; echo "-- >>>>> $(basename "$f")"; cat "$f"; done
} > supabase/instalar-tudo.sql
