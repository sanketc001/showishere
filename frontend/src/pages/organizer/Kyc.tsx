import { useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  CheckCircleFill, CheckLg, ExclamationTriangle, FileEarmarkPlus, FileEarmarkText, InfoCircleFill, PatchCheckFill, Pencil,
  Trash, Upload, XLg,
} from 'react-bootstrap-icons'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import DocPreview from '../../components/DocPreview'
import { Logo, Modal, OtpInput, PageLoader, Spinner } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../lib/toast'
import { orgKeys, useOrgProfile } from './shared'
import type { AgreementBlock, AgreementSignatory, OrgProfile } from './types'

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]

const GST_DECLARATION = [
  'I/We, the Organizer, hereby declare, confirm, and acknowledge that I/We are engaged in providing services through an e-commerce platform and fall within the scope of Section 24(ix) of the Central Goods and Services Tax Act, as applicable under the prevailing GST regime ("GST Laws").',
  'I/We further declare that I/We are not registered under the GST Act, as our annual turnover from the supply of services is below the applicable GST registration threshold of ₹20 Lakhs.',
  'I/We acknowledge and agree that any taxes, duties, levies, or other statutory liabilities, if applicable, in relation to tickets booked through ShowIsHere, including through its platform www.showishere.com, mobile application, or any other sales channel, shall be solely our responsibility and the same shall be duly discharged by us.',
  'I/We hereby confirm that all information and declarations provided by me/us are true, complete, and accurate to the best of my/our knowledge and belief. I/We agree that this declaration shall also be binding upon my/our duly constituted attorney or authorized representative.',
  'If any information or representation provided herein is subsequently found to be false at a later date, inaccurate, incomplete, or misleading, ShowIsHere shall be entitled, subject to applicable laws, to cancel or suspend my/our membership and/or event listing and to withhold any pending payments.',
  'I/We hereby request ShowIsHere to list and promote our event on its platform and agree to indemnify, defend, and hold harmless ShowIsHere, its officers, representatives, affiliates, successors, and assigns from and against any costs, penalties, losses, damages, claims, liabilities, or expenses arising out of or in connection with:',
  '1. Any breach, violation, or non-compliance with the terms of this declaration.\n2. Any act, omission, or circumstance resulting in any information, statement, or representation provided by me/us becoming false, incorrect, or misleading.\n3. Violation or alleged violation of applicable laws, including GST laws.\n4. Any failure to comply with applicable GST registration, reporting, payment, or other statutory obligations.\n5. Any investigation, inquiry, notice, summons, inspection, assessment, proceeding, or action initiated or conducted by any governmental, regulatory, tax, or other competent authority in relation to the foregoing.',
  'I/We further undertake to promptly notify ShowIsHere in writing of any change in the constitution or operations of my/our business entity that may affect the accuracy or validity of the information and declarations provided herein.',
]

type Form = Pick<OrgProfile,
  'name' | 'is_individual' | 'pan_number' | 'gst_number' | 'gst_declaration' | 'state' | 'address' | 'contact_name' |
  'contact_email' | 'contact_phone' | 'bank_account_name' | 'bank_account_type' | 'bank_name' | 'bank_account_number' | 'bank_ifsc'>

type Issues = Partial<Record<keyof Form | 'confirm_account', string>>

// Ordered as the fields appear on the page, so the first key is the one to scroll to.
function step1Issues(f: Form, confirmAcc: string, verified: boolean): Issues {
  const e: Issues = {}
  if (!f.name.trim()) e.name = 'Enter the organization or individual name.'
  if (!PAN_RE.test(f.pan_number)) e.pan_number = f.pan_number ? 'Enter a valid 10-character PAN.' : 'Enter the PAN card number.'
  if (f.gst_number && !GST_RE.test(f.gst_number)) e.gst_number = 'Enter a valid GSTIN, e.g. 12ABCDE1234F1Z5.'
  if (!f.gst_number && !f.gst_declaration) e.gst_declaration = 'Enter a GST number or accept the GST declaration.'
  if (!f.state) e.state = 'Select a state.'
  if (!f.address.trim()) e.address = 'Enter the registered office address.'
  if (!f.contact_name.trim()) e.contact_name = 'Enter the contact person name.'
  if (!verified) e.contact_email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.contact_email) ? 'Click Verify to confirm this email.' : 'Enter a valid email, then verify it.'
  if (!/^\d{10}$/.test(f.contact_phone)) e.contact_phone = 'Enter a 10-digit mobile number.'
  if (!f.bank_account_name.trim()) e.bank_account_name = 'Enter the account holder name.'
  if (!f.bank_account_type) e.bank_account_type = 'Select the account type.'
  if (!f.bank_name.trim()) e.bank_name = 'Select the bank.'
  if (f.bank_account_number.length < 6) e.bank_account_number = 'Enter the account number.'
  if (!confirmAcc || confirmAcc !== f.bank_account_number) e.confirm_account = confirmAcc ? 'Account numbers do not match.' : 'Re-enter the account number.'
  if (!IFSC_RE.test(f.bank_ifsc)) e.bank_ifsc = f.bank_ifsc ? 'Enter a valid IFSC.' : 'Enter the IFSC.'
  return e
}

function FieldError({ msg }: { msg?: string }) {
  return msg ? <span className="mt-1 block text-xs text-red-500">{msg}</span> : null
}

const bad = (msg?: string) => (msg ? 'border-red-400 ring-1 ring-red-200' : '')

const EMPTY: Form = {
  name: '', is_individual: false, pan_number: '', gst_number: '', gst_declaration: false, state: '', address: '',
  contact_name: '', contact_email: '', contact_phone: '', bank_account_name: '', bank_account_type: '', bank_name: '',
  bank_account_number: '', bank_ifsc: '',
}

const STEPS = ['Create profile', 'Upload document', 'Sign Agreement']
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/
/** GSTIN: 2-digit state code, the 10-character PAN, entity number, Z, check character – e.g. 12ABCDE1234F1Z5. */
export const GST_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

/** Banks offered in the "Bank Name" drop-down (no "Other"). */
export const BANKS = [
  'State Bank of India', 'Punjab National Bank', 'Bank of Baroda', 'Canara Bank', 'Union Bank of India', 'Indian Bank',
  'Bank of India', 'Central Bank of India', 'UCO Bank', 'Bank of Maharashtra', 'Indian Overseas Bank', 'Punjab & Sind Bank',
  'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'IndusInd Bank', 'IDFC FIRST Bank', 'Yes Bank', 'Federal Bank',
  'Bandhan Bank', 'RBL Bank', 'South Indian Bank', 'Karnataka Bank', 'City Union Bank', 'DCB Bank', 'CSB Bank', 'Dhanlaxmi Bank',
  'Karur Vysya Bank', 'Tamilnad Mercantile Bank', 'Jammu & Kashmir Bank', 'Nainital Bank', 'IDBI Bank', 'HSBC Bank',
  'Standard Chartered Bank', 'Deutsche Bank', 'DBS Bank', 'Citibank',
]
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/

/** Renders inline **bold** markup from the agreement API. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return (
    <>
      {parts.map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>))}
    </>
  )
}

function fmtSize(n: number) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
}

function nowLabel() {
  return new Date().toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
}

// ---- email verification ------------------------------------------------------------------

export function EmailVerifyModal({ email, open, onClose, onVerified }: { email: string; open: boolean; onClose: () => void; onVerified: (p: OrgProfile) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [left, setLeft] = useState(0)
  const toast = useToast()
  const send = async () => {
    setErr('')
    try {
      const r = await api<{ demo_otp?: string; resend_in?: number }>('/auth/otp/send', { body: { channel: 'email', target: email, purpose: 'verify' } })
      setLeft(r.resend_in || 60)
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

// ---- GST declaration popup -----------------------------------------------------------------

function GstDeclarationModal({ open, onClose, onAccept }: { open: boolean; onClose: () => void; onAccept: () => void }) {
  const [read, setRead] = useState(false)
  const [checked, setChecked] = useState(false)
  useEffect(() => { if (open) { setRead(false); setChecked(false) } }, [open])
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setRead(true)
  }
  return (
    <Modal open={open} onClose={onClose} className="max-w-xl" hideClose>
      <div className="p-5 md:p-7">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">GST Declaration</h3>
          <Logo size="sm" />
        </div>
        <div onScroll={onScroll} className="h-[45vh] space-y-4 overflow-y-auto rounded-md border border-gray-200 px-4 py-3 text-justify text-[13.5px] leading-relaxed text-gray-700">
          {GST_DECLARATION.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
        </div>
        <label className={clsx('mt-4 flex items-start gap-2 border-t border-gray-100 pt-4 text-xs', read ? 'text-gray-700' : 'text-gray-400')}>
          <input type="checkbox" className="mt-0.5" disabled={!read} checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          {read ? 'I have read and accept the GST Declaration.' : 'Please scroll down to read the entire declaration to enable the checkbox.'}
        </label>
        <div className="mt-4 flex justify-center gap-3">
          <button className="btn-outline min-w-28" onClick={onClose}>Cancel</button>
          <button className={clsx('btn min-w-28', checked ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-gray-200 text-white')} disabled={!checked} onClick={onAccept}>Proceed</button>
        </div>
      </div>
    </Modal>
  )
}

// ---- step 1 ---------------------------------------------------------------------------------

function Verified() {
  return <span className="flex items-center gap-1 text-[11px] font-medium text-green-600"><CheckCircleFill size={10} /> Verified</span>
}

function ProfileStep({ f, set, confirmAcc, setConfirmAcc, verified, phoneLocked, onVerify, onGst, errs }: {
  f: Form; set: <K extends keyof Form>(k: K, v: Form[K]) => void; confirmAcc: string; setConfirmAcc: (v: string) => void
  verified: boolean; phoneLocked: boolean; onVerify: () => void; onGst: () => void; errs: Issues
}) {
  const panOk = PAN_RE.test(f.pan_number)
  const gstOk = !f.gst_number || GST_RE.test(f.gst_number)
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Complete your KYC</h1>
        <p className="mt-1 text-[15px] text-muted">We need a few business details before your events can go live and payouts can be processed.</p>
      </div>
      <section className="space-y-5">
        <label className="block" data-field="name"><span className="label">Organization / Individual name *</span>
          <input className={clsx('input', bad(errs.name))} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Bengal Wave Studios" />
          <FieldError msg={errs.name} />
        </label>
        <div>
          <span className="label">Are you an Individual PAN holder?</span>
          <div className="flex gap-8 text-sm">
            {[true, false].map((v) => (
              <label key={String(v)} className="flex items-center gap-2"><input type="radio" checked={f.is_individual === v} onChange={() => set('is_individual', v)} /> {v ? 'Yes' : 'No'}</label>
            ))}
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <label className="block" data-field="pan_number"><span className="label">{f.is_individual ? 'Individual' : 'Organization'} PAN card number *</span>
            <input className={clsx('input uppercase', bad(errs.pan_number))} maxLength={10} value={f.pan_number} onChange={(e) => set('pan_number', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="E.G. ABCDE1234F" />
            {errs.pan_number ? <FieldError msg={errs.pan_number} /> : f.pan_number && !panOk && <FieldError msg="Enter a valid 10-character PAN." />}
          </label>
          {/* With the GST declaration accepted there is no GST number to enter. */}
          {!f.gst_declaration && (
            <label className="block" data-field="gst_number"><span className="label">GST number</span>
              <input className={clsx('input uppercase', bad(errs.gst_number))} maxLength={15} value={f.gst_number} onChange={(e) => set('gst_number', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="E.G. 12ABCDE1234F1Z5" />
              {!gstOk && <span className="mt-1 block text-xs text-red-500">Enter a valid GSTIN, e.g. 12ABCDE1234F1Z5.</span>}
            </label>
          )}
        </div>
        {!f.gst_number && (
          <div data-field="gst_declaration" className={clsx('rounded-lg border p-4 text-[13px] text-amber-800', errs.gst_declaration ? 'border-red-400 bg-red-50' : 'border-amber-200 bg-amber-50')}>
            <p className="mb-2 font-medium">GST Declaration</p>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={f.gst_declaration}
                onChange={(e) => { if (e.target.checked) onGst(); else set('gst_declaration', false) }}
              />
              <span>I have read and accept the <button type="button" className="underline" onClick={onGst}>GST Declaration</button> – my annual turnover is below the GST registration threshold and I am not required to register.</span>
            </label>
            <FieldError msg={errs.gst_declaration} />
          </div>
        )}
        <div className="grid gap-5 md:grid-cols-2">
          <label className="block" data-field="state"><span className="label">State *</span>
            <select className={clsx('input', bad(errs.state))} value={f.state} onChange={(e) => set('state', e.target.value)}>
              <option value="">Select state</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <FieldError msg={errs.state} />
          </label>
        </div>
        <label className="block" data-field="address"><span className="label">Address * <span className="font-normal text-gray-400">(registered office)</span></span>
          <textarea className={clsx('input min-h-20', bad(errs.address))} value={f.address} onChange={(e) => set('address', e.target.value)} placeholder="Building, street, area, city, PIN" />
          <FieldError msg={errs.address} />
        </label>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Contact Person Details</h2>
        <div className="grid gap-5 md:grid-cols-3">
          <label className="block" data-field="contact_name"><span className="label">Full Name *</span>
            <input className={clsx('input', bad(errs.contact_name))} value={f.contact_name} onChange={(e) => set('contact_name', e.target.value)} placeholder="Enter full name" />
            <FieldError msg={errs.contact_name} />
          </label>
          <div data-field="contact_email">
            <span className="label flex items-center justify-between">Email address *
              {verified ? <Verified /> : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.contact_email) && <button type="button" className="text-[11px] font-medium text-accent hover:underline" onClick={onVerify}>Verify</button>}
            </span>
            <input className={clsx('input', verified && 'bg-gray-50 text-gray-600', bad(errs.contact_email))} type="email" readOnly={verified} value={f.contact_email} onChange={(e) => set('contact_email', e.target.value)} placeholder="Enter email address" />
            {errs.contact_email ? <FieldError msg={errs.contact_email} /> : !verified && <span className="mt-1 block text-[11px] text-gray-400">Verify the email to proceed.</span>}
          </div>
          <div data-field="contact_phone">
            <span className="label flex items-center justify-between">Mobile Number * {phoneLocked && <Verified />}</span>
            <input className={clsx('input', phoneLocked && 'bg-gray-50 text-gray-600', bad(errs.contact_phone))} inputMode="numeric" readOnly={phoneLocked} value={f.contact_phone} onChange={(e) => set('contact_phone', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="0000000000" />
            <FieldError msg={errs.contact_phone} />
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Bank details</h2>
        <div className="grid gap-5 md:grid-cols-3">
          <label className="block" data-field="bank_account_name"><span className="label">Account holder name *</span><input className={clsx('input', bad(errs.bank_account_name))} value={f.bank_account_name} onChange={(e) => set('bank_account_name', e.target.value)} /><FieldError msg={errs.bank_account_name} /></label>
          <label className="block" data-field="bank_account_type"><span className="label">Type of account *</span>
            <select className={clsx('input', bad(errs.bank_account_type))} value={f.bank_account_type} onChange={(e) => set('bank_account_type', e.target.value as Form['bank_account_type'])}>
              <option value="">Select</option><option value="savings">Savings</option><option value="current">Current</option>
            </select>
            <FieldError msg={errs.bank_account_type} />
          </label>
          <label className="block" data-field="bank_name"><span className="label">Bank Name *</span>
            <select className={clsx('input', bad(errs.bank_name))} value={f.bank_name} onChange={(e) => set('bank_name', e.target.value)}>
              <option value="">Select bank</option>
              {BANKS.map((b) => <option key={b}>{b}</option>)}
              {f.bank_name && !BANKS.includes(f.bank_name) && <option value={f.bank_name}>{f.bank_name}</option>}
            </select>
            <FieldError msg={errs.bank_name} />
          </label>
          <label className="block" data-field="bank_account_number"><span className="label">Account number *</span><input className={clsx('input', bad(errs.bank_account_number))} inputMode="numeric" value={f.bank_account_number} onChange={(e) => set('bank_account_number', e.target.value.replace(/\D/g, '').slice(0, 20))} /><FieldError msg={errs.bank_account_number} /></label>
          <label className="block" data-field="confirm_account"><span className="label">Confirm Account number *</span>
            <input className={clsx('input', bad(errs.confirm_account))} inputMode="numeric" value={confirmAcc} onChange={(e) => setConfirmAcc(e.target.value.replace(/\D/g, '').slice(0, 20))} onPaste={(e) => e.preventDefault()} />
            {errs.confirm_account ? <FieldError msg={errs.confirm_account} /> : confirmAcc && confirmAcc !== f.bank_account_number && <FieldError msg="Account numbers do not match." />}
          </label>
          <label className="block" data-field="bank_ifsc"><span className="label">IFSC *</span>
            <input className={clsx('input uppercase', bad(errs.bank_ifsc))} maxLength={11} value={f.bank_ifsc} onChange={(e) => set('bank_ifsc', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="e.g. SBIN0001234" />
            {errs.bank_ifsc ? <FieldError msg={errs.bank_ifsc} /> : f.bank_ifsc.length === 11 && !IFSC_RE.test(f.bank_ifsc) && <FieldError msg="Enter a valid IFSC." />}
          </label>
        </div>
      </section>
    </div>
  )
}

// ---- step 2 ----------------------------------------------------------------------------------

function PanExample() {
  return (
    <svg viewBox="0 0 220 130" className="w-full max-w-[220px] rounded-md shadow-sm" aria-hidden="true">
      <defs><linearGradient id="pan" x1="0" x2="1"><stop offset="0" stopColor="#a5c8f0" /><stop offset="1" stopColor="#d9c3ee" /></linearGradient></defs>
      <rect width="220" height="130" rx="8" fill="url(#pan)" />
      <rect x="10" y="10" width="200" height="16" rx="3" fill="#ffffff99" />
      <text x="16" y="22" fontSize="8" fill="#334">INCOME TAX DEPARTMENT · GOVT. OF INDIA</text>
      <rect x="16" y="38" width="90" height="6" rx="2" fill="#ffffffcc" /><rect x="16" y="52" width="70" height="6" rx="2" fill="#ffffffcc" />
      <rect x="16" y="66" width="60" height="6" rx="2" fill="#ffffffcc" />
      <text x="16" y="92" fontSize="10" fontWeight="bold" fill="#223">ABCDE1234F</text>
      <rect x="16" y="104" width="50" height="5" rx="2" fill="#ffffffaa" />
      <rect x="160" y="62" width="44" height="54" rx="3" fill="#ffffff" /><circle cx="182" cy="82" r="9" fill="#8aa" /><rect x="170" y="94" width="24" height="16" rx="6" fill="#8aa" />
    </svg>
  )
}

function ChequeExample() {
  return (
    <svg viewBox="0 0 260 120" className="w-full max-w-[260px] rounded-md shadow-sm" aria-hidden="true">
      <rect width="260" height="120" rx="4" fill="#dfe6f3" />
      <text x="12" y="18" fontSize="9" fontWeight="bold" fill="#2a4a8a">ANY BANK OF INDIA</text>
      <rect x="180" y="10" width="68" height="10" rx="2" fill="#fff" />
      <line x1="12" x2="200" y1="38" y2="38" stroke="#8a9ab8" /><line x1="12" x2="160" y1="54" y2="54" stroke="#8a9ab8" />
      <rect x="185" y="46" width="63" height="14" rx="2" fill="#fff" />
      <path d="M40 66 L230 30" stroke="#3b5ea8" strokeWidth="1.4" /><path d="M50 72 L230 36" stroke="#3b5ea8" strokeWidth="1.4" />
      <text x="105" y="58" fontSize="12" fill="#3b5ea8" fontStyle="italic">CANCELLED</text>
      <rect x="12" y="74" width="120" height="6" rx="2" fill="#b6c2d9" />
      <rect x="80" y="100" width="110" height="10" fill="#111" />
    </svg>
  )
}

type Upload = { name: string; size: number; progress: number; error?: string }

function UploadBox({ title, field, current, example, exampleLabel, onUploaded }: {
  title: ReactNode; field: 'pan_document' | 'cheque_document'; current: string; example: ReactNode; exampleLabel: string
  onUploaded: (p: OrgProfile) => void
}) {
  const [up, setUp] = useState<Upload | null>(null)
  const [drag, setDrag] = useState(false)
  const [viewing, setViewing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const upload = async (file?: File | null) => {
    if (!file) return
    if (!/\.(jpe?g|pdf)$/i.test(file.name)) { setUp({ name: file.name, size: file.size, progress: 0, error: 'Upload a .jpg or .pdf file only.' }); return }
    if (file.size > 2 * 1024 * 1024) { setUp({ name: file.name, size: file.size, progress: 0, error: 'File size should not be greater than 2 MB.' }); return }
    setUp({ name: file.name, size: file.size, progress: 5 })
    const timer = setInterval(() => setUp((u) => (u && u.progress < 90 ? { ...u, progress: u.progress + 7 } : u)), 120)
    try {
      const fd = new FormData()
      fd.append(field, file)
      const p = await api<OrgProfile>('/org/kyc/documents', { body: fd })
      setUp({ name: file.name, size: file.size, progress: 100 })
      onUploaded(p)
    } catch (e) {
      setUp({ name: file.name, size: file.size, progress: 0, error: (e as Error).message })
      toast((e as Error).message, 'error')
    } finally { clearInterval(timer) }
  }
  const remove = async () => {
    try {
      const p = await api<OrgProfile>(`/org/kyc/documents?field=${field}`, { method: 'DELETE' })
      setUp(null); onUploaded(p)
    } catch (e) { toast((e as Error).message, 'error') }
  }
  const fileName = up?.name || (current ? decodeURIComponent(current.split('/').pop() || 'document') : '')
  const isPdf = /\.pdf/i.test(fileName)
  return (
    <div className="grid gap-6 border-b border-gray-100 py-8 last:border-0 lg:grid-cols-[1fr_auto_minmax(300px,380px)]">
      <div>
        <h2 className="mb-5 text-lg font-semibold text-[#0b2a6b]">{title}</h2>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files?.[0]) }}
          className={clsx('flex flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed px-4 py-8 text-center transition', drag ? 'border-accent bg-tint' : 'border-gray-300 bg-gray-50/50')}
        >
          <FileEarmarkPlus size={40} className="text-accent" />
          <p className="text-sm text-gray-500">Drag and drop or <button type="button" className="font-medium text-accent underline" onClick={() => input.current?.click()}>browse</button> your files</p>
          <input ref={input} type="file" accept=".jpg,.jpeg,.pdf,image/jpeg,application/pdf" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        {(up || current) && (
          <div className="mt-5 flex items-center gap-3">
            <span className="relative grid h-12 w-10 shrink-0 place-items-end rounded border border-gray-300 bg-white pb-1 text-[9px] font-semibold text-gray-500">
              <FileEarmarkText className="absolute left-1/2 top-1.5 -translate-x-1/2 text-gray-400" size={16} />{isPdf ? 'PDF' : 'JPG'}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm text-gray-800">{fileName}</p>
                {current && !up?.error && (up?.progress ?? 100) >= 100 && (
                  <span className="flex shrink-0 items-center gap-2">
                    <button type="button" onClick={() => setViewing(true)} className="text-xs text-accent hover:underline">View</button>
                    <button type="button" onClick={remove} className="text-gray-400 hover:text-red-500" aria-label="Remove file"><Trash size={13} /></button>
                  </span>
                )}
              </div>
              {up?.error ? <p className="mt-1 text-xs text-red-600">{up.error}</p> : (
                <>
                  <div className="mt-1.5 h-1 rounded-full bg-gray-200"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${up?.progress ?? 100}%` }} /></div>
                  <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                    <span>{up ? (up.progress < 100 ? `${fmtSize((up.size * up.progress) / 100)} of ${fmtSize(up.size)}` : fmtSize(up.size)) : 'Uploaded'}</span>
                    <span className={clsx((up?.progress ?? 100) < 100 ? 'text-accent' : 'text-green-600')}>{(up?.progress ?? 100) < 100 ? `Uploading… ${up?.progress}%` : 'Uploaded'}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <DocPreview url={viewing ? current : null} title={typeof title === 'string' ? title : 'Uploaded document'} fileName={fileName} onClose={() => setViewing(false)} />
      <span className="hidden w-px bg-gray-200 lg:block" />
      <div className="rounded-xl bg-gradient-to-br from-[#eef4fd] to-[#f7f9fd] p-5">
        <p className="mb-3 text-sm font-semibold text-[#0b2a6b]">Please make sure that:</p>
        <p className="mb-2 flex items-start gap-2 text-[13px] text-gray-700"><CheckCircleFill className="mt-0.5 shrink-0 text-accent" /> Upload a clear image in .jpg or .pdf format only.</p>
        <p className="mb-4 flex items-start gap-2 text-[13px] text-gray-700"><CheckCircleFill className="mt-0.5 shrink-0 text-accent" /> File size should not be greater than 2mb.</p>
        <div className="flex justify-center">{example}</div>
        <p className="mt-3 flex justify-center"><span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] text-accent"><InfoCircleFill /> {exampleLabel}</span></p>
      </div>
    </div>
  )
}

// ---- step 3 ----------------------------------------------------------------------------------

function AgreementDoc({ blocks, signatory, signatureSlot }: { blocks: AgreementBlock[]; signatory: AgreementSignatory; signatureSlot: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl text-justify text-[14px] leading-[1.75] text-gray-800">
      {blocks.map((b, i) => {
        if (b.type === 'title') return <h2 key={i} className="mb-6 mt-10 text-center text-[15px] font-semibold tracking-wide text-gray-900 first:mt-2">{b.text}</h2>
        if (b.type === 'h') return <h3 key={i} className="mb-2 mt-6 font-semibold text-gray-900">{b.text}</h3>
        if (b.type === 'p') return <p key={i} className="mb-4 whitespace-pre-line"><Rich text={b.text} /></p>
        if (b.type === 'list') return <div key={i} className="mb-4 space-y-2 pl-3">{b.items.map((t, k) => <p key={k}><Rich text={t} /></p>)}</div>
        if (b.type === 'table') {
          return (
            <div key={i} className="mb-5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-[12px] leading-snug">
                <thead><tr>{b.head.map((h) => <th key={h} className="border border-gray-300 bg-tint px-2 py-1.5 font-semibold">{h}</th>)}</tr></thead>
                <tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className="border border-gray-300 px-2 py-1.5 align-top">{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )
        }
        return (
          <div key={i} className="mt-8 text-left">
            <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
              <div className="text-[13px]">
                <p className="font-semibold">For {signatory.for}</p>
                <p className="font-semibold">Executed on behalf of the Event Organizer by its Authorized Signatory:</p>
                <p className="mt-1"><span className="font-semibold">Signatory email:</span> {signatory.email}</p>
                <p><span className="font-semibold">Signed at:</span> {signatory.signed_at}</p>
                <p><span className="font-semibold">Signed with IP:</span> {signatory.ip}</p>
              </div>
              <div className="shrink-0">{signatureSlot}</div>
            </div>
            <div className="mt-8 border-t border-gray-400 pt-3 text-[13px]">
              <p className="font-semibold uppercase">{signatory.sih_name}</p>
              <p><span className="font-semibold">Registered Address:</span> {signatory.sih_address}</p>
            </div>
          </div>
        )
      })}
    </article>
  )
}

function SignaturePad({ open, name, onClose, onSubmit }: { open: boolean; name: string; onClose: () => void; onSubmit: (dataUrl: string) => Promise<void> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [mode, setMode] = useState<'draw' | 'upload'>('draw')
  const [hasInk, setHasInk] = useState(false)
  const [uploaded, setUploaded] = useState('')
  const [busy, setBusy] = useState(false)
  const [when] = useState(nowLabel)

  const clear = useCallback(() => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    setHasInk(false)
  }, [])
  useEffect(() => { if (open) { setUploaded(''); setMode('draw'); setTimeout(clear, 0) } }, [open, clear])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * e.currentTarget.width) / r.width, y: ((e.clientY - r.top) * e.currentTarget.height) / r.height }
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawing.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    const ctx = e.currentTarget.getContext('2d')!
    const p = pos(e)
    ctx.beginPath(); ctx.moveTo(p.x, p.y)
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const ctx = e.currentTarget.getContext('2d')!
    const p = pos(e)
    ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1a2b6b'
    ctx.lineTo(p.x, p.y); ctx.stroke()
    setHasInk(true)
  }
  const pick = (file?: File | null) => {
    if (!file || !file.type.startsWith('image/')) return
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 600 / img.width)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      setUploaded(c.toDataURL('image/png'))
      URL.revokeObjectURL(img.src)
    }
    img.src = URL.createObjectURL(file)
  }
  const ready = mode === 'draw' ? hasInk : !!uploaded
  const submit = async () => {
    const data = mode === 'draw' ? canvas.current!.toDataURL('image/png') : uploaded
    setBusy(true)
    try { await onSubmit(data) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} className="max-w-md">
      <div className="p-5">
        <h3 className="border-b border-gray-100 pb-3 font-semibold">Sign the agreement</h3>
        <div className="mt-3 text-xs text-gray-600">
          <p><span className="font-semibold">Name:</span> {name || '—'}</p>
          <p><span className="font-semibold">Date:</span> {when}</p>
        </div>
        <div className="mt-3 flex gap-2 text-xs">
          {(['draw', 'upload'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={clsx('rounded-full px-3 py-1', mode === m ? 'bg-accent text-white' : 'bg-gray-100 text-gray-600')}>{m === 'draw' ? 'Draw' : 'Upload'}</button>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-gray-500">{mode === 'draw' ? 'Please draw your signature below' : 'Upload an image of your signature'}</p>
        {mode === 'draw' ? (
          <canvas
            ref={canvas}
            width={600}
            height={220}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={() => { drawing.current = false }}
            onPointerLeave={() => { drawing.current = false }}
            className="mt-2 h-40 w-full touch-none rounded-md border border-dashed border-gray-300 bg-white"
          />
        ) : (
          <label className="mt-2 flex h-40 cursor-pointer items-center justify-center rounded-md border border-dashed border-gray-300 bg-gray-50">
            {uploaded ? <img src={uploaded} alt="Signature preview" className="max-h-36 max-w-full object-contain" /> : <span className="flex items-center gap-2 text-sm text-gray-500"><Upload /> Choose image</span>}
            <input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        )}
        <div className="mt-2 flex items-center justify-between text-xs">
          <button className="flex items-center gap-1 text-accent" onClick={() => (mode === 'draw' ? clear() : setUploaded(''))}><Pencil size={11} /> Clear</button>
        </div>
        <button className={clsx('btn mt-4 w-full', ready ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-gray-200 text-white')} disabled={!ready || busy} onClick={submit}>
          {busy ? <Spinner className="h-4 w-4" /> : 'Submit Signature'}
        </button>
      </div>
    </Modal>
  )
}

// ---- page -------------------------------------------------------------------------------------

function Stepper({ step, compact }: { step: number; compact?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-3 text-sm">
      {STEPS.map((s, i) => {
        const n = i + 1
        if (compact && n !== step) return null
        const done = n < step
        return (
          <Fragment key={s}>
            <span className="flex items-center gap-2 whitespace-nowrap">
              <span className={clsx('grid h-7 w-7 place-items-center rounded-full text-xs font-semibold', done ? 'bg-gray-200 text-gray-500' : n === step ? 'bg-accent text-white' : 'bg-gray-100 text-gray-500')}>
                {done ? <CheckLg size={13} /> : n}
              </span>
              <span className={n === step ? 'font-medium text-accent' : 'text-gray-500'}>{s}</span>
            </span>
            {!compact && i < STEPS.length - 1 && <span className="h-px w-10 bg-gray-300" />}
          </Fragment>
        )
      })}
    </div>
  )
}

export default function Kyc() {
  const { data: profile, isLoading } = useOrgProfile()
  const { user, reload } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const [f, setF] = useState<Form>(EMPTY)
  const [confirmAcc, setConfirmAcc] = useState('')
  const [step, setStep] = useState(1)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [gstOpen, setGstOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [doneOpen, setDoneOpen] = useState(false)
  const [readToEnd, setReadToEnd] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [busy, setBusy] = useState<'' | 'save' | 'next' | 'submit'>('')
  const [err, setErr] = useState('')
  const [showErrs, setShowErrs] = useState(false)
  const [ip, setIp] = useState('')
  const inited = useRef(false)
  const main = useRef<HTMLElement>(null)

  const agreement = useQuery({
    queryKey: ['org', 'kyc', 'agreement', profile?.signature ? 1 : 0, profile?.agreement_signed_at],
    queryFn: () => api<{ blocks: AgreementBlock[]; signatory: AgreementSignatory }>('/org/kyc/agreement'),
    enabled: step === 3,
  })

  useEffect(() => {
    if (!profile || inited.current) return
    inited.current = true
    setF({
      name: profile.name, is_individual: profile.is_individual, pan_number: profile.pan_number, gst_number: profile.gst_number,
      gst_declaration: profile.gst_declaration, state: profile.state, address: profile.address, contact_name: profile.contact_name,
      contact_email: profile.contact_email || user?.email || '', contact_phone: profile.contact_phone || user?.phone || '',
      bank_account_name: profile.bank_account_name, bank_account_type: profile.bank_account_type || '', bank_name: profile.bank_name,
      bank_account_number: profile.bank_account_number, bank_ifsc: profile.bank_ifsc,
    })
    setConfirmAcc(profile.bank_account_number)
    setStep(Math.min(3, Math.max(1, profile.kyc_step || 1)))
  }, [profile, user])

  useEffect(() => {
    if (step !== 3 || ip) return
    fetch('https://api.ipify.org?format=json').then((r) => r.json()).then((d) => setIp(d.ip || '')).catch(() => {})
  }, [step, ip])

  useEffect(() => { main.current?.scrollTo(0, 0); setScrolled(false); setReadToEnd(false) }, [step])

  if (isLoading || !profile) return <div className="min-h-screen"><PageLoader /></div>
  if ((profile.kyc_status === 'pending' || profile.kyc_status === 'approved') && !doneOpen) return <Navigate to="/organizer/profile" replace />

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))
  const verified = profile.contact_email_verified
  const phoneLocked = !!(user?.phone && profile.phone_verified)
  const issues = step1Issues(f, confirmAcc, verified)
  const step1Done = Object.keys(issues).length === 0
  const step2Done = !!(profile.pan_document && profile.cheque_document)
  const signed = !!profile.signature

  const setProfile = (p: OrgProfile) => qc.setQueryData(orgKeys.profile, p)

  const saveDetails = async (next: boolean) => {
    setBusy(next ? 'next' : 'save'); setErr('')
    try {
      const body: Record<string, unknown> = { ...f }
      if (verified) delete body.contact_email
      if (next) body.kyc_step = 2
      const p = await api<OrgProfile>('/org/profile', { method: 'PATCH', body })
      setProfile(p)
      if (next) setStep(2); else toast('Details saved')
    } catch (e) { setErr((e as Error).message) } finally { setBusy('') }
  }
  // Scroll the first flagged field into view and put the cursor in it.
  const jumpTo = (key: string) => {
    requestAnimationFrame(() => {
      const el = main.current?.querySelector<HTMLElement>(`[data-field="${key}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.querySelector<HTMLElement>('input:not([type=radio]):not([type=checkbox]):not([readonly]), select, textarea')?.focus({ preventScroll: true })
    })
  }
  const proceed1 = () => {
    if (step1Done) { setShowErrs(false); saveDetails(true); return }
    setShowErrs(true)
    const n = Object.keys(issues).length
    toast(n === 1 ? Object.values(issues)[0]! : `Please complete ${n} highlighted fields.`, 'error')
    jumpTo(Object.keys(issues)[0])
  }
  const proceed2 = () => {
    if (step2Done) { toStep3(); return }
    const missing = !profile.pan_document ? 'pan_document' : 'cheque_document'
    toast(missing === 'pan_document' ? 'Upload your PAN card to continue.' : 'Upload a cancelled cheque or passbook page to continue.', 'error')
    jumpTo(missing)
  }
  const proceed3 = () => {
    if (signed) { setReviewOpen(true); return }
    toast('Scroll to the end of the agreement and create your signature first.', 'error')
    main.current?.scrollTo({ top: main.current.scrollHeight, behavior: 'smooth' })
  }
  const toStep3 = async () => {
    setBusy('next'); setErr('')
    try { setProfile(await api<OrgProfile>('/org/profile', { method: 'PATCH', body: { kyc_step: 3 } })); setStep(3) } catch (e) { setErr((e as Error).message) } finally { setBusy('') }
  }
  const sign = async (signature: string) => {
    try {
      setProfile(await api<OrgProfile>('/org/kyc/sign', { body: { signature, client_ip: ip } }))
      setSignOpen(false)
      toast('Signature added')
    } catch (e) { toast((e as Error).message, 'error') }
  }
  const unsign = async () => {
    try { setProfile(await api<OrgProfile>('/org/kyc/sign', { method: 'DELETE' })) } catch (e) { toast((e as Error).message, 'error') }
  }
  const submit = async () => {
    setBusy('submit'); setErr('')
    try {
      setProfile(await api<OrgProfile>('/org/kyc', { method: 'POST', body: {} }))
      setReviewOpen(false)
      setDoneOpen(true)
      reload()
    } catch (e) { setErr((e as Error).message); setReviewOpen(false) } finally { setBusy('') }
  }

  const onScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.currentTarget
    setScrolled(el.scrollTop > 4)
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) setReadToEnd(true)
  }

  const primary = (label: string, enabled: boolean, onClick: () => void, spinning = false) => (
    <button className={clsx('btn min-w-32 flex-1 py-2.5 md:flex-none', enabled ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-accent/50 text-white hover:bg-accent/60')} disabled={!!busy} onClick={onClick}>
      {spinning ? <Spinner className="h-4 w-4" /> : label}
    </button>
  )
  const secondary = (label: ReactNode, onClick: () => void, spinning = false) => (
    <button className="btn-outline min-w-32 flex-1 py-2.5 md:flex-none" disabled={!!busy} onClick={onClick}>{spinning ? <Spinner className="h-4 w-4" /> : label}</button>
  )

  const signatureBox = (sig: AgreementSignatory | undefined, readOnly = false) => (
    <div className="flex flex-col items-center gap-1.5">
      {signed ? (
        <div className="flex h-20 w-52 items-center justify-center border border-gray-400 bg-white p-1">
          <img src={profile.signature} alt="Your signature" className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <button className={clsx('btn w-52 py-2 text-sm', readToEnd ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-accent/40 text-white')} disabled={!readToEnd} onClick={() => setSignOpen(true)} title={readToEnd ? '' : 'Read the agreement to the end first'}>
          Create your signature
        </button>
      )}
      <div className="flex items-center gap-3 text-xs text-gray-600">
        Signature
        {signed && !readOnly && <button className="rounded bg-accent px-2 py-0.5 text-[10px] text-white hover:bg-accent-dark" onClick={unsign}>Delete Signature</button>}
      </div>
      {!signed && sig && !readToEnd && <p className="text-[10px] text-gray-400">Scroll to the end to sign</p>}
    </div>
  )

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#f6f8fc]">
      <header className="z-20 shrink-0 border-b border-gray-200 bg-white">
        <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
          <Link to="/" aria-label="ShowIsHere home" className="shrink-0"><Logo /></Link>
          <div className="hidden lg:block"><Stepper step={step} /></div>
          <Link to="/organizer" className="shrink-0 text-[15px] text-accent hover:underline">Skip for now</Link>
        </div>
        {step === 1 && !scrolled && (
          <div className="bg-[#1d4693] px-4 py-2 text-center text-xs text-white/90 md:text-[13px]">Fill all required fields and verify the contact email to proceed.</div>
        )}
      </header>

      <main ref={main} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
        <div className="py-5 lg:hidden"><Stepper step={step} compact /></div>
        {(profile.kyc_status === 'rejected' || profile.kyc_status === 'resubmit') && (
          <div className="mx-auto mt-4 max-w-3xl px-4">
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <ExclamationTriangle className="mt-0.5 shrink-0" />
              {profile.kyc_status === 'rejected' ? 'Your KYC was rejected.' : 'Our team asked for a few changes.'} {profile.kyc_note}
            </p>
          </div>
        )}
        {step === 1 && (
          <div className="mx-auto max-w-3xl px-4 pb-10 lg:pt-8">
            <div className="rounded-2xl bg-white p-6 shadow-sm md:p-10">
              <ProfileStep f={f} set={set} confirmAcc={confirmAcc} setConfirmAcc={setConfirmAcc} verified={verified} phoneLocked={phoneLocked} onVerify={() => setVerifyOpen(true)} onGst={() => setGstOpen(true)} errs={showErrs ? issues : {}} />
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="mx-auto max-w-6xl bg-white px-5 py-4 md:px-14">
            <div data-field="pan_document"><UploadBox
              title={<>Upload PAN card {profile.pan_number && `(${profile.pan_number})`}</>}
              field="pan_document" current={profile.pan_document} example={<PanExample />} exampleLabel="Example of PAN card" onUploaded={setProfile}
            /></div>
            <div data-field="cheque_document"><UploadBox
              title="Upload Cancelled cheque / passbook front page"
              field="cheque_document" current={profile.cheque_document} example={<ChequeExample />} exampleLabel="Example of Cancelled cheque" onUploaded={setProfile}
            /></div>
          </div>
        )}
        {step === 3 && (
          <div className="mx-auto max-w-6xl bg-white px-5 py-10 md:px-20">
            {agreement.isLoading || !agreement.data ? <PageLoader label="Preparing your agreement…" /> : (
              <AgreementDoc blocks={agreement.data.blocks} signatory={{ ...agreement.data.signatory, signed_at: signed ? agreement.data.signatory.signed_at : '', ip: signed ? agreement.data.signatory.ip : '' }} signatureSlot={signatureBox(agreement.data.signatory)} />
            )}
          </div>
        )}
        {err && (
          <div className="mx-auto max-w-3xl px-4 pb-6">
            <p className="flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-600"><ExclamationTriangle /> {err}</p>
          </div>
        )}
      </main>

      <footer className="z-20 flex shrink-0 justify-center gap-3 border-t border-gray-200 bg-white px-4 py-3">
        {step === 1 && (<>
          {secondary('Save details', () => saveDetails(false), busy === 'save')}
          {primary('Proceed', step1Done, proceed1, busy === 'next')}
        </>)}
        {step === 2 && (<>
          {secondary('Back', () => setStep(1))}
          {primary('Proceed', step2Done, proceed2, busy === 'next')}
        </>)}
        {step === 3 && (<>
          {secondary('Back', () => setStep(2))}
          {primary('Sign Agreement', signed, proceed3)}
        </>)}
      </footer>

      <EmailVerifyModal email={f.contact_email} open={verifyOpen} onClose={() => setVerifyOpen(false)} onVerified={(p) => { setVerifyOpen(false); setProfile(p) }} />
      <GstDeclarationModal open={gstOpen} onClose={() => setGstOpen(false)} onAccept={() => { set('gst_declaration', true); setGstOpen(false) }} />
      <SignaturePad open={signOpen} name={f.contact_name} onClose={() => setSignOpen(false)} onSubmit={sign} />

      <Modal open={reviewOpen} onClose={() => setReviewOpen(false)} className="max-w-6xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-6 py-4">
          <h3 className="font-semibold">Signed agreement</h3>
          <button onClick={() => setReviewOpen(false)} aria-label="Close" className="text-gray-500"><XLg /></button>
        </div>
        <div className="px-6 py-6 md:px-12">
          {agreement.data && <AgreementDoc blocks={agreement.data.blocks} signatory={agreement.data.signatory} signatureSlot={signatureBox(agreement.data.signatory, true)} />}
        </div>
        <div className="sticky bottom-0 flex justify-center gap-3 border-t border-gray-100 bg-white px-6 py-4">
          <button className="btn-outline min-w-32" onClick={() => setReviewOpen(false)}>Back</button>
          <button className="btn min-w-32 bg-accent text-white hover:bg-accent-dark" disabled={busy === 'submit'} onClick={submit}>{busy === 'submit' ? <Spinner className="h-4 w-4" /> : 'Submit'}</button>
        </div>
      </Modal>

      <Modal open={doneOpen} onClose={() => navigate('/organizer/profile', { replace: true })} className="max-w-md" hideClose>
        <div className="p-8 text-center">
          <PatchCheckFill size={48} className="mx-auto text-green-500" />
          <h3 className="mt-4 text-lg font-semibold">KYC Submitted Successfully!</h3>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">Your KYC details and documents have been submitted successfully. Once your KYC is verified at our end, you will receive an email notification.</p>
          <button className="btn-accent mt-6 min-w-32" onClick={() => navigate('/organizer/profile', { replace: true })}>Go to profile</button>
        </div>
      </Modal>
    </div>
  )
}
