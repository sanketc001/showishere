import { useMutation, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useMemo, useState } from 'react'
import { CheckLg, ChevronDown, ChevronUp, PencilFill, PeopleFill, PersonFillGear, Tag } from 'react-bootstrap-icons'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import Footer from '../../components/layout/Footer'
import { ErrorState, IndiaFlag, Modal, PageLoader, Spinner } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { dateLong, inr2, time12 } from '../../lib/format'
import { useToast } from '../../lib/toast'
import type { Attendee, AttendeeFormField, EventDetail, Order, Quote } from '../../lib/types'
import { BookingHeader, clearSelection, Dots, itemsArray, loadSelection, Wave } from './shared'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const valid = (a: Attendee) => a.name.trim().length > 1 && EMAIL_RE.test(a.email.trim()) && a.phone.replace(/\D/g, '').length === 10

function ExtraField({ field, value, onChange }: { field: AttendeeFormField; value: string; onChange: (v: string) => void }) {
  return (
    <div className="block">
      <span className="text-[12.5px] text-gray-800">{field.label}</span>
      {field.type === 'text' && <input value={value} maxLength={500} onChange={(e) => onChange(e.target.value)} className="input-line" />}
      {field.type === 'calendar' && <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="input-line" />}
      {field.type === 'dropdown' && (
        <select value={value} onChange={(e) => onChange(e.target.value)} className="input-line bg-transparent">
          <option value="">Select</option>
          {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      )}
      {field.type === 'checkbox' && (
        <div className="mt-2 flex gap-6 text-sm">
          {field.options.map((o) => (
            <label key={o} className="flex items-center gap-2"><input type="radio" checked={value === o} onChange={() => onChange(o)} /> {o}</label>
          ))}
        </div>
      )}
    </div>
  )
}

function AttendeeForm({ value, onChange, errors, mobile = false, fields = [] }: { value: Attendee; onChange: (a: Attendee) => void; errors: boolean; mobile?: boolean; fields?: AttendeeFormField[] }) {
  const err = (ok: boolean) => errors && !ok
  return (
    <div className={clsx('space-y-6', mobile ? 'px-1' : 'px-3 pb-2 pt-4')}>
      <label className="block">
        <span className="text-[12.5px] text-gray-800">Full Name <span className="text-red-500">*</span></span>
        <input autoComplete="name" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} className={clsx('input-line', err(value.name.trim().length > 1) && '!border-red-400')} />
      </label>
      <label className="block">
        <span className="text-[12.5px] text-gray-800">Email <span className="text-[10.5px] text-gray-500">(Tickets will be sent to this email)</span> <span className="text-red-500">*</span></span>
        <input type="email" autoComplete="email" value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value })} className={clsx('input-line', err(EMAIL_RE.test(value.email.trim())) && '!border-red-400')} />
      </label>
      <label className="block">
        <span className="text-[12.5px] text-gray-800">Contact Number <span className="text-red-500">*</span></span>
        <div className={clsx('flex items-center gap-2 border-b border-gray-300 focus-within:border-accent', err(value.phone.replace(/\D/g, '').length === 10) && '!border-red-400')}>
          <span className="text-sm"><IndiaFlag /> <span className="text-[10px] text-gray-500">▾</span></span>
          <input inputMode="numeric" autoComplete="tel-national" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} className="w-full bg-transparent py-2 text-sm" />
        </div>
      </label>
      {fields.map((f) => (
        <ExtraField key={f.label} field={f} value={value.answers?.[f.label] || ''} onChange={(v) => onChange({ ...value, answers: { ...(value.answers || {}), [f.label]: v } })} />
      ))}
      {errors && !valid(value) && <p className="text-xs text-red-600">Please enter a full name, a valid email and a 10-digit mobile number.</p>}
    </div>
  )
}

function Summary({ ev, slotLabel, quote, coupon, setCoupon, applyCoupon, couponBusy, couponError, onPay, canPay, paying }: {
  ev: EventDetail; slotLabel: string; quote?: Quote; coupon: string; setCoupon: (s: string) => void; applyCoupon: () => void
  couponBusy: boolean; couponError: string; onPay: () => void; canPay: boolean; paying: boolean
}) {
  const [feesOpen, setFeesOpen] = useState(true)
  return (
    <div className="px-6 py-6">
      <h2 className="text-[17px] font-medium">Order Summary</h2>
      <div className="mt-4 rounded-md bg-[#e5f0fd] px-5 py-3">
        <p className="text-[14px] text-gray-900">{ev.title}</p>
        <p className="text-[12.5px] text-gray-700">{ev.venue_name} &nbsp;| {slotLabel}</p>
      </div>
      {quote ? (
        <div className="mt-6 space-y-3 px-2 text-[13px]">
          <div className="flex justify-between font-medium"><span>Ticket(s) price</span><span>{inr2(quote.subtotal)}</span></div>
          {quote.discount > 0 && <div className="flex justify-between text-green-700"><span>Discount ({quote.coupon})</span><span>− {inr2(quote.discount)}</span></div>}
          <div>
            <button onClick={() => setFeesOpen((o) => !o)} className="flex w-full justify-between font-medium">
              <span className="flex items-center gap-1">Convenience fees {feesOpen ? <ChevronUp size={10} /> : <ChevronDown size={10} />}</span><span>{inr2(quote.convenience_fee)}</span>
            </button>
            {feesOpen && (
              <div className="mt-1 space-y-0.5 text-[11.5px] text-gray-500">
                <div className="flex justify-between"><span>Base Amount</span><span>{inr2(quote.fee_base)}</span></div>
                <div className="flex justify-between"><span>Integrated GST (IGST) @ {quote.gst_rate}%</span><span>{inr2(quote.gst)}</span></div>
              </div>
            )}
          </div>
          <div className="!mt-5 flex flex-wrap items-center gap-3 border-y border-gray-100 py-4">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-tint text-[#2a3fd0]"><Tag size={14} /></span>
            <span className="text-[12.5px] text-[#1e3a8a]">Got any Coupons?</span>
            <form onSubmit={(e) => { e.preventDefault(); applyCoupon() }} className="flex flex-1 items-center rounded border border-gray-200">
              <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Enter Coupon" aria-label="Coupon code" className="h-8 w-full min-w-0 px-3 text-[12px]" />
              {coupon && <button disabled={couponBusy} className="px-2 text-[11px] font-medium text-accent">{couponBusy ? '…' : quote.coupon === coupon ? 'Applied' : 'Apply'}</button>}
            </form>
            {couponError && <p className="w-full text-[11px] text-red-600">{couponError}</p>}
          </div>
          <div className="flex justify-between text-[14px] font-semibold"><span>Order total</span><span>{inr2(quote.total)}</span></div>
        </div>
      ) : <div className="py-10 text-center"><Spinner className="text-accent" /></div>}
      <button onClick={onPay} disabled={!canPay || paying || !quote} className="mt-7 flex h-11 w-full items-center justify-center rounded-md bg-[#1a5ee8] text-[16px] text-white hover:bg-[#124bc0] disabled:bg-[#9db8f2]">
        {paying ? <Spinner className="h-5 w-5" /> : 'Confirm & Pay'}
      </button>
      <p className="mt-5 text-[11px] leading-snug text-gray-500">Note:<br />Registrations/Tickets once booked cannot be exchanged, cancelled or refunded.</p>
    </div>
  )
}

export default function Details() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { user, loading: authLoading, requireLogin } = useAuth()
  const selection = useMemo(() => loadSelection(slug), [slug])
  const items = selection ? itemsArray(selection) : []
  const qty = items.reduce((s, i) => s + i.qty, 0)
  const { data: ev, isLoading, error } = useQuery({ queryKey: ['event', slug, 'book'], queryFn: () => api<EventDetail>(`/events/${slug}?track=0`) })

  const [coupon, setCoupon] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [couponError, setCouponError] = useState('')
  const quoteQ = useQuery({
    queryKey: ['quote', slug, JSON.stringify(items), appliedCoupon],
    queryFn: () => api<Quote>('/orders/quote', { body: { event: slug, slot: selection?.slot, items, coupon: appliedCoupon || undefined } }),
    enabled: qty > 0,
    retry: false,
  })
  useEffect(() => {
    if (quoteQ.error && appliedCoupon) {
      setCouponError((quoteQ.error as Error).message)
      setAppliedCoupon('')
    }
  }, [quoteQ.error, appliedCoupon])

  const [attendees, setAttendees] = useState<Attendee[]>([])
  const [saved, setSaved] = useState<boolean[]>([])
  const [open, setOpen] = useState(0)
  const [showErrors, setShowErrors] = useState(false)
  const [mobileSummary, setMobileSummary] = useState(false)

  useEffect(() => {
    if (!qty) return
    setAttendees((cur) => {
      if (cur.length === qty) return cur
      return Array.from({ length: qty }, (_, i) => cur[i] || (i === 0 && user ? { name: user.full_name || '', email: user.email || '', phone: user.phone || '' } : { name: '', email: '', phone: '' }))
    })
    setSaved((cur) => Array.from({ length: qty }, (_, i) => cur[i] || false))
  }, [qty, user])

  useEffect(() => { if (!authLoading && !user) requireLogin() }, [authLoading, user, requireLogin])

  const create = useMutation({
    mutationFn: () => api<Order>('/orders/create', {
      body: {
        event: slug, slot: selection?.slot, items, coupon: appliedCoupon || undefined, seats: selection?.seats,
        attendees: attendees.map((a) => ({ ...a, answers: (ev?.attendee_form || []).map((f) => ({ label: f.label, answer: a.answers?.[f.label] || '' })) })),
      },
    }),
    onSuccess: (order) => {
      clearSelection(slug)
      if (order.status === 'paid') nav(`/booking/${order.booking_id}`, { replace: true })
      else nav(`/pay/${order.booking_id}`, { replace: true })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  if (!selection || !qty) return <Navigate to={`/book/${slug}`} replace />
  if (isLoading) return <><BookingHeader step={2} /><PageLoader /></>
  if (error || !ev) return <><BookingHeader step={2} /><ErrorState message={(error as Error)?.message || 'Event not found'} /></>

  const slot = ev.slots.find((s) => s.id === selection.slot) || ev.slots[0]
  const seatText = selection.seats?.length ? ` | Seat${selection.seats.length > 1 ? 's' : ''}: ${selection.seats.join(', ')}` : ''
  const slotLabel = (slot ? `${dateLong(slot.date)} | ${time12(slot.start_time)}` : '') + seatText
  const allSaved = saved.length === qty && saved.every(Boolean)
  const isFree = ev.is_free || (quoteQ.data && quoteQ.data.subtotal === 0)

  const save = (i: number) => {
    if (!valid(attendees[i])) { setShowErrors(true); return }
    setShowErrors(false)
    const next = saved.map((s, j) => (j === i ? true : s))
    setSaved(next)
    const firstOpen = next.findIndex((s) => !s)
    setOpen(firstOpen)
  }
  const pay = () => {
    if (!allSaved) { toast('Please save details for every attendee', 'info'); return }
    if (!user) { requireLogin(); return }
    create.mutate()
  }
  const applyCoupon = () => { setCouponError(''); setAppliedCoupon(coupon.trim()) }

  const summaryProps = {
    ev, slotLabel, quote: quoteQ.data, coupon, setCoupon, applyCoupon, couponBusy: quoteQ.isFetching, couponError,
    onPay: pay, canPay: allSaved, paying: create.isPending,
  }

  const Accordion = (
    <div className="space-y-4">
      {attendees.map((a, i) => {
        const isOpen = open === i
        if (saved[i] && !isOpen) {
          return (
            <div key={i} className="flex items-center gap-3 rounded border border-gray-200 bg-white px-3 py-2.5">
              <span className="grid h-6 w-6 place-items-center rounded bg-green-500 text-white"><CheckLg size={14} /></span>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-[13px]">{a.name}</p>
                <p className="truncate text-[11px] text-gray-500">{a.email}</p>
              </div>
              <button aria-label={`Edit attendee ${i + 1}`} onClick={() => setOpen(i)} className="p-1 text-gray-700"><PencilFill size={13} /></button>
            </div>
          )
        }
        return (
          <div key={i} className={clsx('overflow-hidden rounded', isOpen ? 'bg-white shadow-[0_2px_10px_rgba(0,0,0,0.12)]' : 'bg-[#efefef]')}>
            <button onClick={() => setOpen(i)} className="flex w-full items-center gap-2 bg-[#efefef] px-3 py-2.5 text-left text-[12.5px] text-gray-800">
              <PersonFillGear className="text-[#3346b8]" /> {isFree && qty === 1 ? 'Attendee' : `Attendee ${i + 1}`}
            </button>
            {isOpen && (
              <>
                <AttendeeForm value={a} fields={ev.attendee_form} errors={showErrors} onChange={(v) => setAttendees((cur) => cur.map((x, j) => (j === i ? v : x)))} />
                <div className="flex justify-end px-3 pb-3 pt-8">
                  <button onClick={() => save(i)} className="rounded bg-[#1a5ee8] px-7 py-1.5 text-[14px] text-white hover:bg-[#124bc0]">Save</button>
                </div>
              </>
            )}
          </div>
        )
      })}
    </div>
  )

  const intro = (
    <>
      <h1 className="text-[19px] font-medium">Your Ticket, Your Details</h1>
      <p className="mt-6 text-[10.5px] leading-snug text-gray-600">
        By continuing to payment, you agree to the <Link to="/page/terms" className="text-blue-700">Terms of Service</Link> and acknowledge the <Link to="/page/privacy" className="text-blue-700">Privacy Policy</Link>. Your booking information may be shared with the event organizer for event-related purposes.
      </p>
      <h2 className="mb-4 mt-8 text-[17px] font-medium">Attendee Details</h2>
    </>
  )

  return (
    <div className="relative min-h-screen bg-[#f6f9fe]">
      <BookingHeader step={isFree ? undefined : 2} title={isFree ? ev.title : undefined} subtitle={isFree ? `${ev.venue_name} | ${slotLabel}` : undefined} onBack={() => nav(`/book/${slug}${selection.seats?.length ? '/seats' : ''}`)} />
      <Dots className="left-4 top-72 hidden md:grid" />
      <Wave className="right-0 top-[440px] hidden md:block" />

      {/* Desktop */}
      <div className={clsx('mx-auto hidden gap-5 px-6 pb-32 pt-6 md:flex', isFree ? 'max-w-[740px]' : 'max-w-[1200px]')}>
        <div className="min-h-[640px] flex-1 rounded-md border border-gray-100 bg-white px-12 py-14 shadow-sm">
          {intro}
          {Accordion}
          {isFree && (
            <div className="mt-10 flex justify-end">
              <button onClick={pay} disabled={!allSaved || create.isPending} className="rounded bg-[#1a5ee8] px-7 py-2 text-[14px] text-white disabled:bg-[#9db8f2]">
                {create.isPending ? <Spinner className="h-4 w-4" /> : 'Register'}
              </button>
            </div>
          )}
        </div>
        {!isFree && (
          <div className="w-[440px] shrink-0">
            <div className="sticky top-20 rounded-md border border-gray-100 bg-white shadow-sm"><Summary {...summaryProps} /></div>
          </div>
        )}
      </div>

      {/* Mobile */}
      <div className="px-4 pb-36 pt-3 md:hidden">
        {isFree && <p className="border-b border-line pb-3 text-[14px]">Registration only</p>}
        {open >= 0 && !allSaved ? (
          <AttendeeForm mobile fields={ev.attendee_form} value={attendees[open] || { name: '', email: '', phone: '' }} errors={showErrors} onChange={(v) => setAttendees((cur) => cur.map((x, j) => (j === open ? v : x)))} />
        ) : (
          <div className="space-y-3 pt-3">
            {attendees.map((a, i) => (
              <div key={i} className="flex items-center gap-3 rounded border border-gray-200 bg-white px-3 py-2.5">
                <span className="grid h-6 w-6 place-items-center rounded bg-green-500 text-white"><CheckLg size={14} /></span>
                <div className="min-w-0 flex-1 leading-tight"><p className="truncate text-[13px]">{a.name}</p><p className="truncate text-[11px] text-gray-500">{a.email}</p></div>
                <button aria-label={`Edit attendee ${i + 1}`} onClick={() => { setSaved((s) => s.map((x, j) => (j === i ? false : x))); setOpen(i) }} className="p-1"><PencilFill size={13} /></button>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2 md:hidden">
        {allSaved && <p className="mb-2 text-center text-[10px] text-gray-500">By proceeding, you agree to the <Link to="/page/terms" className="text-blue-700 underline">Terms of Service</Link> &amp; <Link to="/page/privacy" className="text-blue-700 underline">Privacy Policy</Link>.</p>}
        <div className="flex items-center justify-between">
          {allSaved ? (
            <span className="flex items-center gap-2 text-[14px]">
              <span>{isFree ? 'Free' : inr2(quoteQ.data?.total ?? 0).replace('.00', '')}</span><span className="text-gray-300">|</span><PeopleFill /> {qty}
            </span>
          ) : (
            <span className="flex items-center gap-2 text-[12px]"><PersonFillGear className="text-[#3346b8]" /> Attendee {open + 1}/{qty}</span>
          )}
          {allSaved ? (
            <button onClick={() => (isFree ? pay() : setMobileSummary(true))} disabled={create.isPending} className="rounded-md bg-[#1a5ee8] px-6 py-2.5 text-[14px] text-white">
              {create.isPending ? <Spinner className="h-4 w-4" /> : isFree ? 'Register' : 'Proceed'}
            </button>
          ) : (
            <button onClick={() => save(open)} className="rounded-md bg-[#1a5ee8] px-7 py-2.5 text-[14px] text-white">Save</button>
          )}
        </div>
      </div>
      <Modal open={mobileSummary} onClose={() => setMobileSummary(false)} sheet>
        <Summary {...summaryProps} />
      </Modal>

      <div className="hidden md:block">
        <Footer showPartner={false} />
      </div>
    </div>
  )
}
