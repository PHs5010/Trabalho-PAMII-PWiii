import { describe, expect, it } from 'vitest'
import { emTransacao, type Sessao } from './auxiliares'
import { criarItem, definirStatus, hojeMenos } from './fabricas'

type Sugestao = { id: string; pontos: number; motivos: string[] }

async function sugestoes(s: Sessao, usuario: string, item: string) {
  await s.como(usuario)
  return s.consultar<Sugestao>(`select id, pontos, motivos from public.sugerir_correspondencias($1)`, [item])
}

/** Perdido e encontrado praticamente idênticos (marca igual), encontrado 1 dia depois. */
async function parIdentico(s: Sessao) {
  const admin = await s.criarUsuario({ admin: true })
  const dono = await s.criarUsuario()
  const perdido = await criarItem(s, dono, {
    p_titulo: 'Garrafa térmica azul',
    p_marca: 'Stanley',
    p_data_ocorrencia: hojeMenos(3),
  })
  const encontrado = await criarItem(s, admin, {
    p_tipo: 'encontrado',
    p_titulo: 'Garrafa térmica azul',
    p_marca: 'STANLEY',
    p_data_ocorrencia: hojeMenos(2),
  })
  return { admin, dono, perdido, encontrado }
}

describe('pontuação de correspondência', () => {
  it('soma os critérios documentados; marca só conta para a administração', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, perdido, encontrado } = await parIdentico(s)
      const [doDono] = await sugestoes(s, dono, perdido)
      expect(doDono.id).toBe(encontrado)
      expect(doDono.pontos).toBe(85) // 30 categoria + 15 cor + 10 local + 10 data + 20 texto
      expect(doDono.motivos).toEqual([
        'Mesma categoria (+30)',
        'Mesma cor (+15)',
        'Mesmo local (+10)',
        'Datas próximas, até 3 dias (+10)',
        'Descrição parecida (+20)',
      ])
      const [doAdmin] = await sugestoes(s, admin, perdido)
      expect(doAdmin.pontos).toBe(100)
      expect(doAdmin.motivos).toContain('Mesma marca (+15)')
    })
  })

  it('não sugere outra categoria, objeto encontrado antes da perda perde os pontos de data', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const dono = await s.criarUsuario()
      const perdido = await criarItem(s, dono, { p_data_ocorrencia: hojeMenos(2) })
      await criarItem(s, admin, { p_tipo: 'encontrado', p_categoria_id: 5 }) // eletrônicos
      const antes = await criarItem(s, admin, { p_tipo: 'encontrado', p_data_ocorrencia: hojeMenos(10) })
      const lista = await sugestoes(s, dono, perdido)
      expect(lista.map((x) => x.id)).toEqual([antes])
      expect(lista[0].motivos.some((m) => m.startsWith('Datas') || m.startsWith('Encontrado'))).toBe(false)
    })
  })

  it('pontuação baixa (abaixo de 40) não é sugerida', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const dono = await s.criarUsuario()
      const perdido = await criarItem(s, dono, {
        p_titulo: 'Garrafa de plástico',
        p_descricao: 'Garrafa pequena de plástico rosa.',
        p_cor: 'rosa',
        p_local_id: 1,
        p_data_ocorrencia: hojeMenos(2),
      })
      await criarItem(s, admin, {
        p_tipo: 'encontrado',
        p_titulo: 'Copo térmico',
        p_descricao: 'Copo grande com alça metálica.',
        p_cor: 'preto',
        p_local_id: 4,
        p_data_ocorrencia: hojeMenos(60),
      })
      expect(await sugestoes(s, dono, perdido)).toEqual([])
    })
  })

  it('só o dono do perdido (ou a administração) vê as sugestões; encontrados fora da busca não entram', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, perdido, encontrado } = await parIdentico(s)
      const outro = await s.criarUsuario()
      expect(await sugestoes(s, outro, perdido)).toEqual([])
      // Quem registrou o encontrado (sem ser admin) não recebe a lista de perdidos.
      const achador = await s.criarUsuario()
      const meuEncontrado = await criarItem(s, achador, { p_tipo: 'encontrado' })
      await definirStatus(s, meuEncontrado, 'publicado')
      expect(await sugestoes(s, achador, meuEncontrado)).toEqual([])
      // Admin vê os perdidos parecidos com um encontrado.
      expect((await sugestoes(s, admin, encontrado)).map((x) => x.id)).toEqual([perdido])

      await definirStatus(s, encontrado, 'em_devolucao', 'devolvido')
      expect((await sugestoes(s, dono, perdido)).map((x) => x.id)).not.toContain(encontrado)
    })
  })
})

describe('aviso de correspondência', () => {
  it('ao publicar um encontrado muito parecido, avisa o dono do perdido; restaurar o anúncio conta como nova publicação', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const dono = await s.criarUsuario()
      const aluno = await s.criarUsuario()
      await criarItem(s, dono, { p_titulo: 'Garrafa térmica azul', p_data_ocorrencia: hojeMenos(3) })
      const encontrado = await criarItem(s, aluno, {
        p_tipo: 'encontrado',
        p_titulo: 'Garrafa térmica azul',
        p_data_ocorrencia: hojeMenos(2),
      })
      await s.como(dono)
      expect(await s.consultar(`select id from public.notificacoes where tipo = 'correspondencia'`)).toEqual([])

      await s.como(admin)
      await s.consultar(`select public.moderar_item($1, true)`, [encontrado])
      await s.como(dono)
      const avisos = await s.consultar(`select link from public.notificacoes where tipo = 'correspondencia'`)
      expect(avisos).toEqual([{ link: `/objetos/${encontrado}` }])

      await s.como(admin)
      await s.consultar(`select public.arquivar_item_admin($1, true)`, [encontrado])
      await s.consultar(`select public.arquivar_item_admin($1, false)`, [encontrado])
      await s.como(dono)
      // Restaurar de "arquivado" para "publicado" avisa de novo: comportamento aceito (é uma nova publicação).
      expect(await s.consultar(`select id from public.notificacoes where tipo = 'correspondencia'`)).toHaveLength(2)
    })
  })
})
