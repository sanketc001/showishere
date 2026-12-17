import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { BoxArrowRight, CheckCircleFill, Download, Eye, Heart, Person, PersonFill, Ticket, TicketPerforated } from 'react-bootstrap-icons'
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import EventCard from '../components/EventCard'
import { EmptyBox, Modal, OtpInput, PageLoader, Spinner } from '../components/ui'
import { api, download } from '../lib/api'
import { useAuth } from '../lib/auth'
import { asset, dateLong, time12 } from '../lib/format'
import { useToast } from '../lib/toast'
import type { EventCard as Ev, Order, User } from '../lib/types'

const lastLogin = (u: User) => u.last_login ? new Date(u.last_login).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '—'

function VerifyContact({ channel, onDone, onClose }: { channel: 'email' | 'phone'; onDone: (u: User) => void; onClose: () => void }) {
  const toast = useToast()
  const [target, setTarget] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    setBusy(true)
    try {
      const r = await api<{ demo_otp?: string }>('/auth/otp/send', { body: { channel, target, purpose: 'verify' } })
      setSent(true)
      toast(r.demo_otp ? `OTP sent. Demo code: ${r.demo_otp}` : 'OTP sent', 'info')
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  const verify = async (c: string) => {
    setBusy(true)
    try { onDone(await api<User>('/auth/me/verify-contact', { body: { channel, target, code: c } })); toast(`${channel === 'email' ? 'Email' : 'Mobile number'} verified`) }
    catch (e) { toast((e as Error).message, 'error'); setCode('') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={`Verify ${channel === 'email' ? 'Email Address' : 'Mobile Number'}`} className="max-w-sm">
      <div className="space-y-4 p-5">
        {!sent ? (
          <>
            <input autoFocus className="input" placeholder={channel === 'email' ? 'you@example.com' : '10-digit mobile number'} value={target} onChange={(e) => setTarget(channel === 'phone' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value)} />
            <button disabled={busy || (channel === 'phone' ? target.length !== 10 : !target.includes('@'))} onClick={send} className="btn-accent w-full">{busy ? <Spinner className="h-4 w-4" /> : 'Send OTP'}</button>
          </>
        ) : (
          <>
            <p className="text-xs text-muted">Enter the security code sent to {target}</p>
            <OtpInput value={code} onChange={(v) => { setCode(v); if (v.length === 6) verify(v) }} />
            <button onClick={send} disabled={busy} className="text-xs font-medium text-accent">Resend OTP</button>
          </>
        )}
      </div>
    </Modal>
  )
}

function Profile() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [verify, setVerify] = useState<null | 'email' | 'phone'>(null)
  const [form, setForm] = useState<Partial<User>>({})
  useEffect(() => { if (user) setForm(user) }, [user, editing])
  const save = useMutation({
    mutationFn: () => api<User>('/auth/me', { method: 'PATCH', body: { full_name: form.full_name, website: form.website, address: form.address, city: form.city, state: form.state, pincode: form.pincode, birthday: form.birthday || null, identity: form.identity || '' } }),
    onSuccess: (u) => { setUser(u); setEditing(false); toast('Profile updated') },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const upload = async (f: File) => {
    const fd = new FormData()
    fd.append('avatar', f)
    try { setUser(await api<User>('/auth/me/avatar', { body: fd })); toast('Profile photo updated') } catch (e) { toast((e as Error).message, 'error') }
  }
  if (!user) return null
  const contact = [user.email, user.phone].filter(Boolean)
  return (
    <div>
      <div className="flex flex-wrap items-start gap-6">
        <button onClick={() => fileRef.current?.click()} className="group relative h-[72px] w-[72px] overflow-hidden rounded-full border border-gray-200" aria-label="Change profile photo">
          {user.avatar ? <img src={user.avatar} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center bg-gray-100 text-gray-300"><PersonFill size={44} /></span>}
          <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition group-hover:opacity-100"><Eye size={18} /></span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <div className="flex-1">
          <h2 className="text-[16px] font-medium">{user.full_name || 'Guest'}</h2>
          <p className="text-[11.5px] text-accent/80">{contact.join('  •  ')}</p>
        </div>
        {!editing && <button onClick={() => setEditing(true)} className="rounded bg-accent px-6 py-1.5 text-xs font-medium text-white">Edit</button>}
      </div>
      {!editing ? (
        <dl className="mt-6 grid max-w-2xl gap-x-16 gap-y-5 pl-0 text-[12.5px] md:ml-[96px] md:grid-cols-2">
          <div className="md:col-span-2"><dt className="text-[10.5px] text-gray-500">Name</dt><dd className="mt-1">{user.full_name || 'N/A'}</dd></div>
          <div className="md:col-span-2"><dt className="text-[10.5px] text-gray-500">Address</dt><dd className="mt-1">{[user.address, user.city, user.state, user.pincode].filter(Boolean).join(', ') || user.country || 'N/A'}</dd></div>
          <div><dt className="text-[10.5px] text-gray-500">Birthday (optional)</dt><dd className="mt-1">{user.birthday ? dateLong(user.birthday) : 'N/A'}</dd></div>
          <div><dt className="text-[10.5px] text-gray-500">Identity (optional)</dt><dd className="mt-1 capitalize">{user.identity || 'N/A'}</dd></div>
          {user.website && <div className="md:col-span-2"><dt className="text-[10.5px] text-gray-500">Website</dt><dd className="mt-1"><a className="text-accent" href={user.website} target="_blank" rel="noreferrer">{user.website}</a></dd></div>}
        </dl>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="mt-6 rounded-lg border border-line p-5">
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            <label><span className="label">Name</span><input className="input" value={form.full_name || ''} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
            <label><span className="label">Website URL</span><input type="url" className="input" placeholder="https://" value={form.website || ''} onChange={(e) => setForm({ ...form, website: e.target.value })} /></label>
            <label><span className="label">Address 1</span><input className="input" value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
            <label><span className="label">City</span><input className="input" value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
            <label><span className="label">State</span><input className="input" value={form.state || ''} onChange={(e) => setForm({ ...form, state: e.target.value })} /></label>
            <label><span className="label">Pin</span><input className="input" inputMode="numeric" value={form.pincode || ''} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></label>
            <label><span className="label">Birthday (optional)</span><input type="date" className="input" value={form.birthday || ''} onChange={(e) => setForm({ ...form, birthday: e.target.value })} /></label>
            <div><span className="label">Identity (optional)</span>
              <div className="flex gap-6 pt-2 text-sm">
                {[['woman', 'Woman'], ['man', 'Man'], ['other', 'Other']].map(([v, l]) => (
                  <label key={v} className="flex items-center gap-2"><input type="radio" name="identity" checked={form.identity === v} onChange={() => setForm({ ...form, identity: v })} /> {l}</label>
                ))}
              </div>
            </div>
            <div><span className="label">Email Address</span>
              {user.email ? <input disabled className="input bg-gray-50 text-gray-500" value={user.email} /> : <button type="button" onClick={() => setVerify('email')} className="btn-outline w-full">Add &amp; verify email</button>}
            </div>
            <div><span className="label">Contact Mobile</span>
              {user.phone ? <input disabled className="input bg-gray-50 text-gray-500" value={user.phone} /> : <button type="button" onClick={() => setVerify('phone')} className="btn-outline w-full">Add &amp; verify mobile</button>}
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => setEditing(false)} className="rounded border border-line px-4 py-1.5 text-xs">Cancel</button>
            <button disabled={save.isPending} className="rounded bg-accent px-4 py-1.5 text-xs text-white">{save.isPending ? 'Saving…' : 'Save Change'}</button>
          </div>
        </form>
      )}
      {verify && <VerifyContact channel={verify} onClose={() => setVerify(null)} onDone={(u) => { setUser(u); setVerify(null) }} />}
    </div>
  )
}

function ContactOrganizer({ order, onClose }: { order: Order; onClose: () => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ name: user?.full_name || '', email: user?.email || order.buyer_email, phone: user?.phone || order.buyer_phone, message: '' })
  const m = useMutation({
    mutationFn: () => api<{ detail: string }>(`/events/${order.event.slug}/contact`, { body: form }),
    onSuccess: (r) => { toast(r.detail); onClose() },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <Modal open onClose={onClose} className="max-w-sm">
      <form className="space-y-3 p-6" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
        <p className="text-sm font-medium">Contact {order.event.organizer.name}</p>
        <input className="input" required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input" required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className="input" placeholder="Phone no." value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <textarea className="input min-h-20" required placeholder="Message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        <div className="flex justify-between pt-2">
          <button type="button" onClick={onClose} className="rounded border border-line px-4 py-1.5 text-xs">Cancel</button>
          <button disabled={m.isPending} className="rounded bg-[#1557b0] px-5 py-1.5 text-xs text-white">Submit</button>
        </div>
      </form>
    </Modal>
  )
}

function OrderCard({ order }: { order: Order }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [contact, setContact] = useState(false)
  const types = Array.from(new Set(order.tickets.map((t) => t.ticket_type)))
  const dl = async () => {
    setBusy(true)
    try { await download(`/orders/${order.booking_id}/ticket.pdf`, `ticket-${order.booking_id}.pdf`) } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  const cancelled = order.event.status === 'cancelled'
  return (
    <div className="relative max-w-[730px] overflow-hidden rounded-xl border border-[#cfe0f7] bg-white shadow-card">
      <span className="absolute -left-3 top-[42%] z-10 h-7 w-7 rounded-full border border-[#cfe0f7] bg-white" />
      <span className="absolute -right-3 top-[42%] z-10 h-7 w-7 rounded-full border border-[#cfe0f7] bg-white" />
      <div className="flex flex-col md:flex-row">
        <div className="flex flex-1 gap-4 p-4 md:p-5">
          <Link to={`/event/${order.event.slug}`} className="w-[90px] shrink-0 md:w-[120px]">
            <img src={order.event.thumbnail} alt="" className="aspect-[3/4] w-full rounded object-cover" />
          </Link>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-tint px-2 py-0.5 text-[9px] font-medium uppercase text-accent"><TicketPerforated size={9} /> {[order.event.category, order.event.subcategory].filter(Boolean).join(' & ')}</span>
            <h3 className="mt-1 text-[18px] font-medium leading-snug md:text-[22px]">{order.event.title}</h3>
            <p className="mt-1 text-[11px] text-gray-600">
              {order.slot && `${time12(order.slot.start_time)} | ${dateLong(order.slot.date)} | `}{order.event.venue_name}, {order.event.city}{' '}
              {order.event.map_url && <a href={order.event.map_url} target="_blank" rel="noreferrer" className="font-medium text-hot">View Map</a>}
            </p>
            <p className="mt-2 text-[10.5px] uppercase text-gray-800">{order.event.title} | {order.buyer_name}</p>
            <p className="mt-3 flex items-center gap-3 text-[15px] uppercase"><Ticket className="text-gray-500" /> {types.join(', ')} × {order.tickets.length}</p>
            {cancelled && <p className="mt-2 text-xs font-medium text-red-600">This event has been cancelled by the organizer.</p>}
          </div>
        </div>
        <div className="flex flex-row items-center justify-between gap-4 border-t-2 border-dashed border-accent/60 px-5 py-4 md:w-[180px] md:flex-col md:justify-center md:border-l-2 md:border-t-0">
          <div className="text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wide">Booking ID:</p>
            <p className="text-[15px] font-semibold text-brand">{order.booking_id}</p>
          </div>
          <QRCodeSVG value={order.tickets[0]?.code || order.booking_id} size={64} />
          <div className="flex flex-col items-center gap-2">
            <span className="flex items-center gap-1 rounded-full bg-green-500 px-3 py-0.5 text-[9px] font-semibold uppercase text-white"><CheckCircleFill size={9} /> Success</span>
            <button onClick={dl} disabled={busy} className="flex items-center gap-1 text-[9.5px] font-semibold uppercase text-brand">{busy ? <Spinner className="h-3 w-3" /> : <Download size={11} />} Download Ticket</button>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between bg-gradient-to-r from-brand to-[#1556b8] px-5 py-2 text-[9.5px] font-semibold uppercase text-white">
        <button onClick={() => setContact(true)} className="flex items-center gap-3"><PersonFill size={13} /> <span className="h-4 w-px bg-white/50" /> Contact Organizer</button>
        <Link to={`/booking/${order.booking_id}`} className="hover:underline">View E-Receipt</Link>
      </div>
      {contact && <ContactOrganizer order={order} onClose={() => setContact(false)} />}
    </div>
  )
}

export function Orders() {
  const { data, isLoading } = useQuery({ queryKey: ['orders'], queryFn: () => api<Order[]>('/orders') })
  if (isLoading) return <PageLoader />
  if (!data?.length) return <EmptyBox title="No bookings yet" text="When you book an event, your M-Tickets will appear here." action={<Link to="/events" className="btn-primary mt-2">Explore events</Link>} />
  return <div className="space-y-6">{data.map((o) => <OrderCard key={o.booking_id} order={o} />)}</div>
}

export function Wishlist() {
  const { data, isLoading } = useQuery({ queryKey: ['wishlist'], queryFn: () => api<Ev[]>('/wishlist') })
  if (isLoading) return <PageLoader />
  if (!data?.length) return <EmptyBox title="Your wishlist is empty" text="Tap ♡ on any event to save it here." action={<Link to="/events" className="btn-primary mt-2">Find events</Link>} />
  return <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{data.map((e) => <EventCard key={e.id} ev={e} variant="compact" />)}</div>
}

export default function Account() {
  const { user, loading, requireLogin, signOut } = useAuth()
  const nav = useNavigate()
  const qc = useQueryClient()
  useEffect(() => { if (!loading && !user) requireLogin() }, [loading, user, requireLogin])
  if (loading) return <PageLoader />
  if (!user) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <img src={asset('brand/logo.png')} alt="" className="h-12" />
        <p className="text-sm text-muted">Sign in to view your profile, tickets and wishlist.</p>
        <button onClick={() => requireLogin()} className="btn-brand">Sign in</button>
      </div>
    )
  }
  const link = ({ isActive }: { isActive: boolean }) => clsx('flex items-center gap-3 rounded-lg px-5 py-1.5 text-[13px] md:text-[12.5px]', isActive ? 'bg-tint text-accent' : 'text-ink hover:bg-gray-50')
  return (
    <div className="flex min-h-[70vh] flex-col md:flex-row">
      <aside className="border-b border-line md:w-[184px] md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex h-full flex-col px-4 py-5 md:px-6 md:py-8">
          <h1 className="text-[15px] font-medium">My Account</h1>
          <p className="mt-2 text-[9.5px] leading-tight text-gray-500">Last login:<br />{lastLogin(user)}</p>
          <nav className="-mx-2 mt-4 flex gap-1 overflow-x-auto border-t border-line pt-3 md:mt-5 md:flex-col md:space-y-1">
            <NavLink end to="/account" className={link}><Person /> Profile</NavLink>
            <NavLink to="/account/orders" className={link}><Ticket /> Your Order</NavLink>
            <NavLink to="/account/wishlist" className={link}><Heart /> Your wishlist</NavLink>
          </nav>
          <button onClick={() => { signOut(); qc.clear(); nav('/') }} className="mt-4 flex items-center gap-3 px-3 text-[12px] text-accent md:mt-auto md:pt-40">
            <BoxArrowRight size={14} /> Sign Out
          </button>
        </div>
      </aside>
      <div className="flex-1 bg-white px-4 py-6 md:px-12 md:py-10">
        <Routes>
          <Route index element={<Profile />} />
          <Route path="orders" element={<Orders />} />
          <Route path="wishlist" element={<Wishlist />} />
        </Routes>
      </div>
    </div>
  )
}
