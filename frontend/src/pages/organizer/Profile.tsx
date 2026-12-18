import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Download, ExclamationCircle, Eye, EyeSlash, FileEarmarkText, GearFill, PatchCheckFill, PersonLinesFill, ShieldCheck, XLg } from 'react-bootstrap-icons'
import { Navigate } from 'react-router-dom'
import DocPreview from '../../components/DocPreview'
import { Avatar, ErrorState, PageLoader, Spinner } from '../../components/ui'
import { api, download } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../lib/toast'
import { STATES } from './Kyc'
import { orgKeys, Panel, useOrgProfile } from './shared'
import type { OrgProfile } from './types'

type Tab = 'personal' | 'kyc' | 'setting'
const KYC_LABEL: Record<string, { text: string; cls: string }> = {
  approved: { text: 'KYC Verified', cls: 'bg-green-50 text-green-600' },
  pending: { text: 'KYC In progress', cls: 'bg-amber-50 text-amber-600' },
  rejected: { text: 'KYC Rejected', cls: 'bg-red-50 text-red-600' },
  not_submitted: { text: 'KYC Pending', cls: 'bg-gray-100 text-gray-600' },
  resubmit: { text: 'KYC Changes requested', cls: 'bg-red-50 text-red-600' },
}

const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-gray-400">{label}</p>
      <p className="mt-0.5 break-words text-sm text-gray-800">{value || 'N/A'}</p>
    </div>
  )
}

function PasswordSetting() {
  const { user, reload } = useAuth()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try {
      await api('/auth/set-password', { body: { password: pw } })
      toast('Password updated. You can now sign in with mobile & password.')
      setPw(''); setPw2(''); reload()
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  return (
    <div className="max-w-md space-y-4">
      <div>
        <h3 className="font-semibold">{user?.has_password ? 'Change password' : 'Set a password'}</h3>
        <p className="mt-1 text-xs text-gray-500">Use your mobile number ({user?.phone || '—'}) and this password to sign in without OTP.</p>
      </div>
      <label className="block"><span className="label">New password</span>
        <div className="flex items-center rounded-md border border-line focus-within:border-accent">
          <input className="w-full px-3 py-2.5 text-sm outline-none" type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="px-3 text-gray-500" onClick={() => setShow(!show)} aria-label="Toggle password visibility">{show ? <Eye /> : <EyeSlash />}</button>
        </div>
      </label>
      <label className="block"><span className="label">Confirm password</span><input className="input" type={show ? 'text' : 'password'} value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
      {pw2 && pw !== pw2 && <p className="text-xs text-red-500">Passwords do not match.</p>}
      <button className="btn-accent" disabled={pw.length < 6 || pw !== pw2 || busy} onClick={submit}>{busy ? <Spinner className="h-4 w-4" /> : 'Save password'}</button>
    </div>
  )
}

function EditForm({ profile, onDone }: { profile: OrgProfile; onDone: () => void }) {
  const [f, setF] = useState({
    name: profile.name, website: profile.website, address: profile.address, state: profile.state, city: profile.city,
    about: profile.about, facebook: profile.facebook, twitter: profile.twitter, linkedin: profile.linkedin, instagram: profile.instagram,
  })
  const [logo, setLogo] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const toast = useToast()
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))
  const save = async () => {
    setBusy(true)
    try {
      const fd = new FormData()
      Object.entries(f).forEach(([k, v]) => fd.append(k, v || ''))
      if (logo) fd.append('logo', logo)
      const p = await api<OrgProfile>('/org/profile', { method: 'PATCH', body: fd })
      qc.setQueryData(orgKeys.profile, p)
      toast('Profile updated')
      onDone()
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  const input = (k: keyof typeof f, label: string, type = 'text') => (
    <label className="block"><span className="label">{label}</span><input className="input" type={type} value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder={type === 'url' ? 'https://' : ''} /></label>
  )
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <Avatar src={logo ? URL.createObjectURL(logo) : profile.logo} name={f.name} size={72} />
        <label className="btn-outline cursor-pointer text-xs">Change logo<input type="file" accept="image/*" hidden onChange={(e) => setLogo(e.target.files?.[0] || null)} /></label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {input('name', 'Organization Name')}
        {input('website', 'Website URL', 'url')}
        {input('address', 'Address')}
        <label className="block"><span className="label">State</span>
          <select className="input" value={f.state} onChange={(e) => set('state', e.target.value)}><option value="">Select state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        {input('city', 'City')}
      </div>
      <label className="block"><span className="label">About</span><textarea className="input min-h-24" value={f.about} onChange={(e) => set('about', e.target.value)} /></label>
      <div className="grid gap-4 md:grid-cols-2">
        {input('instagram', 'Instagram', 'url')}
        {input('facebook', 'Facebook', 'url')}
        {input('twitter', 'X / Twitter', 'url')}
        {input('linkedin', 'LinkedIn', 'url')}
      </div>
      <div className="flex justify-end gap-3">
        <button className="btn-ghost" onClick={onDone}>Cancel</button>
        <button className="btn-accent" disabled={busy || !f.name.trim()} onClick={save}>{busy ? <Spinner className="h-4 w-4" /> : 'Save Change'}</button>
      </div>
    </div>
  )
}

export default function Profile() {
  const { data: p, isLoading, error, refetch } = useOrgProfile()
  const [tab, setTab] = useState<Tab>('personal')
  const [doc, setDoc] = useState<{ url: string; title: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [banner, setBanner] = useState(true)
  const toast = useToast()
  if (isLoading) return <PageLoader />
  if (error || !p) return <ErrorState message={(error as Error)?.message || 'Could not load profile'} onRetry={refetch} />
  // New organizers must submit KYC before they can open their profile.
  if (p.kyc_status === 'not_submitted' || p.kyc_status === 'resubmit' || p.kyc_status === 'rejected') return <Navigate to="/organizer/kyc" replace />
  const kyc = KYC_LABEL[p.kyc_status] || KYC_LABEL.not_submitted
  const pdf = async () => {
    try { await download('/org/kyc/agreement.pdf', 'ShowIsHere-Agreement.pdf') } catch (e) { toast((e as Error).message, 'error') }
  }
  const nav: [Tab, string, React.ReactNode][] = [['personal', 'Personal Details', <PersonLinesFill key="p" />], ['kyc', 'KYC Details', <ShieldCheck key="k" />], ['setting', 'Setting', <GearFill key="s" />]]
  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <div>
        <h1 className="text-xl font-semibold">Profile</h1>
        <p className="text-[11px] text-gray-400">Active since {fmtDate(p.kyc_approved_at || p.member_since)}</p>
        <nav className="mt-5 flex gap-1 overflow-x-auto lg:flex-col">
          {nav.map(([v, l, icon]) => (
            <button key={v} onClick={() => { setTab(v); setEditing(false) }} className={`flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm ${tab === v ? 'bg-tint font-medium text-accent' : 'text-gray-600 hover:bg-gray-50'}`}>{icon}{l}</button>
          ))}
        </nav>
      </div>
      <Panel className="p-5 md:p-8">
        {tab === 'personal' && (editing ? <EditForm profile={p} onDone={() => setEditing(false)} /> : (
          <div>
            <div className="flex flex-wrap items-start gap-5">
              <Avatar src={p.logo} name={p.name} size={80} />
              <div className="flex-1">
                <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                  {p.name || 'Organization Name'}
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${kyc.cls}`}>{p.kyc_status === 'approved' ? <PatchCheckFill /> : <ExclamationCircle />}{kyc.text}</span>
                </h2>
                <p className="text-xs text-gray-500">{p.email || p.contact_email || 'No email'} • {p.phone || 'No mobile'}</p>
              </div>
              <button className="btn-accent px-5 py-1.5 text-xs" onClick={() => setEditing(true)}>Edit</button>
            </div>
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              <Info label="Website" value={p.website} />
              <Info label="Address" value={p.address} />
              <Info label="State" value={p.state} />
              <Info label="City" value={p.city} />
              <div className="sm:col-span-2"><Info label="About" value={p.about} /></div>
              <Info label="Instagram" value={p.instagram} />
              <Info label="Facebook" value={p.facebook} />
              <Info label="X / Twitter" value={p.twitter} />
              <Info label="LinkedIn" value={p.linkedin} />
            </div>
          </div>
        ))}
        {tab === 'kyc' && (
          <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">KYC Details</h2>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${kyc.cls}`}>{kyc.text}</span>
            </div>
            {p.kyc_note && <p className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-600">{p.kyc_note}</p>}
            <div className="mb-6 grid gap-6 rounded-lg bg-gray-50 p-4 sm:grid-cols-3">
              <Info label="Submitted on" value={fmtDate(p.kyc_submitted_at)} />
              <Info label="Approved on" value={fmtDate(p.kyc_approved_at)} />
              <Info label={p.kyc_expired ? 'Expired on' : 'Valid until (11 months)'} value={fmtDate(p.kyc_valid_until)} />
            </div>
            <div className="grid gap-6 sm:grid-cols-3">
              <Info label="Organisation / Individual name" value={p.name} />
              <Info label="PAN holder type" value={p.is_individual ? 'Individual' : 'Organization'} />
              <Info label="PAN number" value={p.pan_number ? `${p.pan_number.slice(0, 3)}••••${p.pan_number.slice(-3)}` : ''} />
              <Info label="GST number" value={p.gst_number || (p.gst_declaration ? 'Not registered – GST declaration accepted' : '')} />
              <Info label="State" value={p.state} />
              <Info label="Registered address" value={p.address} />
              <Info label="Contact person" value={p.contact_name} />
              <Info label="Contact email" value={p.contact_email ? `${p.contact_email}${p.contact_email_verified ? ' ✓' : ''}` : ''} />
              <Info label="Contact mobile" value={p.contact_phone} />
              <Info label="Account holder" value={p.bank_account_name} />
              <Info label="Bank" value={[p.bank_name, p.bank_account_type && (p.bank_account_type === 'savings' ? 'Savings' : 'Current')].filter(Boolean).join(' · ')} />
              <Info label="Account number" value={p.bank_account_number ? `••••${p.bank_account_number.slice(-4)}` : ''} />
              <Info label="IFSC" value={p.bank_ifsc} />
            </div>
            <h3 className="mb-3 mt-8 text-sm font-semibold">Documents</h3>
            <div className="flex flex-wrap gap-3">
              {p.pan_document && <button type="button" onClick={() => setDoc({ url: p.pan_document, title: 'PAN card' })} className="btn-outline text-xs"><FileEarmarkText /> PAN card</button>}
              {p.cheque_document && <button type="button" onClick={() => setDoc({ url: p.cheque_document, title: 'Cancelled cheque / passbook' })} className="btn-outline text-xs"><FileEarmarkText /> Cancelled cheque / passbook</button>}
              {p.signature && <button onClick={pdf} className="btn-outline text-xs"><Download /> Signed agreement (PDF)</button>}
            </div>
            <DocPreview url={doc?.url || null} title={doc?.title || ''} onClose={() => setDoc(null)} />
            {p.agreement_signed_at && <p className="mt-3 text-[11px] text-gray-400">Agreement signed {new Date(p.agreement_signed_at).toLocaleString('en-GB')} from IP {p.agreement_ip}</p>}
          </div>
        )}
        {tab === 'setting' && <PasswordSetting />}
      </Panel>
      {p.kyc_status === 'pending' && banner && (
        <div className="animate-slide-up fixed bottom-6 right-6 z-40 flex items-center gap-3 rounded-md bg-amber-400 px-4 py-3 text-sm text-gray-900 shadow-lift">
          Your KYC Verification is in progress.
          <button aria-label="Dismiss" onClick={() => setBanner(false)}><XLg size={12} /></button>
        </div>
      )}
    </div>
  )
}
