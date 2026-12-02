/**
 * Fotos reais dos objetos de exemplo do modo demonstração, com os créditos de cada uma.
 *
 * As imagens vêm do Wikimedia Commons, com licenças livres (CC0, CC BY e CC BY-SA), e foram
 * reduzidas e convertidas para WebP. As licenças CC BY e CC BY-SA exigem citar o autor: o crédito
 * aparece abaixo da foto na página do objeto e está listado em CREDITOS.md.
 * Como são importadas pelo Vite, as fotos vão junto no build (inclusive no arquivo único).
 */
import caderno from './caderno.webp'
import chaves from './chaves.webp'
import estojo from './estojo.webp'
import fone from './fone.webp'
import garrafaAzul from './garrafa-azul.webp'
import garrafaTermica from './garrafa-termica.webp'
import mochila from './mochila.webp'
import moletom from './moletom.webp'

export type FotoExemplo = { url: string; autor: string; licenca: string; fonte: string }

const commons = (arquivo: string) => `https://commons.wikimedia.org/wiki/File:${arquivo}`

export const FOTOS_EXEMPLO = {
  'garrafa-azul': {
    url: garrafaAzul,
    autor: 'Amraepowell',
    licenca: 'CC0',
    fonte: commons('Metal_Water_Bottles.jpeg'),
  },
  'garrafa-termica': {
    url: garrafaTermica,
    autor: 'Based5290',
    licenca: 'CC BY 4.0',
    fonte: commons('18oz_Thermos_hydration_bottle.jpg'),
  },
  moletom: { url: moletom, autor: 'YoussefTahoun', licenca: 'CC0', fonte: commons('Hoodie_m7agar.jpg') },
  fone: {
    url: fone,
    autor: 'Cheeseburgahhh',
    licenca: 'CC BY-SA 4.0',
    fonte: commons('Fifth-generation_AirPods_in_their_charging_case.jpg'),
  },
  caderno: {
    url: caderno,
    autor: 'slgckgc',
    licenca: 'CC BY 2.0',
    fonte: commons('Green_Soft-Covered_Composition_Notebook_(14822730560).jpg'),
  },
  estojo: {
    url: estojo,
    autor: 'National Assembly for Wales',
    licenca: 'CC BY 2.0',
    fonte: commons('Pencil_case_(9416141198).jpg'),
  },
  chaves: { url: chaves, autor: 'Pittigrilli', licenca: 'CC BY-SA 4.0', fonte: commons('Various_keys_on_keyring.jpg') },
  mochila: {
    url: mochila,
    autor: 'Ubcule',
    licenca: 'CC BY-SA 4.0',
    fonte: commons('Eastpak_Sugarbush_backpack_black.jpg'),
  },
} satisfies Record<string, FotoExemplo>

export type ChaveFoto = keyof typeof FOTOS_EXEMPLO

/** Caminho "de armazenamento" de uma foto de exemplo: itens/<id do objeto>/exemplo-<chave>.webp */
export const caminhoFotoExemplo = (itemId: string, chave: ChaveFoto) => `itens/${itemId}/exemplo-${chave}.webp`

/** Se o caminho for de uma foto de exemplo, devolve a foto (com crédito); senão, null. */
export function fotoExemplo(caminho: string): FotoExemplo | null {
  const chave = /\/exemplo-([a-z-]+)\.webp$/.exec(caminho)?.[1]
  return chave && chave in FOTOS_EXEMPLO ? FOTOS_EXEMPLO[chave as ChaveFoto] : null
}
