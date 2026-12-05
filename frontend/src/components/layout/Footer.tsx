import { useState } from 'react'
import { ArrowUp, Dash, Envelope, Facebook, Instagram, Plus, Send, Telephone, TelephoneFill, Twitter, Whatsapp, Youtube } from 'react-bootstrap-icons'
import { Link, useNavigate } from 'react-router-dom'
import { ADMIN_URL, api, LOCAL_BACKEND } from '../../lib/api'
import { useCity } from '../../lib/city'
import { asset } from '../../lib/format'
import { useToast } from '../../lib/toast'
import { Logo, Modal, Spinner } from '../ui'

const LINKS = [
  { to: '/page/our-story', label: 'Our Story' },
  { to: '/page/how-it-works', label: 'The Way It Works' },
  { to: '/page/check-in', label: 'Check-in' },
  { to: '/page/blog', label: 'Blog' },
  { to: '/page/contact', label: 'Contact' },
]
const CITIES = ['Kolkata', 'Chennai', 'Bengaluru', 'Hyderabad', 'Mumbai', 'Goa']
const PHONE = '94323 26900'
const EMAIL = 'showishereofficial@gmail.com'
const SOCIAL = [
  { href: 'https://facebook.com', icon: Facebook, label: 'Facebook' },
  { href: 'https://x.com', icon: Twitter, label: 'Twitter' },
  { href: 'https://instagram.com', icon: Instagram, label: 'Instagram' },
  { href: 'https://youtube.com', icon: Youtube, label: 'YouTube' },
]

function Newsletter({ small = false }: { small?: boolean }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  return (
    <form
      className="flex overflow-hidden rounded-md border border-gray-200 bg-white"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        try {
          const r = await api<{ detail: string }>('/newsletter', { body: { email } })
          toast(r.detail)
          setEmail('')
        } catch (err) {
          toast((err as Error).message, 'error')
        } finally {
          setBusy(false)
        }
      }}
    >
      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your e-mail" aria-label="Your email" className={`w-full px-4 ${small ? 'h-9 text-xs' : 'h-10 text-sm'}`} />
      <button aria-label="Subscribe" disabled={busy} className="grid w-14 place-items-center bg-black text-white">
        {busy ? <Spinner className="h-4 w-4" /> : <Send size={16} />}
      </button>
    </form>
  )
}

export function PartnerModal({ open, onClose, kind = 'partner' }: { open: boolean; onClose: () => void; kind?: 'partner' | 'promote' | 'contact' }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' })
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const title = kind === 'promote' ? 'Promote your event' : kind === 'contact' ? 'Contact us' : 'Become a ShowIsHere partner'
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form
        className="space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            const r = await api<{ detail: string }>('/partner', { body: { ...form, kind } })
            toast(r.detail)
            setForm({ name: '', email: '', phone: '', message: '' })
            onClose()
          } catch (err) {
            toast((err as Error).message, 'error')
          } finally {
            setBusy(false)
          }
        }}
      >
        <input className="input" required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input" required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <textarea className="input min-h-24" placeholder="Tell us a little about you" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        <button disabled={busy} className="btn-accent w-full">{busy ? <Spinner className="h-4 w-4" /> : 'Submit'}</button>
      </form>
    </Modal>
  )
}

export function BetterTogether() {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  return (
    <>
      {/* desktop */}
      <section className="hidden bg-slate-band text-white md:block">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-6 py-8">
          <div>
            <h2 className="font-display text-[56px] font-extralight leading-none">Better <span className="font-normal">Together.</span></h2>
            <p className="mt-4 text-sm">Together, We Shape Moments Into Memories.</p>
            <button onClick={() => setOpen(true)} className="mt-7 rounded-md bg-gray-200 px-6 py-2.5 text-xs text-ink shadow hover:bg-white">Become a Partner</button>
          </div>
          <img src={asset('illustrations/better-together.png')} alt="" className="h-52 w-auto" />
        </div>
      </section>
      {/* mobile */}
      <section className="md:hidden">
        <button onClick={() => setCollapsed((c) => !c)} className="flex w-full items-center justify-between bg-slate-band px-3 py-1.5 text-xs text-white">
          Partner With Us {collapsed ? <Plus /> : <Dash />}
        </button>
        {!collapsed && (
          <div className="bg-[#c9cfd8] px-4 py-5 text-center">
            <h2 className="font-display text-3xl font-light">Better <span className="font-normal">Together</span>.</h2>
            <p className="mt-1 text-sm text-gray-700">Together, We Shape Moments Into Memories.</p>
            <button onClick={() => setOpen(true)} className="mt-4 rounded-md bg-primary px-6 py-2.5 text-sm text-white">Become a Partner</button>
          </div>
        )}
      </section>
      <PartnerModal open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function CreateEventBand() {
  const nav = useNavigate()
  return (
    <section className="bg-band text-white">
      <div className="mx-auto hidden max-w-[1000px] items-center gap-8 px-6 py-6 md:flex">
        <img src={asset('illustrations/masks.png')} alt="" className="h-11 w-auto" />
        <p className="flex-1 text-[14.5px]">Have an upcoming event, show, or experience? Give it the spotlight it deserves and invite your audience to be part of it.</p>
        <button onClick={() => nav('/organizer')} className="rounded-md border border-white px-3 py-1.5 text-sm hover:bg-white hover:text-band">Create Event</button>
      </div>
      <div className="px-4 py-5 md:hidden">
        <div className="flex items-start gap-3">
          <img src={asset('illustrations/masks.png')} alt="" className="h-9 w-auto" />
          <p className="text-[15px] leading-snug">Have an upcoming event, show, or experience?</p>
        </div>
        <button onClick={() => nav('/organizer')} className="mx-auto mt-3 block w-[70%] rounded-md bg-white py-2 text-sm text-primary">Create Event</button>
      </div>
    </section>
  )
}

export default function Footer({ showPartner = true }: { showPartner?: boolean }) {
  const { setCity } = useCity()
  const nav = useNavigate()
  return (
    <footer>
      {showPartner && <BetterTogether />}
      <CreateEventBand />
      <div className="relative bg-footer">
        {/* desktop */}
        <div className="hidden px-6 pb-8 pt-12 md:block lg:px-16">
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-4">
              <Logo size="lg" />
              <p className="mt-4 max-w-[280px] pl-[62px] text-[12.5px] leading-relaxed text-gray-600">Where ideas become events, moments become memories, and people come together to experience something extraordinary.</p>
            </div>
            <ul className="col-span-2 col-start-6 mt-10 space-y-1.5 text-[13px]">
              {LINKS.map((l) => <li key={l.to}><Link to={l.to} className="hover:text-accent">{l.label}</Link></li>)}
            </ul>
            <ul className="col-span-2 mt-10 space-y-1.5 text-[13px]">
              {CITIES.map((c) => (
                <li key={c}><button onClick={() => { setCity(c.toLowerCase()); nav('/'); }} className="hover:text-accent">{c}</button></li>
              ))}
            </ul>
            <div className="col-span-3 col-start-10">
              <div className="mb-8 flex justify-end gap-5">
                {SOCIAL.map((s) => <a key={s.label} href={s.href} target="_blank" rel="noreferrer" aria-label={s.label} className="text-gray-800 hover:text-accent"><s.icon size={15} /></a>)}
              </div>
              <h3 className="text-xl">Never miss an event!</h3>
              <p className="mb-5 mt-2 text-[12.5px] text-gray-600">Get the latest events, offers, and updates in your inbox.</p>
              <Newsletter />
            </div>
          </div>
          <div className="mx-auto mt-14 flex max-w-[1040px] items-center justify-center gap-4 rounded-full bg-help px-6 py-6">
            <span className="mr-2 font-poppins text-[15px] font-medium">Need Help?</span>
            <a href={`tel:+91${PHONE.replace(/\s/g, '')}`} className="flex items-center gap-4 rounded-full bg-white px-5 py-2.5 text-[14px] hover:shadow"><Telephone className="text-accent" /> {PHONE}</a>
            <a href={`https://wa.me/91${PHONE.replace(/\s/g, '')}`} target="_blank" rel="noreferrer" className="flex items-center gap-4 rounded-full bg-white px-5 py-2.5 text-[14px] hover:shadow"><Whatsapp className="text-accent" /> {PHONE}</a>
            <a href={`mailto:${EMAIL}`} className="flex items-center gap-3 rounded-full bg-white px-5 py-2.5 text-[13px] hover:shadow"><Envelope className="text-accent" /> {EMAIL}</a>
          </div>
          <p className="mt-10 text-center text-[12px] text-gray-500">
            <span className="text-ink">ShowIsHere © 2026 &nbsp;— All rights reserved.</span> By using our platform, you agree to our{' '}
            <Link to="/page/terms" className="text-gray-700 hover:underline">Terms of use</Link>, <Link to="/page/privacy" className="text-gray-700 hover:underline">Privacy Policy</Link>, and{' '}
            <Link to="/page/refund" className="text-gray-700 hover:underline">Refund Policy</Link>.
            {' '}{LOCAL_BACKEND ? <Link to="/admin/" className="ml-2 text-gray-400 hover:text-ink">Admin</Link> : <a href={ADMIN_URL} className="ml-2 text-gray-400 hover:text-ink">Admin</a>}
          </p>
        </div>

        {/* mobile */}
        <div className="px-6 pb-24 pt-6 md:hidden">
          <h3 className="inline-block border-b border-gray-700 pb-1 pr-16 text-lg">Let&apos;s talk ↗</h3>
          <div className="mt-6 flex justify-center gap-10">
            <a aria-label="Call" href={`tel:+91${PHONE.replace(/\s/g, '')}`} className="grid h-11 w-11 place-items-center rounded-full border-2 border-gray-900"><TelephoneFill size={18} /></a>
            <a aria-label="WhatsApp" href={`https://wa.me/91${PHONE.replace(/\s/g, '')}`} className="grid h-11 w-11 place-items-center rounded-full border-2 border-gray-900"><Whatsapp size={18} /></a>
            <a aria-label="Email" href={`mailto:${EMAIL}`} className="grid h-11 w-11 place-items-center rounded-full border-2 border-gray-900"><Envelope size={18} /></a>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-y-2 text-[14px]">
            <ul className="space-y-2">{LINKS.map((l) => <li key={l.to}><Link to={l.to}>{l.label}</Link></li>)}</ul>
            <ul className="space-y-2">{CITIES.map((c) => <li key={c}><button onClick={() => setCity(c.toLowerCase())}>{c}</button></li>)}</ul>
          </div>
          <h3 className="mt-8 text-[17px]">Never miss an event!</h3>
          <p className="mb-3 mt-1 text-[11px] text-gray-600">Get the latest events, offers, and updates in your inbox.</p>
          <Newsletter small />
          <div className="mt-8 flex items-center gap-3">
            <span className="h-px flex-1 bg-gray-300" /><Logo /><span className="h-px flex-1 bg-gray-300" />
          </div>
          <div className="mt-4 flex justify-center gap-6">
            {SOCIAL.map((s) => <a key={s.label} href={s.href} target="_blank" rel="noreferrer" aria-label={s.label}><s.icon size={15} /></a>)}
          </div>
          <p className="mt-5 text-center text-[11px] leading-relaxed text-gray-500">
            ShowIsHere © 2026 &nbsp;— All rights reserved.<br />By using our platform, you agree to our<br />
            <Link to="/page/terms" className="text-gray-700">Terms of use</Link>, <Link to="/page/privacy" className="text-gray-700">Privacy Policy</Link>, and <Link to="/page/refund" className="text-gray-700">Refund Policy</Link>.
          </p>
        </div>
        <button
          aria-label="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="absolute bottom-24 right-6 hidden h-12 w-12 place-items-center rounded-full bg-[#333] text-white shadow-lg hover:bg-black md:grid lg:right-11"
        >
          <ArrowUp size={20} />
        </button>
      </div>
    </footer>
  )
}
