import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, LockFill } from 'react-bootstrap-icons'
import { useLocation, useNavigate } from 'react-router-dom'
import { Spinner } from '../../components/ui'
import { api, tokens } from '../../lib/api'
import { asset } from '../../lib/format'
import { PhoneFrame } from './shared'

export default function StaffLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>((location.state as { msg?: string } | null)?.msg || '')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (tokens.staff && !(location.state as { msg?: string } | null)?.msg) navigate('/checkin/home', { replace: true })
  }, [navigate, location.state])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!code.trim()) { setError('Enter your access code.'); return }
    setBusy(true)
    setError('')
    try {
      const res = await api<{ token: string }>('/checkin/login', { body: { code: code.trim() } })
      tokens.setStaff(res.token)
      qc.removeQueries({ queryKey: ['checkin'] })
      navigate('/checkin/home', { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <PhoneFrame dark>
      <div
        className="relative flex flex-1 flex-col items-center justify-center bg-brand px-8 text-white"
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,.12),transparent_55%),radial-gradient(circle_at_80%_90%,rgba(26,94,232,.5),transparent_60%)]" />
        <form onSubmit={submit} className="relative flex w-full flex-col items-center">
          <img src={asset('brand/logo-invert.png')} alt="" className="h-16 w-auto" />
          <h1 className="mt-5 text-2xl font-medium">Staff Check-In</h1>
          <p className="mt-1 text-sm text-white/70">Secure access for event staff</p>
          <label className="mt-8 flex h-12 w-full items-center gap-3 rounded-lg bg-white px-4 text-ink shadow-lg">
            <LockFill className="shrink-0 text-gray-400" />
            <input
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Enter your access code"
              aria-label="Access code"
              autoComplete="one-time-code"
              className="h-full w-full bg-transparent text-base tracking-wider placeholder:tracking-normal placeholder:text-gray-400"
            />
          </label>
          {error && <p role="alert" className="mt-3 w-full rounded-md bg-red-500/15 px-3 py-2 text-center text-sm text-red-100">{error}</p>}
          <button type="submit" disabled={busy} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-accent font-medium text-white shadow-lg transition hover:bg-accent-dark disabled:opacity-60">
            {busy ? <Spinner /> : <>Continue <ArrowRight /></>}
          </button>
        </form>
        <p className="absolute bottom-8 flex items-center gap-2 text-xs text-white/60" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
          <LockFill size={11} /> Access code active on event day only.
        </p>
      </div>
    </PhoneFrame>
  )
}
