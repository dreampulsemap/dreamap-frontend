// Devir — QR kod (yalnızca tarayıcıda, ayrı parça olarak yüklenir).
import { useEffect, useState } from 'react'
import { Spinner } from './ui'

export default function QrCode({ text, size = 200 }) {
  const [qr, setQr] = useState(null)
  useEffect(() => {
    let alive = true
    import('qrcode-generator').then((mod) => {
      const qrcode = mod.default || mod
      const q = qrcode(0, 'M')
      q.addData(text)
      q.make()
      const n = q.getModuleCount()
      let d = ''
      for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
      if (alive) setQr({ n, d })
    })
    return () => {
      alive = false
    }
  }, [text])
  if (!qr) return <Spinner />
  return (
    <svg
      viewBox={`-3 -3 ${qr.n + 6} ${qr.n + 6}`}
      width={size}
      height={size}
      role="img"
      aria-label="Servise katılma bağlantısının QR kodu"
      shapeRendering="crispEdges"
      style={{ background: '#fff', borderRadius: 10 }}
    >
      <rect x="-3" y="-3" width={qr.n + 6} height={qr.n + 6} fill="#fff" />
      <path d={qr.d} fill="#000" />
    </svg>
  )
}

