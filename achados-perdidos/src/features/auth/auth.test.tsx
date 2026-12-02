import '@/test/mock-supabase'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderizarRota } from '@/test/renderizar'
import { perfilFalso, reiniciarSupabaseFalso, supabaseFalso } from '@/test/supabase-falso'

beforeEach(() => reiniciarSupabaseFalso())

describe('login', () => {
  it('valida campos em português antes de chamar o servidor', async () => {
    renderizarRota('/entrar')
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Informe seu e-mail.')).toBeInTheDocument()
    expect(screen.getByText('Informe sua senha.')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(supabaseFalso.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('mostra mensagem clara para credenciais inválidas', async () => {
    supabaseFalso.auth.signInWithPassword.mockResolvedValueOnce({
      data: {},
      error: { message: 'Invalid login credentials', status: 400 },
    })
    renderizarRota('/entrar')
    await userEvent.type(await screen.findByLabelText('E-mail'), 'ana@aluno.cps.sp.gov.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'errada123')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
  })

  it('normaliza o e-mail e redireciona apenas para destino interno', async () => {
    const { router } = renderizarRota('/entrar?redirecionar=https://malicioso.com')
    await userEvent.type(await screen.findByLabelText('E-mail'), '  ANA@aluno.cps.sp.gov.br ')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha123')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(supabaseFalso.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'ana@aluno.cps.sp.gov.br',
      password: 'senha123',
    })
  })
})

describe('cadastro', () => {
  async function preencher(email = 'ana@aluno.cps.sp.gov.br') {
    await userEvent.type(await screen.findByLabelText(/^Nome/), 'Ana Souza')
    await userEvent.type(screen.getByLabelText(/^E-mail institucional/), email)
    await userEvent.type(screen.getByLabelText(/^Senha/), 'senhaForte1')
    await userEvent.type(screen.getByLabelText(/^Confirme a senha/), 'senhaForte1')
    await userEvent.click(screen.getByRole('checkbox'))
  }

  it('informa o domínio aceito e envia somente nome e vínculo como metadados', async () => {
    renderizarRota('/cadastro')
    expect(await screen.findByText(/@aluno\.cps\.sp\.gov\.br/)).toBeInTheDocument()
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeInTheDocument()
    const [args] = supabaseFalso.auth.signUp.mock.calls[0] as unknown as [{ email: string; options: { data: object } }]
    expect(args.email).toBe('ana@aluno.cps.sp.gov.br')
    expect(args.options.data).toEqual({ nome: 'Ana Souza', vinculo: 'aluno' })
  })

  it('exige aceite dos termos de uso e da política de privacidade', async () => {
    renderizarRota('/cadastro')
    await preencher()
    await userEvent.click(screen.getByRole('checkbox')) // desmarca
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(
      await screen.findByText('É preciso concordar com os termos de uso e a política de privacidade.'),
    ).toBeInTheDocument()
    expect(supabaseFalso.auth.signUp).not.toHaveBeenCalled()
  })

  it('explica a recusa do servidor para e-mail fora do domínio', async () => {
    supabaseFalso.auth.signUp.mockResolvedValueOnce({
      data: {},
      error: { message: 'Database error saving new user', status: 500 },
    })
    renderizarRota('/cadastro')
    await preencher('ana@gmail.com')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('e-mail institucional')
  })
})

describe('recuperação de senha', () => {
  it('envia o link com redirecionamento para a página de nova senha e não revela se a conta existe', async () => {
    renderizarRota('/recuperar-senha')
    await userEvent.type(await screen.findByLabelText('E-mail'), 'ana@aluno.cps.sp.gov.br')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Se houver uma conta com este e-mail')
    expect(supabaseFalso.auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@aluno.cps.sp.gov.br', {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
  })

  it('sem sessão de recuperação, informa link inválido', async () => {
    renderizarRota('/redefinir-senha')
    expect(await screen.findByRole('heading', { name: 'Link inválido ou expirado' })).toBeInTheDocument()
  })

  it('com sessão de recuperação, salva a nova senha', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso() })
    const { router } = renderizarRota('/redefinir-senha')
    await userEvent.type(await screen.findByLabelText(/^Nova senha/), 'novaSenha9')
    await userEvent.type(screen.getByLabelText(/^Confirme a nova senha/), 'novaSenha9')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(supabaseFalso.auth.updateUser).toHaveBeenCalledWith({ password: 'novaSenha9' })
  })
})

describe('situação da conta', () => {
  it('conta pendente vê aviso de aprovação em rotas privadas', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso({ situacao: 'pendente' }) })
    renderizarRota('/meus-objetos')
    expect(await screen.findByRole('heading', { name: 'Cadastro aguardando aprovação' })).toBeInTheDocument()
  })

  it('conta desativada é informada e pode sair', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso({ situacao: 'desativado' }) })
    renderizarRota('/perfil')
    expect(await screen.findByRole('heading', { name: 'Conta desativada' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sair da conta' }))
    expect(supabaseFalso.auth.signOut).toHaveBeenCalled()
  })

  it('perfil: atualiza apenas nome, vínculo e turma', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso() })
    renderizarRota('/perfil')
    const turma = await screen.findByLabelText('Turma (opcional)')
    await userEvent.type(turma, '2º A')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }))
    await waitFor(() => expect(supabaseFalso.estado.atualizacoes).toHaveLength(1))
    expect(supabaseFalso.estado.atualizacoes[0]).toEqual({
      tabela: 'perfis',
      valores: { nome: 'Ana Souza', vinculo: 'aluno', turma: '2º A' },
      filtros: [['id', 'usuario-1']],
    })
  })
})
