/**
 * QR Code desenhado em SVG (biblioteca qrcode-generator, sem internet).
 * Nível de correção "M": continua legível mesmo com o papel um pouco amassado.
 */
import { useMemo } from 'react'
import qrcode from 'qrcode-generator'

type Props = { valor: string; tamanho?: number; rotulo: string; className?: string }

export function QrCode({ valor, tamanho = 160, rotulo, className }: Props) {
  const { caminho, modulos } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(valor, 'Byte')
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
    return { caminho: d, modulos: n + 8 } // 4 módulos de margem branca em volta (zona de silêncio)
  }, [valor])
  return (
    <svg
      role="img"
      aria-label={rotulo}
      viewBox={`0 0 ${modulos} ${modulos}`}
      width={tamanho}
      height={tamanho}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={modulos} height={modulos} fill="#fff" />
      <path d={caminho} fill="#000" />
    </svg>
  )
}
