/**
 * Ponto de entrada: monta o React na div #root e carrega os estilos globais.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import App from './app/app'
import { registrarAplicativo } from './lib/pwa'
import { aplicarTemaSalvo } from './lib/tema'

// Aplica o modo claro/escuro escolhido antes de desenhar, para a página não piscar.
aplicarTemaSalvo()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Permite instalar o site como aplicativo no celular (tela inicial, abre sem barra do navegador).
registrarAplicativo()
