import { describe, expect, it } from 'vitest'
import { linkCompleto, montarEmail } from '../../supabase/functions/enviar-avisos/email'

const DADOS = {
  email: 'ana@aluno.exemplo',
  nome: 'Ana',
  tipo: 'nova_mensagem',
  titulo: 'Nova mensagem',
  mensagem: 'Bruno enviou uma mensagem sobre "Boné <xadrez>".',
  link: '/conversas/123',
  escola: 'Etec Prof. Camargo Aranha',
}

describe('e-mail de aviso (Edge Function enviar-avisos)', () => {
  it('monta assunto, botão com link do site e versão em texto', () => {
    const e = montarEmail(DADOS, 'https://achados.exemplo/')
    expect(e.para).toBe('ana@aluno.exemplo')
    expect(e.assunto).toBe('Nova mensagem - Achados e Perdidos')
    expect(e.html).toContain('href="https://achados.exemplo/conversas/123"')
    expect(e.html).toContain('Abrir a conversa')
    expect(e.texto).toContain('https://achados.exemplo/conversas/123')
  })

  it('escapa o texto vindo do banco (sem HTML injetado)', () => {
    const e = montarEmail(DADOS, 'https://achados.exemplo')
    expect(e.html).toContain('Boné &lt;xadrez&gt;')
    expect(e.html).not.toContain('<xadrez>')
  })

  it('só aceita caminhos internos como link', () => {
    expect(linkCompleto('https://a.exemplo', 'https://golpe.exemplo')).toBe('https://a.exemplo/notificacoes')
    expect(linkCompleto('https://a.exemplo', null)).toBe('https://a.exemplo/notificacoes')
    expect(linkCompleto('https://a.exemplo', '/objetos/1')).toBe('https://a.exemplo/objetos/1')
  })
})
