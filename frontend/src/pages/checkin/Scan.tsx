import { useQueryClient } from '@tanstack/react-query'
import { Html5Qrcode } from 'html5-qrcode'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CameraVideo, CheckLg, CameraVideoOff } from 'react-bootstrap-icons'
import { useSearchParams } from 'react-router-dom'
import { Spinner } from '../../components/ui'
import { useToast } from '../../lib/toast'
import { AlertCard, PendingView, SuccessView } from './ResultViews'
import { PhoneFrame, StaffHeader, TabBar, useMe, useStaffApi, type TicketInfo, type VerifyResult } from './shared'

type Mode = 'scan' | 'pending' | 'success'
type Alert = { kind: 'already' | 'invalid' | 'wrong_gate'; t: TicketInfo | null } | null

function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const id = 'qr-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [status, setStatus] = useState<'starting' | 'on' | 'error'>('starting')
  const [errMsg, setErrMsg] = useState('')
  const [attempt, setAttempt] = useState(0)
  const cb = useRef(onCode)
  cb.current = onCode

  useEffect(() => {
    let cancelled = false
    const scanner = new Html5Qrcode(id, { verbose: false })
    setStatus('starting')
    const starting = scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: (w, h) => { const s = Math.floor(Math.min(w, h) * 0.7); return { width: s, height: s } } },
        (text) => cb.current(text),
        () => {},
      )
      .then(() => { if (!cancelled) setStatus('on') })
      .catch((e: unknown) => {
        if (cancelled) return
        const msg = String((e as Error)?.message || e)
        setErrMsg(/permission|denied|notallowed/i.test(msg)
          ? 'Camera permission was denied. Allow camera access in your browser settings, or enter the code manually.'
          : window.isSecureContext ? 'No camera available on this device. Enter the ticket code manually.' : 'Camera needs a secure (https) connection. Enter the ticket code manually.')
        setStatus('error')
      })
    return () => {
      cancelled = true
      starting.finally(() => {
        if (scanner.isScanning) scanner.stop().then(() => scanner.clear()).catch(() => {})
        else { try { scanner.clear() } catch { /* not mounted */ } }
      })
    }
  }, [id, attempt])

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[340px] overflow-hidden rounded-3xl bg-indigo-50">
      <div id={id} className="absolute inset-0 [&_video]:h-full! [&_video]:w-full! [&_video]:object-cover" />
      {['left-5 top-5 border-l-4 border-t-4 rounded-tl-xl', 'right-5 top-5 border-r-4 border-t-4 rounded-tr-xl', 'left-5 bottom-5 border-l-4 border-b-4 rounded-bl-xl', 'right-5 bottom-5 border-r-4 border-b-4 rounded-br-xl'].map((c) => (
        <span key={c} className={`pointer-events-none absolute z-10 h-12 w-12 border-gray-900 ${c}`} />
      ))}
      {status === 'on' && <span className="pointer-events-none absolute inset-x-10 top-1/2 z-10 h-0.5 animate-pulse bg-accent/80 shadow-[0_0_12px_#1a5ee8]" />}
      {status === 'starting' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 text-sm text-gray-500"><Spinner className="text-accent" /> Starting camera…</div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-8 text-center">
          <CameraVideoOff size={34} className="text-gray-400" />
          <p className="text-sm text-gray-600">{errMsg}</p>
          <button onClick={() => setAttempt((a) => a + 1)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-accent px-4 text-sm font-medium text-accent">
            <CameraVideo /> Try again
          </button>
        </div>
      )}
    </div>
  )
}

export default function Scan() {
  const call = useStaffApi()
  const toast = useToast()
  const qc = useQueryClient()
  const { data: me } = useMe()
  const [params, setParams] = useSearchParams()
  const [mode, setMode] = useState<Mode>('scan')
  const [ticket, setTicket] = useState<TicketInfo | null>(null)
  const [alert, setAlert] = useState<Alert>(null)
  const [last, setLast] = useState<TicketInfo | null>(null)
  const [manual, setManual] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [busy, setBusy] = useState<'allow' | 'flag' | null>(null)
  const lastScan = useRef<{ code: string; at: number }>({ code: '', at: 0 })
  const inFlight = useRef(false)

  const verify = useCallback(async (raw: string) => {
    const code = raw.trim().toUpperCase()
    if (!code || inFlight.current) return
    const now = Date.now()
    if (lastScan.current.code === code && now - lastScan.current.at < 4000) return
    lastScan.current = { code, at: now }
    inFlight.current = true
    setVerifying(true)
    setAlert(null)
    try {
      const res = await call<VerifyResult>('/checkin/verify', { code })
      if (res.result === 'valid' && res.ticket) {
        navigator.vibrate?.(60)
        setTicket(res.ticket)
        setMode('pending')
      } else if (res.result === 'already' || res.result === 'invalid' || res.result === 'wrong_gate') {
        navigator.vibrate?.([80, 60, 80])
        setAlert({ kind: res.result, t: res.ticket })
      }
      setManual('')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      inFlight.current = false
      setVerifying(false)
    }
  }, [call, toast])

  // Opened from the Activity list with ?code=…
  useEffect(() => {
    const code = params.get('code')
    if (code) {
      setParams({}, { replace: true })
      verify(code)
    }
  }, [params, setParams, verify])

  const allow = async () => {
    if (!ticket) return
    setBusy('allow')
    try {
      const res = await call<VerifyResult>('/checkin/admit', { code: ticket.code })
      if (res.result === 'success' && res.ticket) {
        setTicket(res.ticket)
        setLast(res.ticket)
        setMode('success')
        qc.invalidateQueries({ queryKey: ['checkin'] })
      } else if (res.result === 'already' || res.result === 'invalid' || res.result === 'wrong_gate') {
        setAlert({ kind: res.result, t: res.ticket })
        setMode('scan')
      }
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(null)
    }
  }

  const flag = async () => {
    if (!ticket) return
    setBusy('flag')
    try {
      const res = await call<{ detail: string }>('/checkin/flag', { code: ticket.code })
      toast(res.detail, 'info')
      reset()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(null)
    }
  }

  const reset = () => {
    setMode('scan')
    setTicket(null)
    lastScan.current = { code: '', at: 0 }
  }

  const submitManual = (e: FormEvent) => {
    e.preventDefault()
    lastScan.current = { code: '', at: 0 }
    verify(manual)
  }

  return (
    <PhoneFrame>
      <StaffHeader back="/checkin/home" onBack={mode === 'scan' ? undefined : reset} />
      <main className="flex-1 overflow-y-auto bg-white">
        {mode === 'pending' && ticket && <PendingView t={ticket} onAllow={allow} onFlag={flag} busy={busy} />}
        {mode === 'success' && ticket && <SuccessView t={ticket} gate={me?.staff.gate} onNext={reset} />}
        {mode === 'scan' && (
          <div className="space-y-4 px-5 py-6">
            <Scanner onCode={verify} />
            <p className="text-center text-sm text-gray-700">Align attendee QR inside the frame</p>
            <form onSubmit={submitManual} className="mx-auto max-w-[300px] space-y-2 text-center">
              <p className="font-medium text-brand">Or enter Code Manually</p>
              <div className="flex gap-2">
                <input
                  value={manual}
                  onChange={(e) => setManual(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. 1265485AS)"
                  aria-label="Ticket code"
                  className="h-11 min-w-0 flex-1 rounded-md border border-gray-300 px-3 text-center text-sm focus:border-accent"
                />
                <button disabled={!manual.trim() || verifying} className="h-11 rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-50">
                  {verifying ? <Spinner className="h-4 w-4" /> : 'Verify'}
                </button>
              </div>
            </form>
            {alert && <AlertCard kind={alert.kind} t={alert.t} onClose={() => setAlert(null)} />}
            {last && !alert && (
              <div className="animate-slide-up flex items-center gap-3 rounded-2xl border border-green-200 bg-green-50 p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-green-600 text-white"><CheckLg size={26} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-semibold">{last.name}</p>
                  <p className="text-sm text-gray-600">{last.ticket_type} • {last.mode}</p>
                </div>
                <span className="text-sm font-medium text-green-600">Checked In</span>
              </div>
            )}
          </div>
        )}
      </main>
      <TabBar />
    </PhoneFrame>
  )
}
