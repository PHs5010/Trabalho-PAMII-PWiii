// Lista espelhada de public.cores_validas() (um teste do banco garante a sincronia).
export const CORES = [
  { valor: 'preto', rotulo: 'Preto', hex: '#1f2937' },
  { valor: 'branco', rotulo: 'Branco', hex: '#ffffff' },
  { valor: 'cinza', rotulo: 'Cinza', hex: '#9ca3af' },
  { valor: 'prata', rotulo: 'Prata', hex: '#c0c4cc' },
  { valor: 'azul', rotulo: 'Azul', hex: '#2563eb' },
  { valor: 'vermelho', rotulo: 'Vermelho', hex: '#dc2626' },
  { valor: 'verde', rotulo: 'Verde', hex: '#16a34a' },
  { valor: 'amarelo', rotulo: 'Amarelo', hex: '#facc15' },
  { valor: 'laranja', rotulo: 'Laranja', hex: '#f97316' },
  { valor: 'rosa', rotulo: 'Rosa', hex: '#ec4899' },
  { valor: 'roxo', rotulo: 'Roxo', hex: '#7c3aed' },
  { valor: 'marrom', rotulo: 'Marrom', hex: '#92400e' },
  { valor: 'bege', rotulo: 'Bege', hex: '#e7d7b9' },
  { valor: 'dourado', rotulo: 'Dourado', hex: '#ca8a04' },
  { valor: 'transparente', rotulo: 'Transparente', hex: null },
  { valor: 'multicolorido', rotulo: 'Multicolorido', hex: null },
  { valor: 'outra', rotulo: 'Outra', hex: null },
] as const

export type Cor = (typeof CORES)[number]['valor']

// Opções oferecidas na tela de categorias (os nomes são os do Lucide).
export const ICONES_DISPONIVEIS = [
  { valor: 'shirt', rotulo: 'Roupa' },
  { valor: 'cup-soda', rotulo: 'Garrafa/copo' },
  { valor: 'pencil-ruler', rotulo: 'Material escolar' },
  { valor: 'book-open', rotulo: 'Livro' },
  { valor: 'headphones', rotulo: 'Eletrônico' },
  { valor: 'key-round', rotulo: 'Chave' },
  { valor: 'id-card', rotulo: 'Documento' },
  { valor: 'backpack', rotulo: 'Mochila' },
  { valor: 'glasses', rotulo: 'Acessório' },
  { valor: 'package', rotulo: 'Outros' },
]
