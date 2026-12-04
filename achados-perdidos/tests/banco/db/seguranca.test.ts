import { describe, expect, it } from 'vitest'
import { emTransacao } from './auxiliares'

describe('revisão de segurança automatizada', () => {
  it('toda função SECURITY DEFINER tem search_path fixo (evita sequestro de objetos)', async () => {
    await emTransacao(async (s) => {
      const semCaminho = await s.consultar(
        `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.prosecdef
           and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
      )
      expect(semCaminho).toEqual([])
    })
  })

  it('visitante não tem privilégio de escrita em nenhuma tabela', async () => {
    await emTransacao(async (s) => {
      const escrita = await s.consultar(
        `select c.relname, p.privilege_type from pg_class c join pg_namespace n on n.oid = c.relnamespace
         cross join lateral (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(privilege_type)
         where n.nspname = 'public' and c.relkind = 'r'
           and (has_table_privilege('anon', c.oid, p.privilege_type)
                or has_any_column_privilege('anon', c.oid, case when p.privilege_type in ('INSERT', 'UPDATE') then p.privilege_type else 'SELECT' end)
                   and p.privilege_type in ('INSERT', 'UPDATE'))`,
      )
      expect(escrita).toEqual([])
    })
  })

  it('usuário logado só escreve diretamente nas colunas previstas', async () => {
    await emTransacao(async (s) => {
      const colunas = await s.consultar<{ tabela: string; coluna: string; privilegio: string }>(
        `select c.relname as tabela, a.attname as coluna, p.privilegio
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
         cross join (values ('INSERT'), ('UPDATE')) p(privilegio)
         where n.nspname = 'public' and c.relkind = 'r' and has_column_privilege('authenticated', c.oid, a.attname, p.privilegio)
         order by 1, 3, 2`,
      )
      const mapa = colunas.reduce<Record<string, string[]>>((m, c) => {
        const chave = `${c.tabela}.${c.privilegio}`
        ;(m[chave] ??= []).push(c.coluna)
        return m
      }, {})
      expect(mapa).toEqual({
        // Escritas de admin sujeitas a RLS (eh_admin) e auditadas por trigger:
        'categorias.INSERT': ['ativa', 'campos_extras', 'icone', 'nome', 'ordem', 'slug'],
        'categorias.UPDATE': ['ativa', 'campos_extras', 'icone', 'nome', 'ordem', 'slug'],
        'locais.INSERT': ['ativo', 'descricao', 'nome'],
        'locais.UPDATE': ['ativo', 'descricao', 'nome'],
        // Própria linha (RLS):
        'notificacoes.UPDATE': ['lida_em'],
        'perfis.UPDATE': ['avisos_email', 'nome', 'turma', 'vinculo'],
      })
      const exclusao = await s.consultar(
        `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'DELETE')`,
      )
      expect(exclusao).toEqual([])
    })
  })
})
