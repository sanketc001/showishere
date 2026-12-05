import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { CheckCircleFill, ExclamationTriangle } from 'react-bootstrap-icons'
import { Link, useNavigate } from 'react-router-dom'
import { Logo, Modal, OtpInput, PageLoader, Spinner } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../lib/toast'
import { orgKeys, useOrgProfile } from './shared'
import type { OrgProfile } from './types'

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]

type Form = Pick<OrgProfile,
  'name' | 'is_individual' | 'pan_number' | 'gst_number' | 'gst_declaration' | 'state' | 'contact_name' | 'contact_email' |
  'contact_phone' | 'bank_account_name' | 'bank_account_number' | 'bank_ifsc'>

const EMPTY: Form = {
  name: '', is_individual: false, pan_number: '', gst_number: '', gst_declaration: false, state: '', contact_name: '',
  contact_email: '', contact_phone: '', bank_account_name: '', bank_account_number: '', bank_ifsc: '',
}

export function EmailVerifyModal({ email, open, onClose, onVerified }: { email: string; open: boolean; onClose: () => void; onVerified: (p: OrgProfile) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [left, setLeft] = useState(0)
  const toast = useToast()
  const send = async () => {
    setErr('')
    try {
      const r = await api<{ demo_otp?: string }>('/auth/otp/send', { body: { channel: 'email', target: email, purpose: 'verify' } })
      setLeft(30)
      if (r.demo_otp) toast(`Demo OTP: ${r.demo_otp}`, 'info')
    } catch (e) { setErr((e as Error).message) }
  }
  useEffect(() => { if (open) { setCode(''); send() } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  useEffect(() => { if (left > 0) { const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t) } }, [left])
  useEffect(() => {
    if (code.length !== 6) return
    setBusy(true)
    api<OrgProfile>('/org/profile/verify-email', { body: { email, code } })
      .then((p) => { toast('Email verified'); onVerified(p) })
      .catch((e) => { setErr(e.message); setCode('') })
      .finally(() => setBusy(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])
  return (
    <Modal open={open} onClose={onClose} className="max-w-sm">
      <div className="p-6">
        <h3 className="font-semibold">Verify Email Address</h3>
        <p className="mt-1 text-xs text-muted">Enter the security code sent to your inbox</p>
        <div className="mt-5 rounded-lg bg-tint px-4 py-3 text-center text-xs text-gray-600">OTP sent to <span className="font-medium text-accent">{email}</span></div>
        <p className="mb-2 mt-5 text-center text-[11px] font-semibold tracking-wider text-gray-500">ENTER 6-DIGIT OTP</p>
        <OtpInput value={code} onChange={setCode} />
        {busy && <p className="mt-3 flex items-center justify-center gap-2 text-xs text-muted"><Spinner className="h-3 w-3" /> Verifying…</p>}
        {err && <p className="mt-3 text-center text-xs text-red-600">{err}</p>}
        <div className="mt-4 text-right text-xs">
          {left > 0 ? <span className="text-gray-400">Resend in {left}s</span> : <button className="text-accent hover:underline" onClick={send}>Resend OTP</button>}
        </div>
      </div>
    </Modal>
  )
}

export default function Kyc() {
  const { data: profile, isLoading } = useOrgProfile()
  const { user, reload } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const [f, setF] = useState<Form>(EMPTY)
  const [verified, setVerified] = useState(false)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [busy, setBusy] = useState<'save' | 'submit' | ''>('')
  const [err, setErr] = useState('')
  const inited = useRef(false)

  useEffect(() => {
    if (!profile || inited.current) return
    inited.current = true
    setF({
      name: profile.name, is_individual: profile.is_individual, pan_number: profile.pan_number, gst_number: profile.gst_number,
      gst_declaration: profile.gst_declaration, state: profile.state, contact_name: profile.contact_name,
      contact_email: profile.contact_email || user?.email || '', contact_phone: profile.contact_phone || user?.phone || '',
      bank_account_name: profile.bank_account_name, bank_account_number: profile.bank_account_number, bank_ifsc: profile.bank_ifsc,
    })
    setVerified(profile.contact_email_verified)
  }, [profile, user])

  if (isLoading) return <PageLoader />
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))
  const panOk = /^[A-Z]{5}\d{4}[A-Z]$/.test(f.pan_number)
  const gstOk = !f.gst_number || /^\d{2}[A-Z0-9]{13}$/.test(f.gst_number)
  const complete = f.name && panOk && gstOk && (f.gst_number || f.gst_declaration) && f.state && f.contact_name && f.contact_email &&
    verified && /^\d{10}$/.test(f.contact_phone) && f.bank_account_name && f.bank_account_number.length >= 6 && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.bank_ifsc)

  const save = async (submit: boolean) => {
    setBusy(submit ? 'submit' : 'save'); setErr('')
    try {
      const p = await api<OrgProfile>(submit ? '/org/kyc' : '/org/profile', { method: submit ? 'POST' : 'PATCH', body: f })
      qc.setQueryData(orgKeys.profile, p)
      if (submit) {
        await reload()
        toast('Your KYC Verification is in progress.', 'info')
        navigate('/organizer/profile', { replace: true })
      } else toast('Details saved')
    } catch (e) { setErr((e as Error).message) } finally { setBusy('') }
  }

  const steps = ['Create profile', 'Upload document', 'Sign Agreement']
  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-5">
        <Link to="/"><Logo size="lg" /></Link>
        <Link to="/organizer" className="text-sm text-accent hover:underline">Skip for now</Link>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 flex items-center gap-3 overflow-x-auto text-xs">
          {steps.map((s, i) => (
            <div key={s} className="flex items-center gap-2 whitespace-nowrap">
              <span className={clsx('grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold', i === 0 ? 'bg-accent text-white' : 'bg-gray-200 text-gray-500')}>{i + 1}</span>
              <span className={i === 0 ? 'font-medium text-accent' : 'text-gray-500'}>{s}</span>
              {i < steps.length - 1 && <span className="mx-2 h-px w-10 bg-gray-300" />}
            </div>
          ))}
        </div>
        <div className="card space-y-8 p-6 md:p-8">
          <div>
            <h1 className="text-xl font-semibold">Complete your KYC</h1>
            <p className="mt-1 text-sm text-muted">We need a few business details before your events can go live and payouts can be processed.</p>
          </div>

          <section className="space-y-4">
            <label className="block"><span className="label">Organization / Individual name *</span>
              <input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Bengal Wave Studios" />
            </label>
            <div>
              <span className="label">Are you an Individual PAN holder?</span>
              <div className="flex gap-6 text-sm">
                {[true, false].map((v) => (
                  <label key={String(v)} className="flex items-center gap-2"><input type="radio" checked={f.is_individual === v} onChange={() => set('is_individual', v)} /> {v ? 'Yes' : 'No'}</label>
                ))}
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block"><span className="label">{f.is_individual ? 'Individual' : 'Organization'} PAN card number *</span>
                <input className="input uppercase" maxLength={10} value={f.pan_number} onChange={(e) => set('pan_number', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="e.g. ABCDE1234F" />
                {f.pan_number && !panOk && <span className="mt-1 block text-xs text-red-500">Enter a valid 10-character PAN.</span>}
                <span className="mt-1 block text-[11px] text-gray-400">PAN will be used to retrieve GSTIN (if available)</span>
              </label>
              <label className="block"><span className="label">GST number</span>
                <input className="input uppercase" maxLength={15} value={f.gst_number} onChange={(e) => set('gst_number', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="15-character GSTIN" />
                {!gstOk && <span className="mt-1 block text-xs text-red-500">Enter a valid 15-character GSTIN.</span>}
              </label>
            </div>
            {!f.gst_number && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <p className="mb-2 font-medium">GST Declaration</p>
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-0.5" checked={f.gst_declaration} onChange={(e) => set('gst_declaration', e.target.checked)} />
                  I have read and accept the GST Declaration – my annual turnover is below the GST registration threshold and I am not required to register.
                </label>
              </div>
            )}
            <label className="block md:w-1/2"><span className="label">State *</span>
              <select className="input" value={f.state} onChange={(e) => set('state', e.target.value)}>
                <option value="">Select or search state…</option>
                {STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </section>

          <section>
            <h2 className="mb-3 font-semibold">Contact Person Details</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="block"><span className="label">Full Name *</span>
                <input className="input" value={f.contact_name} onChange={(e) => set('contact_name', e.target.value)} placeholder="Enter full name" />
              </label>
              <label className="block"><span className="label flex justify-between">Email address * {verified ? <span className="flex items-center gap-1 text-green-600"><CheckCircleFill size={10} /> Verified</span> : f.contact_email.includes('@') && <button type="button" className="text-accent hover:underline" onClick={() => setVerifyOpen(true)}>Verify</button>}</span>
                <input className="input" type="email" value={f.contact_email} onChange={(e) => { set('contact_email', e.target.value); setVerified(false) }} placeholder="Enter email address" />
              </label>
              <label className="block"><span className="label">Mobile Number *</span>
                <input className="input bg-gray-50" inputMode="numeric" value={f.contact_phone} onChange={(e) => set('contact_phone', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="0000000000" />
              </label>
            </div>
          </section>

          <section>
            <h2 className="mb-3 font-semibold">Bank details</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="block"><span className="label">Account holder name *</span><input className="input" value={f.bank_account_name} onChange={(e) => set('bank_account_name', e.target.value)} /></label>
              <label className="block"><span className="label">Account number *</span><input className="input" inputMode="numeric" value={f.bank_account_number} onChange={(e) => set('bank_account_number', e.target.value.replace(/\D/g, '').slice(0, 20))} /></label>
              <label className="block"><span className="label">IFSC *</span><input className="input uppercase" maxLength={11} value={f.bank_ifsc} onChange={(e) => set('bank_ifsc', e.target.value.toUpperCase())} placeholder="e.g. HDFC0001234" /></label>
            </div>
          </section>

          {err && <p className="flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-600"><ExclamationTriangle /> {err}</p>}
          <div className="flex flex-wrap justify-center gap-3 border-t border-gray-100 pt-6">
            <button className="btn-outline min-w-32" disabled={!!busy} onClick={() => save(false)}>{busy === 'save' ? <Spinner className="h-4 w-4" /> : 'Save details'}</button>
            <button className={clsx('btn min-w-32', complete ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-gray-200 text-white')} disabled={!complete || !!busy} onClick={() => save(true)}>
              {busy === 'submit' ? <Spinner className="h-4 w-4" /> : 'Proceed'}
            </button>
          </div>
          {!complete && <p className="-mt-4 text-center text-xs text-gray-400">Fill all required fields and verify the contact email to proceed.</p>}
        </div>
      </div>
      <EmailVerifyModal
        email={f.contact_email}
        open={verifyOpen}
        onClose={() => setVerifyOpen(false)}
        onVerified={(p) => { setVerified(true); setVerifyOpen(false); qc.setQueryData(orgKeys.profile, p) }}
      />
    </div>
  )
}
