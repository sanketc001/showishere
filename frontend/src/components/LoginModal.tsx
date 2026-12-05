import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Envelope } from 'react-bootstrap-icons'
import { Link } from 'react-router-dom'
import { api, GOOGLE_CLIENT_ID } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import type { User } from '../lib/types'
import { Modal, OtpInput, Spinner } from './ui'

type Step = 'choose' | 'email' | 'otp'

export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

declare global {
  interface Window { google?: any }
}

function useGoogleButton(onCredential: (c: string) => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!enabled || !GOOGLE_CLIENT_ID) return
    const render = () => {
      if (!window.google || !ref.current) return
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r: { credential: string }) => onCredential(r.credential) })
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', width: 300, text: 'continue_with' })
    }
    if (window.google) { render(); return }
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = render
    document.head.appendChild(s)
  }, [enabled, onCredential])
  return ref
}

export default function LoginModal() {
  const { loginOpen, closeLogin, signIn, completeLogin } = useAuth()
  const toast = useToast()
  const [step, setStep] = useState<Step>('choose')
  const [channel, setChannel] = useState<'email' | 'phone'>('phone')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [timer, setTimer] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!loginOpen) {
      setStep('choose'); setCode(''); setError(''); setBusy(false)
    }
  }, [loginOpen])

  useEffect(() => {
    if (timer <= 0) return
    const t = setTimeout(() => setTimer((x) => x - 1), 1000)
    return () => clearTimeout(t)
  }, [timer])

  const target = channel === 'email' ? email.trim() : phone

  const send = async (ch: 'email' | 'phone' = channel) => {
    setBusy(true); setError('')
    try {
      const r = await api<{ demo_otp?: string; resend_in: number }>('/auth/otp/send', { body: { channel: ch, target: ch === 'email' ? email.trim() : phone } })
      setChannel(ch)
      setStep('otp')
      setCode('')
      setTimer(r.resend_in || 30)
      toast(r.demo_otp ? `Successfully sent an OTP. Demo code: ${r.demo_otp}` : 'Successfully sent an OTP', 'info')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const finish = (r: { access: string; refresh: string; user: User; is_new?: boolean }) => {
    signIn(r)
    toast(r.is_new ? 'Welcome to ShowIsHere!' : `Welcome back${r.user.full_name ? `, ${r.user.full_name.split(' ')[0]}` : ''}!`)
    completeLogin(r.user)
  }

  const verify = async (value: string) => {
    if (value.length !== 6) return
    setBusy(true); setError('')
    try {
      finish(await api('/auth/otp/verify', { body: { channel, target, code: value } }))
    } catch (e) {
      setError((e as Error).message)
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  const googleRef = useGoogleButton(async (credential) => {
    try { finish(await api('/auth/google', { body: { credential } })) } catch (e) { toast((e as Error).message, 'error') }
  }, loginOpen && step === 'choose')

  const phoneValid = /^\d{10}$/.test(phone)

  return (
    <Modal open={loginOpen} onClose={closeLogin} sheet className="md:max-w-[390px]">
      <div className="hidden rounded-b-[50%_28px] bg-[#e4f0fd] px-6 pb-8 pt-7 text-center md:block">
        <h2 className="text-lg">Get In</h2>
        <p className="mt-1 text-xs text-gray-600">Lets explore the events with us</p>
      </div>
      <div className="px-8 pb-6 pt-10 md:pt-8">
        {step !== 'choose' && (
          <button onClick={() => { setStep('choose'); setError('') }} className="mb-4 inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
            <ChevronLeft size={12} /> Back
          </button>
        )}
        {step === 'choose' && (
          <>
            <p className="mb-6 text-center text-sm text-gray-700 md:hidden">Let&apos;s explore the events with us</p>
            <div className="space-y-4">
              {GOOGLE_CLIENT_ID ? (
                <div ref={googleRef} className="flex min-h-11 justify-center" />
              ) : (
                <button
                  onClick={() => toast('Google sign-in is not enabled on this deployment yet. Please continue with email or mobile.', 'info')}
                  className="flex h-11 w-full items-center justify-center gap-3 rounded border border-gray-400 text-[13px] font-medium text-gray-700 hover:bg-gray-50"
                >
                  <GoogleIcon /> Continue with Google
                </button>
              )}
              <button onClick={() => { setStep('email'); setError('') }} className="flex h-11 w-full items-center justify-center gap-3 rounded border border-gray-400 text-[13px] font-medium text-gray-700 hover:bg-gray-50">
                <Envelope className="text-gray-500" /> Continue with Email
              </button>
            </div>
            <p className="my-5 text-center text-xs text-gray-500">OR</p>
            <form onSubmit={(e) => { e.preventDefault(); if (phoneValid) send('phone') }} className="flex h-11 items-center rounded border border-gray-400">
              <span className="flex items-center gap-2 border-r border-gray-300 px-3 text-sm"><span className="text-base">🇮🇳</span>+91</span>
              <input
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="Continue with mobile number"
                aria-label="Mobile number"
                className="h-full flex-1 px-3 text-[13px]"
              />
              {phoneValid && <button disabled={busy} className="mr-1 rounded bg-accent px-3 py-1.5 text-xs text-white">{busy ? <Spinner className="h-3 w-3" /> : 'Continue'}</button>}
            </form>
            {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
          </>
        )}
        {step === 'email' && (
          <form onSubmit={(e) => { e.preventDefault(); send('email') }} className="space-y-4">
            <h3 className="text-base font-medium">Continue with Email</h3>
            <input type="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="input" />
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button disabled={busy || !email.includes('@')} className="btn-accent w-full">{busy ? <Spinner className="h-4 w-4" /> : 'Send OTP'}</button>
          </form>
        )}
        {step === 'otp' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-medium">Enter the 6-digit code</h3>
              <p className="mt-1 text-xs text-muted">Sent to {channel === 'phone' ? `+91 ${target}` : target}</p>
            </div>
            <OtpInput value={code} onChange={(v) => { setCode(v); if (v.length === 6) verify(v) }} />
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex items-center justify-between text-xs">
              {timer > 0 ? <span className="text-muted">Resend in {timer}s</span> : <button onClick={() => send()} className="font-medium text-accent">Resend OTP</button>}
              <button disabled={busy || code.length !== 6} onClick={() => verify(code)} className="btn-accent px-5 py-2">{busy ? <Spinner className="h-4 w-4" /> : 'Verify'}</button>
            </div>
          </div>
        )}
        <div className="mt-14 text-center text-[13px] md:mt-10">
          Become an organizer? <Link to="/organizer/login" onClick={closeLogin} className="text-blue-700">Get In</Link>
        </div>
        <p className="mt-4 text-center text-[11px] text-gray-500">
          By continuing, you agree to our<br />
          <Link to="/page/terms" onClick={closeLogin} className="underline">Terms &amp; Conditions</Link> and <Link to="/page/privacy" onClick={closeLogin} className="underline">Privacy Policy</Link>
        </p>
      </div>
    </Modal>
  )
}
