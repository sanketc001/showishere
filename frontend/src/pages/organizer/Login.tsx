import { useEffect, useState } from 'react'
import { BarChart, CheckCircleFill, Clock, Display, Eye, EyeSlash } from 'react-bootstrap-icons'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Logo, OtpInput, Spinner } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../lib/toast'
import type { User } from '../../lib/types'
import { orgHomeFor } from './shared'

type Mode = 'mobile' | 'otp' | 'password' | 'forgot' | 'forgot-otp' | 'reset'
type LoginResp = { access: string; refresh: string; user: User; is_new?: boolean; organizer_new?: boolean }

const BENEFITS = [
  { icon: <Display size={18} />, title: 'Start Without the Stress', text: 'Complete your registration with just your business details and preferences.' },
  { icon: <Clock size={18} />, title: 'Go Live in Minutes', text: 'Publish your event within just 15 minutes! Add event details, dates, seat maps and BAM! Your event is ready.' },
  { icon: <BarChart size={18} />, title: 'See Every Sale Details', text: 'Track event sales, daily ticketing, get daily insights and more in real time.' },
]

type BenefitItem = (typeof BENEFITS)[number]

function Benefit({ b }: { b: BenefitItem }) {
  return (
    <div className="flex gap-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-tint text-brand">{b.icon}</span>
      <div>
        <h3 className="text-lg font-semibold text-brand">{b.title}</h3>
        <p className="mt-1 max-w-sm text-[15px] leading-relaxed text-gray-800">{b.text}</p>
      </div>
    </div>
  )
}

/** Mobile: the three benefits as an auto-advancing slider above the form. */
function BenefitSlider() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % BENEFITS.length), 3500)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="bg-white px-6 pb-6 pt-6 lg:hidden">
      <Link to="/" className="mb-5 inline-block" aria-label="ShowIsHere home"><Logo /></Link>
      <div className="overflow-hidden">
        <div className="flex transition-transform duration-500" style={{ transform: `translateX(-${i * 100}%)` }}>
          {BENEFITS.map((b) => <div key={b.title} className="w-full shrink-0 pr-2"><Benefit b={b} /></div>)}
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-2">
        {BENEFITS.map((b, k) => (
          <button key={b.title} aria-label={`Show benefit ${k + 1}`} onClick={() => setI(k)} className={`h-2 rounded-full transition-all ${k === i ? 'w-5 bg-accent' : 'w-2 bg-gray-300'}`} />
        ))}
      </div>
    </div>
  )
}

function useCountdown() {
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(t)
  }, [left])
  return [left, setLeft] as const
}

export default function OrgLogin() {
  const { user, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [mode, setMode] = useState<Mode>('mobile')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [show2, setShow2] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sentBanner, setSentBanner] = useState('')
  const [left, setLeft] = useCountdown()

  const validPhone = /^\d{10}$/.test(phone)

  const done = (r: LoginResp) => {
    signIn(r)
    navigate(orgHomeFor(r.user.organizer?.kyc_status), { replace: true })
  }

  const sendOtp = async (purpose: 'login' | 'reset', next: Mode) => {
    setBusy(true); setError('')
    try {
      const r = await api<{ demo_otp?: string; resend_in: number }>('/auth/otp/send', { body: { channel: 'phone', target: phone, purpose } })
      setOtp('')
      setMode(next)
      setLeft(r.resend_in || 60)
      setSentBanner(`Successfully sent an OTP to ${phone}`)
      if (r.demo_otp) toast(`Demo OTP: ${r.demo_otp}`, 'info')
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy(false) }
  }

  const verifyOtp = async (code: string) => {
    setBusy(true); setError('')
    try {
      done(await api<LoginResp>('/auth/otp/verify', { body: { channel: 'phone', target: phone, code, as_organizer: true } }))
    } catch (e) {
      setError((e as Error).message); setOtp('')
    } finally { setBusy(false) }
  }

  const checkResetOtp = async (code: string) => {
    setBusy(true); setError('')
    try {
      await api('/auth/password-reset', { body: { phone, code, check_only: true } })
      setMode('reset')
    } catch (e) {
      setError((e as Error).message); setOtp('')
    } finally { setBusy(false) }
  }

  useEffect(() => {
    if (otp.length !== 6 || busy) return
    if (mode === 'otp') verifyOtp(otp)
    if (mode === 'forgot-otp') checkResetOtp(otp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp, mode])

  const passwordLogin = async () => {
    setBusy(true); setError('')
    try {
      done(await api<LoginResp>('/auth/password-login', { body: { phone, password } }))
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const resetPassword = async () => {
    setBusy(true); setError('')
    try {
      await api('/auth/password-reset', { body: { phone, code: otp, password } })
      toast('Password Changed Successfully!')
      setPassword(''); setConfirm(''); setOtp(''); setSentBanner('')
      setMode('password')
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  if (!loading && user?.organizer) {
    return <Navigate to={orgHomeFor(user.organizer.kyc_status)} replace />
  }

  const phoneField = (
    <label className="block">
      <span className="mb-1 block text-sm text-gray-700">Mobile no.</span>
      <div className="flex overflow-hidden rounded-md border border-gray-200 bg-white focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15">
        <span className="flex items-center border-r border-gray-200 px-3 text-sm text-gray-500">+91</span>
        <input
          className="w-full px-3 py-2.5 text-sm outline-none"
          inputMode="numeric"
          placeholder="Enter your mobile no"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          autoFocus
        />
      </div>
    </label>
  )

  const pwField = (value: string, set: (v: string) => void, label: string, visible: boolean, toggle: () => void, placeholder = 'Enter password') => (
    <label className="block">
      <span className="mb-1 block text-sm text-gray-700">{label}</span>
      <div className="flex items-center rounded-md border border-gray-200 bg-white focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15">
        <input className="w-full px-3 py-2.5 text-sm outline-none" type={visible ? 'text' : 'password'} placeholder={placeholder} value={value} onChange={(e) => set(e.target.value)} />
        <button type="button" className="px-3 text-gray-500" onClick={toggle} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <Eye /> : <EyeSlash />}</button>
      </div>
    </label>
  )

  const primary = (label: string, enabled: boolean, onClick: () => void) => (
    <button
      className={`btn w-full py-3 text-[15px] font-semibold ${enabled ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-gray-200 text-white'}`}
      disabled={!enabled || busy}
      onClick={onClick}
    >
      {busy ? <Spinner className="h-4 w-4" /> : label}
    </button>
  )

  const otpBlock = (onResend: () => void) => (
    <>
      <div>
        <span className="mb-2 block text-sm text-gray-700">One-time password</span>
        <OtpInput value={otp} onChange={setOtp} />
        <div className="mt-2 flex justify-end text-xs">
          {left > 0 ? <span className="text-gray-400">Resend in {left}s</span> : <button className="font-medium text-accent hover:underline" onClick={onResend}>Resend OTP</button>}
        </div>
      </div>
      {busy && <p className="flex items-center gap-2 text-sm text-gray-500"><Spinner className="h-4 w-4" /> Verifying…</p>}
    </>
  )

  return (
    <div className="flex min-h-screen flex-col bg-white lg:grid lg:grid-cols-2">
      <div className="hidden flex-col justify-center px-6 py-10 md:px-16 lg:flex">
        <Link to="/" className="mb-10" aria-label="ShowIsHere home"><Logo /></Link>
        <h2 className="mb-8 text-xl font-semibold leading-snug text-gray-900">
          Benefits of using <span className="text-accent">showishere</span><br />our new event management tool
        </h2>
        <div className="grid gap-8">
          {BENEFITS.map((b) => <Benefit key={b.title} b={b} />)}
        </div>
      </div>
      <BenefitSlider />
      <div className="flex flex-1 items-center justify-center bg-[#f1f4f9] px-4 py-12">
        <div className="w-full max-w-sm">
          {sentBanner && (mode === 'otp' || mode === 'forgot-otp') && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-green-300 bg-green-50 px-3 py-2 text-xs text-green-700">
              <CheckCircleFill /> {sentBanner}
            </div>
          )}
          <div className="rounded-xl bg-white/0 p-2">
            <div className="mb-8 flex justify-center"><Logo /></div>
            <div className="space-y-5">
              {(mode === 'forgot' || mode === 'forgot-otp' || mode === 'reset') && (
                <p className="text-center text-sm text-gray-600">To Reset your password enter your registered mobile number to get OTP</p>
              )}

              {mode === 'mobile' && (<>{phoneField}{primary('Send OTP', validPhone, () => sendOtp('login', 'otp'))}</>)}

              {mode === 'otp' && (<>
                {otpBlock(() => sendOtp('login', 'otp'))}
                <button className="w-full text-center text-sm text-accent hover:underline" onClick={() => { setMode('mobile'); setOtp('') }}>Back</button>
              </>)}

              {mode === 'password' && (<>
                {phoneField}
                <div>
                  {pwField(password, setPassword, 'Password', show, () => setShow((s) => !s))}
                  <div className="mt-1.5 text-right">
                    <button className="text-xs text-accent hover:underline" onClick={() => { setMode('forgot'); setError('') }}>Forgot password?</button>
                  </div>
                </div>
                {primary('Proceed', validPhone && password.length > 0, passwordLogin)}
                <button className="w-full text-center text-sm text-accent hover:underline" onClick={() => { setMode('mobile'); setError('') }}>Login with OTP</button>
              </>)}

              {mode === 'forgot' && (<>
                {phoneField}
                {primary('Send OTP', validPhone, () => sendOtp('reset', 'forgot-otp'))}
                <button className="w-full text-center text-sm text-accent hover:underline" onClick={() => setMode('password')}>Back</button>
              </>)}

              {mode === 'forgot-otp' && (<>
                {otpBlock(() => sendOtp('reset', 'forgot-otp'))}
                <button className="w-full text-center text-sm text-accent hover:underline" onClick={() => setMode('forgot')}>Back</button>
              </>)}

              {mode === 'reset' && (<>
                {pwField(password, setPassword, 'New Password', show, () => setShow((s) => !s))}
                {pwField(confirm, setConfirm, 'Confirm Password', show2, () => setShow2((s) => !s))}
                {confirm && password !== confirm && <p className="text-xs text-red-500">Passwords do not match.</p>}
                {primary('Submit', password.length >= 6 && password === confirm, resetPassword)}
                {password && password.length < 6 && <p className="text-xs text-gray-400">Use at least 6 characters.</p>}
              </>)}

              {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
            </div>
            <div className="mt-8 border-t border-gray-300 pt-6 text-center">
              {mode === 'mobile' || mode === 'otp' ? (
                <p className="text-[15px] font-medium text-gray-800">Already have an account? <button className="text-accent hover:underline" onClick={() => { setMode('password'); setError('') }}>Sign in</button></p>
              ) : (
                <p className="text-[15px] font-medium text-gray-800">Don't have an account? <button className="text-accent hover:underline" onClick={() => { setMode('mobile'); setError('') }}>Sign up</button></p>
              )}
              <p className="mt-3 text-xs text-gray-700">For any queries, please write to</p>
              <a href="mailto:showishereofficial@gmail.com" className="text-xs text-brand hover:underline">showishereofficial@gmail.com</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
