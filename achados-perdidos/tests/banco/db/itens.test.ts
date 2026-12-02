import { describe, expect, it } from 'vitest'
import { emTransacao } from './auxiliares'
import { chamada, criarItem, dadosItem, definirStatus, hojeMenos } from './fabricas'

describe('criar_item', () => {
  it('objeto perdido é publicado; encontrado vai para moderação e avisa os administradores', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })
      const perdido = await criarItem(s, autor)
      const encontrado = await criarItem(s, autor, { p_tipo: 'encontrado' })

      await s.como(autor)
      const itens = await s.consultar(
        `select id, status, publicado_em is not null as publicado from public.itens order by tipo`,
      )
      expect(itens).toEqual([
        { id: perdido, status: 'publicado', publicado: true },
        { id: encontrado, status: 'em_moderacao', publicado: false },
      ])
      await s.como(admin)
      const avisos = await s.consultar(`select titulo, link from public.notificacoes`)
      expect(avisos).toEqual([{ titulo: 'Novo objeto aguardando moderação', link: '/admin/moderacao' }])
    })
  })

  it('reenviar o mesmo formulário não duplica o registro', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const dados = dadosItem()
      await criarItem(s, autor, dados)
      await criarItem(s, autor, dados)
      await s.como(autor)
      expect(await s.consultar(`select id from public.itens`)).toHaveLength(1)
    })
  })

  it('não permite reutilizar o identificador de objeto de outra pessoa', async () => {
    await emTransacao(async (s) => {
      const a = await s.criarUsuario()
      const b = await s.criarUsuario()
      const dados = dadosItem()
      await criarItem(s, a, dados)
      await s.como(b)
      const { sql, params } = chamada('criar_item', { ...dados, p_titulo: 'Sobrescrito' })
      expect((await s.falha(sql, params)).hint).toBe('conflito')
    })
  })

  it.each([
    ['sem consentimento', { p_consentimento: false }, 'consentimento'],
    ['data futura', { p_data_ocorrencia: hojeMenos(-2) }, 'dados_invalidos'],
    ['data com mais de 12 meses', { p_data_ocorrencia: hojeMenos(400) }, 'dados_invalidos'],
    ['local inexistente', { p_local_id: 999 }, 'dados_invalidos'],
    ['campo extra de outra categoria', { p_dados_extras: { modelo: 'X' } }, 'dados_invalidos'],
    ['campo extra longo demais', { p_dados_extras: { capacidade: 'x'.repeat(21) } }, 'dados_invalidos'],
  ])('rejeita %s', async (_nome, dados, codigo) => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      await s.como(autor)
      const { sql, params } = chamada('criar_item', dadosItem(dados))
      expect((await s.falha(sql, params)).hint).toBe(codigo)
    })
  })

  it('rejeita título curto e cor inválida pelas restrições da tabela', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      await s.como(autor)
      for (const dados of [{ p_titulo: 'ab' }, { p_cor: 'neon' }]) {
        const { sql, params } = chamada('criar_item', dadosItem(dados))
        expect((await s.falha(sql, params)).code).toBe('23514')
      }
    })
  })

  it('guarda campos específicos válidos e descarta os vazios', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const id = await criarItem(s, autor, {
        p_dados_extras: { capacidade: ' 500 ml ' },
        p_titulo: '  Garrafa   verde ',
      })
      const [item] = await s.consultar(`select titulo, dados_extras from public.itens where id = $1`, [id])
      expect(item).toEqual({ titulo: 'Garrafa verde', dados_extras: { capacidade: '500 ml' } })
      const id2 = await criarItem(s, autor, { p_dados_extras: { capacidade: '   ' } })
      const [item2] = await s.consultar(`select dados_extras from public.itens where id = $1`, [id2])
      expect(item2.dados_extras).toEqual({})
    })
  })

  it('visitante e conta desativada não registram objetos', async () => {
    await emTransacao(async (s) => {
      const usuario = await s.criarUsuario()
      await s.comoVisitante()
      const { sql, params } = chamada('criar_item', dadosItem())
      expect((await s.falha(sql, params)).code).toBe('42501')

      await s.comoSistema()
      await s.consultar(`update public.perfis set situacao = 'desativado' where id = $1`, [usuario])
      await s.como(usuario)
      expect((await s.falha(sql, params)).hint).toBe('conta_inativa')
    })
  })

  it('respeita a configuração que impede alunos de registrar objetos encontrados', async () => {
    await emTransacao(async (s) => {
      const aluno = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })
      await s.consultar(`update public.configuracoes set permitir_registro_encontrado = false`)
      await s.como(aluno)
      const { sql, params } = chamada('criar_item', dadosItem({ p_tipo: 'encontrado' }))
      expect((await s.falha(sql, params)).hint).toBe('sem_permissao')
      // A administração registra e o objeto já sai publicado.
      const id = await criarItem(s, admin, { p_tipo: 'encontrado' })
      const [item] = await s.consultar(`select status from public.itens where id = $1`, [id])
      expect(item.status).toBe('publicado')
    })
  })

  it('aplica o limite diário de registros', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      await s.consultar(`update public.configuracoes set limite_itens_dia = 2`)
      await criarItem(s, autor)
      await criarItem(s, autor)
      const { sql, params } = chamada('criar_item', dadosItem())
      expect((await s.falha(sql, params)).hint).toBe('limite_excedido')
    })
  })
})

describe('buscar_itens', () => {
  it('retorna só objetos públicos, sem o autor', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const publicado = await criarItem(s, autor)
      await criarItem(s, autor, { p_tipo: 'encontrado' }) // em moderação
      const removido = await criarItem(s, autor)
      await definirStatus(s, removido, 'removido')

      await s.comoVisitante()
      const resultado = await s.consultar(`select * from public.buscar_itens()`)
      expect(resultado.map((r) => r.id)).toEqual([publicado])
      expect(Object.keys(resultado[0])).not.toContain('criado_por')
      expect(Object.keys(resultado[0])).not.toContain('marca')
      expect(resultado[0].total).toBe('1')
    })
  })

  it('busca ignora acentos e maiúsculas e tolera erros de digitação no título', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const garrafa = await criarItem(s, autor, {
        p_titulo: 'Garrafa Térmica',
        p_descricao: 'Tampa preta, adesivos de banda.',
      })
      await criarItem(s, autor, {
        p_titulo: 'Estojo escolar',
        p_descricao: 'Estojo com canetas coloridas.',
        p_categoria_id: 3,
      })
      await s.comoVisitante()
      for (const texto of ['termica', 'GARRAFAS', 'adesivo banda', 'garrafa termca']) {
        const r = await s.consultar(`select id from public.buscar_itens(p_texto => $1)`, [texto])
        expect(
          r.map((x) => x.id),
          texto,
        ).toEqual([garrafa])
      }
      expect(await s.consultar(`select id from public.buscar_itens(p_texto => 'bicicleta')`)).toEqual([])
    })
  })

  it('combina filtros e pagina com total', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })
      const azulCantina = await criarItem(s, autor, { p_cor: 'azul', p_local_id: 3, p_data_ocorrencia: hojeMenos(1) })
      await criarItem(s, autor, { p_cor: 'verde', p_local_id: 3 })
      await criarItem(s, autor, { p_cor: 'azul', p_local_id: 2 })
      const antigo = await criarItem(s, autor, { p_cor: 'azul', p_local_id: 3, p_data_ocorrencia: hojeMenos(30) })
      const encontrado = await criarItem(s, admin, { p_tipo: 'encontrado', p_cor: 'azul', p_local_id: 3 })

      await s.comoVisitante()
      const filtrar = (args: Record<string, unknown>) => {
        const { sql, params } = chamada('buscar_itens', args)
        return s.consultar(sql, params)
      }
      expect((await filtrar({ p_cor: 'azul', p_local_id: 3, p_tipo: 'perdido' })).map((r) => r.id).sort()).toEqual(
        [azulCantina, antigo].sort(),
      )
      expect(
        (await filtrar({ p_cor: 'azul', p_local_id: 3, p_data_inicio: hojeMenos(7) })).map((r) => r.id).sort(),
      ).toEqual([azulCantina, encontrado].sort())
      expect((await filtrar({ p_tipo: 'encontrado' })).map((r) => r.id)).toEqual([encontrado])

      const pagina1 = await filtrar({ p_por_pagina: 2, p_pagina: 1 })
      const pagina3 = await filtrar({ p_por_pagina: 2, p_pagina: 3 })
      expect(pagina1).toHaveLength(2)
      expect(pagina3).toHaveLength(1)
      expect(pagina1[0].total).toBe('5')
      expect(new Set([...pagina1, ...pagina3].map((r) => r.id)).size).toBe(3)
    })
  })
})

describe('obter_item', () => {
  it('objeto encontrado não expõe marca nem campos específicos ao público', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const visitante = await s.criarUsuario()
      const id = await criarItem(s, admin, {
        p_tipo: 'encontrado',
        p_marca: 'Stanley',
        p_dados_extras: { capacidade: '1 litro' },
        p_caracteristicas: 'Adesivo de gato na base',
      })
      for (const entrar of [() => s.comoVisitante(), () => s.como(visitante)]) {
        await entrar()
        const [item] = await s.consultar(`select * from public.obter_item($1)`, [id])
        expect(item.marca).toBeNull()
        expect(item.dados_extras).toEqual({})
        expect(item.eh_autor).toBe(false)
        expect(JSON.stringify(item)).not.toContain('gato')
        expect(Object.keys(item)).not.toContain('criado_por')
      }
      await s.como(admin)
      const [completo] = await s.consultar(`select marca, dados_extras from public.obter_item($1)`, [id])
      expect(completo).toEqual({ marca: 'Stanley', dados_extras: { capacidade: '1 litro' } })
    })
  })

  it('objeto perdido mostra marca para ajudar quem encontrar', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const id = await criarItem(s, autor, { p_marca: 'Stanley' })
      await s.comoVisitante()
      const [item] = await s.consultar(`select marca from public.obter_item($1)`, [id])
      expect(item.marca).toBe('Stanley')
    })
  })

  it('objeto em moderação só é visível ao autor e à administração', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const outro = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })
      const id = await criarItem(s, autor, { p_tipo: 'encontrado' })
      await s.comoVisitante()
      expect(await s.consultar(`select id from public.obter_item($1)`, [id])).toEqual([])
      await s.como(outro)
      expect(await s.consultar(`select id from public.obter_item($1)`, [id])).toEqual([])
      await s.como(autor)
      expect(await s.consultar(`select eh_autor from public.obter_item($1)`, [id])).toEqual([{ eh_autor: true }])
      await s.como(admin)
      expect(await s.consultar(`select id from public.obter_item($1)`, [id])).toHaveLength(1)
    })
  })
})

describe('atualizar_item e encerramento pelo autor', () => {
  const edicao = (id: string, extra: Record<string, unknown> = {}) =>
    chamada('atualizar_item', {
      p_id: id,
      p_titulo: 'Garrafa térmica azul-marinho',
      p_descricao: 'Descrição corrigida pelo autor.',
      p_categoria_id: 2,
      p_local_id: 3,
      p_data_ocorrencia: hojeMenos(2),
      p_cor: 'azul',
      ...extra,
    })

  it('autor edita; objeto encontrado publicado volta para moderação', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const perdido = await criarItem(s, autor)
      const encontrado = await criarItem(s, autor, { p_tipo: 'encontrado' })
      await definirStatus(s, encontrado, 'publicado')

      await s.como(autor)
      let c = edicao(perdido)
      expect(await s.consultar(c.sql, c.params)).toEqual([{ atualizar_item: 'publicado' }])
      c = edicao(encontrado)
      expect(await s.consultar(c.sql, c.params)).toEqual([{ atualizar_item: 'em_moderacao' }])
      const [hist] = await s.consultar(
        `select motivo from public.historico_status where entidade_id = $1 order by id desc limit 1`,
        [encontrado],
      )
      expect(hist.motivo).toBe('Editado pelo autor; aguardando nova moderação')
    })
  })

  it('outro usuário não edita, não exclui e não marca como recuperado', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const outro = await s.criarUsuario()
      const id = await criarItem(s, autor)
      await s.como(outro)
      const c = edicao(id)
      expect((await s.falha(c.sql, c.params)).hint).toBe('nao_encontrado')
      expect((await s.falha(`select public.remover_meu_item($1)`, [id])).hint).toBe('nao_encontrado')
      expect((await s.falha(`select public.marcar_item_recuperado($1)`, [id])).hint).toBe('nao_encontrado')
    })
  })

  it('admin edita objeto de outra pessoa, com auditoria e aviso ao autor', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })
      const id = await criarItem(s, autor)
      await s.como(admin)
      const c = edicao(id)
      await s.consultar(c.sql, c.params)
      expect(await s.consultar(`select acao from public.auditoria where entidade_id = $1`, [id])).toEqual([
        { acao: 'editar_item' },
      ])
      await s.como(autor)
      expect(await s.consultar(`select titulo from public.notificacoes`)).toEqual([
        { titulo: 'Seu registro foi ajustado' },
      ])
    })
  })

  it('autor marca perdido como recuperado e exclui registro; encerrados não são editáveis', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const a = await criarItem(s, autor)
      const b = await criarItem(s, autor)
      const encontrado = await criarItem(s, autor, { p_tipo: 'encontrado' })
      await s.como(autor)
      await s.consultar(`select public.marcar_item_recuperado($1)`, [a])
      await s.consultar(`select public.remover_meu_item($1)`, [b])
      expect((await s.falha(`select public.marcar_item_recuperado($1)`, [encontrado])).hint).toBe('estado_invalido')
      const c = edicao(a)
      expect((await s.falha(c.sql, c.params)).hint).toBe('estado_invalido')
      const status = await s.consultar(`select id, status from public.itens where id = any($1)`, [[a, b]])
      expect(Object.fromEntries(status.map((r) => [r.id, r.status]))).toEqual({ [a]: 'resolvido', [b]: 'removido' })
    })
  })
})

describe('imagens', () => {
  it('registra até 3 imagens enviadas pelo autor, conferindo o arquivo no Storage', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const outro = await s.criarUsuario()
      const id = await criarItem(s, autor)
      const registrar = `select public.registrar_imagem($1, $2, 'image/webp', 1000, 800, 600) as id`
      await s.como(autor)
      expect((await s.falha(registrar, [id, `itens/${id}/nao-enviada.webp`])).hint).toBe('dados_invalidos')

      for (const n of ['a', 'b', 'c']) {
        await s.consultar(`insert into storage.objects (bucket_id, name) values ('item-imagens', $1)`, [
          `itens/${id}/${n}.webp`,
        ])
        await s.consultar(registrar, [id, `itens/${id}/${n}.webp`])
      }
      const ordens = await s.consultar(`select ordem from public.item_imagens order by ordem`)
      expect(ordens.map((o) => o.ordem)).toEqual([0, 1, 2])

      await s.como(outro)
      expect((await s.falha(registrar, [id, `itens/${id}/a.webp`])).hint).toBe('sem_permissao')
      const [{ id: imagem }] = await s.consultar<{ id: string }>(`select id from public.item_imagens where ordem = 1`)
      expect((await s.falha(`select public.remover_imagem($1)`, [imagem])).hint).toBe('sem_permissao')

      await s.como(autor)
      expect(await s.consultar(`select public.remover_imagem($1) as caminho`, [imagem])).toEqual([
        { caminho: `itens/${id}/b.webp` },
      ])
      await s.consultar(registrar, [id, `itens/${id}/b.webp`])
      expect((await s.consultar(`select * from public.obter_item($1)`, [id]))[0].imagens).toEqual([
        `itens/${id}/a.webp`,
        `itens/${id}/b.webp`,
        `itens/${id}/c.webp`,
      ])
    })
  })

  it('visitante vê imagens de objetos publicados, mas não de objetos em moderação', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const publico = await criarItem(s, autor)
      const moderacao = await criarItem(s, autor, { p_tipo: 'encontrado' })
      await s.como(autor)
      for (const id of [publico, moderacao]) {
        await s.consultar(`insert into storage.objects (bucket_id, name) values ('item-imagens', $1)`, [
          `itens/${id}/a.webp`,
        ])
        await s.consultar(`select public.registrar_imagem($1, $2, 'image/webp', 1000)`, [id, `itens/${id}/a.webp`])
      }
      await s.comoVisitante()
      expect(await s.consultar(`select item_id from public.item_imagens`)).toEqual([{ item_id: publico }])
      const [{ imagem_capa }] = await s.consultar(`select imagem_capa from public.buscar_itens()`)
      expect(imagem_capa).toBe(`itens/${publico}/a.webp`)
    })
  })

  it('rejeita caminho de outro objeto e metadados divergentes do Storage', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const a = await criarItem(s, autor)
      const b = await criarItem(s, autor)
      await s.como(autor)
      await s.consultar(`insert into storage.objects (bucket_id, name, metadata) values ('item-imagens', $1, $2)`, [
        `itens/${b}/x.webp`,
        JSON.stringify({ size: 9_000_000, mimetype: 'image/webp' }),
      ])
      expect(
        (await s.falha(`select public.registrar_imagem($1, $2, 'image/webp', 1000)`, [a, `itens/${b}/x.webp`])).hint,
      ).toBe('dados_invalidos')
      expect(
        (await s.falha(`select public.registrar_imagem($1, $2, 'image/webp', 1000)`, [b, `itens/${b}/x.webp`])).hint,
      ).toBe('dados_invalidos')
    })
  })
})

describe('estatisticas_publicas', () => {
  it('conta apenas registros reais visíveis e agrupa por categoria', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })
      await criarItem(s, autor)
      await criarItem(s, autor, { p_tipo: 'encontrado' }) // moderação: não conta
      const devolvido = await criarItem(s, admin, { p_tipo: 'encontrado', p_categoria_id: 6 })
      await definirStatus(s, devolvido, 'devolvido')
      await s.comoVisitante()
      const [{ estatisticas_publicas: e }] = await s.consultar<{ estatisticas_publicas: Record<string, unknown> }>(
        `select public.estatisticas_publicas()`,
      )
      expect(e).toMatchObject({ encontrados_disponiveis: 0, perdidos_ativos: 1, devolvidos: 1, total_registros: 2 })
      const garrafas = (e.por_categoria as { slug: string; total: number }[]).find((c) => c.slug === 'garrafas')
      expect(garrafas?.total).toBe(1)
    })
  })
})
