/**
 * Ícone de cada categoria (nomes do Lucide); nomes desconhecidos usam o ícone padrão.
 */
import {
  Backpack,
  BookOpen,
  CupSoda,
  Glasses,
  Headphones,
  IdCard,
  KeyRound,
  Package,
  PencilRuler,
  Shirt,
  type LucideIcon,
} from 'lucide-react'

// Ícones disponíveis para categorias (nomes do Lucide). Outros nomes usam o ícone padrão.
const ICONES_CATEGORIA: Record<string, LucideIcon> = {
  shirt: Shirt,
  'cup-soda': CupSoda,
  'pencil-ruler': PencilRuler,
  'book-open': BookOpen,
  headphones: Headphones,
  'key-round': KeyRound,
  'id-card': IdCard,
  backpack: Backpack,
  glasses: Glasses,
  package: Package,
}

export function IconeCategoria({ nome, className }: { nome: string; className?: string }) {
  const Icone = ICONES_CATEGORIA[nome] ?? Package
  return <Icone className={className} aria-hidden="true" />
}
