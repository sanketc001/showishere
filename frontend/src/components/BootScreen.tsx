import { useEffect, useState } from 'react'
import { LOCAL_BACKEND } from '../lib/api'
import { asset } from '../lib/format'
import { onStatus, startLocalBackend } from '../lib/local/bridge'

/** Progress overlay shown while the in-browser backend starts (first visit downloads the runtime). */
export default function BootScreen() {
  const [s, setS] = useState({ stage: 'Starting', progress: 0, error: undefined as string | undefined })
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!LOCAL_BACKEND) return
    startLocalBackend()
    const t = setTimeout(() => setVisible(true), 700)
    const off = onStatus((x) => setS({ stage: x.stage, progress: x.progress, error: x.error }))
    return () => { clearTimeout(t); off() }
  }, [])
  if (!LOCAL_BACKEND || !visible || (s.progress >= 100 && !s.error)) return null
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-white/85 backdrop-blur-sm">
      <div className="w-[320px] rounded-2xl bg-white p-7 text-center shadow-lift">
        <img src={asset('brand/logo.png')} alt="" className="mx-auto h-12 animate-pulse" />
        <p className="mt-4 text-[15px] font-medium">{s.error ? 'Something went wrong' : 'Getting the show ready…'}</p>
        <p className="mt-1 text-xs text-muted">{s.error ? s.error : `${s.stage} – the first visit takes a few seconds.`}</p>
        {!s.error && (
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${Math.max(6, s.progress)}%` }} />
          </div>
        )}
        {s.error && <button onClick={() => window.location.reload()} className="btn-primary mt-4">Reload</button>}
      </div>
    </div>
  )
}
