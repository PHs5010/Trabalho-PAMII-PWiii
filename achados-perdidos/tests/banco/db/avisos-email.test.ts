import { describe, expect, it } from 'vitest'
import { emTransacao } from './auxiliares'

describe('avisos por e-mail', () => {
  it('só a chave de serviço lê os dados do e-mail, e respeita quem desligou os avisos', async () => {
    await emTransacao(async (s) => {
      const ana = await s.criarUsuario({ nome: 'Ana Beatriz Rocha', email: 'ana.rocha@aluno.cps.sp.gov.br' })
      await s.comoSistema()
      const inserir = async (tipo: string) => {
        const [{ id }] = await s.consultar<{ id: string }>(
          `insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link)
           values ($1, $2, 'Nova mensagem', 'Bruno enviou uma mensagem.', '/conversas/1') returning id`,
          [ana, tipo],
        )
        return id
      }
      const msg = await inserir('nova_mensagem')
      const semEmail = await inserir('item_atualizado')

      await s.como(ana)
      expect((await s.falha('select public.dados_aviso_email($1)', [msg])).code).toBe('42501')

      const ler = async (id: string) => {
        await s.consultar('set local role service_role')
        const [{ dados_aviso_email }] = await s.consultar<{ dados_aviso_email: Record<string, unknown> | null }>(
          'select public.dados_aviso_email($1)',
          [id],
        )
        return dados_aviso_email
      }
      expect(await ler(msg)).toMatchObject({
        email: 'ana.rocha@aluno.cps.sp.gov.br',
        nome: 'Ana',
        tipo: 'nova_mensagem',
        link: '/conversas/1',
      })
      expect(await ler(semEmail)).toBeNull()

      // A própria pessoa desliga os avisos no perfil.
      await s.como(ana)
      await s.consultar('update public.perfis set avisos_email = false where id = $1', [ana])
      expect(await ler(msg)).toBeNull()
    })
  })
})
