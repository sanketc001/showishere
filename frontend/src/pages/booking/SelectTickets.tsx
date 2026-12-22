import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useMemo, useState } from 'react'
import { CheckCircleFill, Dash, Plus } from 'react-bootstrap-icons'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ErrorState, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { asset, dayNum, inr, monthShort, time12 } from '../../lib/format'
import { useToast } from '../../lib/toast'
import type { EventDetail } from '../../lib/types'
import { BookingHeader, Dots, loadSelection, saveSelection, slotSeatPlan, Wave } from './shared'

export default function SelectTickets() {
  const { slug = '' } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const { user, requireLogin } = useAuth()
  const { data: ev, isLoading, error } = useQuery({ queryKey: ['event', slug, 'book'], queryFn: () => api<EventDetail>(`/events/${slug}?track=0`) })
  const [slot, setSlot] = useState<number | undefined>()
  const [items, setItems] = useState<Record<number, number>>({})
  // Tickets per booking: 10, or 1 registration for a free event on the Free package.
  const MAX = ev?.max_tickets ?? 10

  useEffect(() => {
    if (!ev) return
    const saved = loadSelection(slug)
    const qSlot = Number(params.get('slot')) || undefined
    const qTt = Number(params.get('tt')) || undefined
    const qQty = Number(params.get('qty')) || 0
    setSlot(qSlot && ev.slots.some((s) => s.id === qSlot) ? qSlot : saved?.slot ?? ev.slots[0]?.id)
    if (qTt && ev.ticket_types.some((t) => t.id === qTt && !t.sold_out)) {
      const t = ev.ticket_types.find((x) => x.id === qTt)!
      setItems({ [qTt]: Math.max(1, Math.min(qQty || 1, t.available, MAX)) })
    } else if (saved?.items) {
      setItems(saved.items)
    }
  }, [ev, params, slug, MAX])

  // Ticket types sold for the chosen date & time (or for every date) that are on sale right now.
  const types = useMemo(() => (ev?.ticket_types || []).filter((t) => (!t.slot || t.slot === slot) && t.on_sale !== false), [ev, slot])
  const total = useMemo(() => {
    let qty = 0, amount = 0
    types.forEach((t) => { const q = items[t.id] || 0; qty += q; amount += q * Number(t.price) })
    return { qty, amount }
  }, [types, items])

  if (isLoading) return <><BookingHeader step={1} /><PageLoader /></>
  if (error || !ev) return <><BookingHeader step={1} /><ErrorState message={(error as Error)?.message || 'Event not found'} /></>

  const change = (id: number, delta: number, available: number) => {
    setItems((cur) => {
      const now = cur[id] || 0
      const next = Math.max(0, Math.min(now + delta, available))
      const others = Object.entries(cur).reduce((s, [k, v]) => (Number(k) === id ? s : s + v), 0)
      if (others + next > MAX) { toast(MAX === 1 ? 'You can register 1 ticket only' : `You can add up to ${MAX} tickets only`, 'info'); return cur }
      return { ...cur, [id]: next }
    })
  }

  const proceed = () => {
    if (!total.qty) return
    const allowed = new Set(types.map((t) => t.id))
    const picked = Object.fromEntries(Object.entries(items).filter(([id, q]) => q > 0 && allowed.has(Number(id))))
    const prev = loadSelection(slug)
    // Seats picked earlier stay only if the tickets didn't change.
    const same = prev?.slot === slot && JSON.stringify(prev?.items) === JSON.stringify(picked)
    saveSelection(slug, { slot, items: picked, seats: same ? prev?.seats : undefined })
    // Select your seat: the seat map comes next.
    const next = ev && slotSeatPlan(ev, slot) ? 'seats' : 'details'
    requireLogin(() => nav(`/book/${slug}/${next}`))
  }

  const slots = ev.slots

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f6f9fe] pb-32">
      <BookingHeader step={1} />
      <Dots className="left-4 top-72 hidden md:grid" />
      <Wave className="right-0 top-[480px] hidden md:block" />
      <Dots className="bottom-40 right-40 hidden md:grid" />
      <div className="mx-auto max-w-[980px] px-3 pt-5 md:px-6">
        {/* ticket banner */}
        <div className="relative mx-auto flex max-w-[972px] overflow-hidden rounded-md bg-white shadow-card">
          <div className="relative w-[34%] max-w-[250px] shrink-0">
            <img src={ev.thumbnail || ev.banner} alt="" className="h-full w-full object-cover" />
            <span className="absolute -left-3 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-[#f6f9fe]" />
          </div>
          <div className="relative flex-1 px-3 py-3 md:px-8 md:py-4">
            <img src={asset('brand/logo.png')} alt="" className="pointer-events-none absolute right-10 top-4 h-28 opacity-[0.06]" />
            <div className="flex flex-wrap items-center gap-2 md:gap-5">
              <span className="rounded-full bg-tint px-2.5 py-1 text-[9px] font-medium uppercase tracking-wide text-[#2a3fd0] md:text-[12px]">{ev.venue_name}</span>
              <h1 className="text-[15px] font-semibold text-[#1a1f3a] md:text-[28px]">{ev.title}</h1>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {slots.map((s) => (
                <button key={s.id} onClick={() => { if (s.id !== slot) { setSlot(s.id); setItems({}) } }} className={clsx('rounded-md border px-2 py-1.5 text-center text-[10px] leading-tight md:text-[12px]', slot === s.id ? 'border-[#2a3fd0] bg-[#2a3fd0] text-white' : 'border-gray-200 text-gray-400')}>
                  <span className="block">{dayNum(s.date)}</span>
                  <span className="block">{monthShort(s.date)}</span>
                  <span className="block text-[8px] md:text-[9px]">{time12(s.start_time, true)}</span>
                </button>
              ))}
            </div>
            <span className="absolute right-3 top-1/2 hidden -translate-y-1/2 rotate-90 text-[10px] tracking-[0.2em] text-gray-400 md:block">ADMIT MEMORIES</span>
          </div>
          <span className="absolute -right-3 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-[#f6f9fe]" />
        </div>

        <h2 className="mt-8 text-center text-[18px] font-semibold text-[#1e3a8a]">Select Your Tickets</h2>
        <p className="text-center text-[12px] text-gray-600">{MAX === 1 ? 'You can register 1 ticket only' : `You can add up to ${MAX} tickets only`}</p>
        {ev.seat_mode === 'select' && slotSeatPlan(ev, slot) && <p className="text-center text-[12px] text-[#2a3fd0]">Next, you'll choose your seats on the seat map.</p>}

        <div className="mx-auto mt-5 max-w-[850px] space-y-2">
          {types.length === 0 && <p className="rounded-lg bg-white p-6 text-center text-sm text-muted">Tickets are not on sale for this date & time.</p>}
          {types.map((t) => {
            const q = items[t.id] || 0
            const disabled = t.sold_out
            return (
              <div key={t.id} className={clsx('flex items-center gap-4 rounded-md border bg-white px-4 py-3 md:px-6', q > 0 ? 'border-[#2a3fd0]/60 shadow-[0_0_0_1px_rgba(42,63,208,.25)]' : 'border-gray-100', disabled && 'opacity-50')}>
                {q > 0 ? <CheckCircleFill size={22} className="shrink-0 text-[#2a3fd0]" /> : <span className="h-[22px] w-[22px] shrink-0 rounded-full border-2 border-gray-300" />}
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium text-gray-900">{t.name}</p>
                  <p className="text-[12.5px] text-gray-700">
                    {Number(t.price) === 0 ? 'Free' : inr(t.price)}
                    {t.early_bird && <span className="ml-1 text-[11px] text-gray-400 line-through">{inr(t.regular_price)}</span>}
                    {' '}|{' '}
                    {t.sold_out ? <span>Sold out</span> : t.fast_filling ? <span className="text-[#2a3fd0]">Fast Filling</span> : <span className="text-green-600">Available</span>}
                    {t.early_bird && <span className="ml-2 rounded bg-amber-50 px-1.5 text-[10px] text-amber-700">Early bird</span>}
                  </p>
                </div>
                {disabled ? (
                  <span className="rounded bg-gray-100 px-4 py-1.5 text-[11px] text-gray-400">Sold out</span>
                ) : q > 0 ? (
                  <div className="flex h-9 w-[120px] items-center justify-between rounded-md border border-[#2a3fd0]/60 px-3 text-[#2a3fd0]">
                    <button aria-label={`Remove one ${t.name}`} onClick={() => change(t.id, -1, t.available)}><Dash size={18} /></button>
                    <span className="text-[14px] font-medium text-gray-800">{q}</span>
                    <button aria-label={`Add one ${t.name}`} disabled={q >= t.available} onClick={() => change(t.id, 1, t.available)} className="disabled:opacity-40"><Plus size={18} /></button>
                  </div>
                ) : (
                  <button onClick={() => change(t.id, 1, t.available)} className="h-9 w-[76px] rounded-md border border-[#2a3fd0]/70 text-[13px] font-medium text-[#2a3fd0] hover:bg-tint">Add</button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-[78px] max-w-[850px] items-center justify-between px-5">
          <div>
            <p className="text-[12px] text-gray-500">{total.qty} Ticket{total.qty === 1 ? '' : 's'}</p>
            <p className="text-[20px] font-semibold md:text-[22px]">{ev.is_free ? 'Free' : inr(total.amount)}</p>
          </div>
          <button onClick={proceed} disabled={!total.qty} className="h-12 w-[52%] max-w-[236px] rounded-md bg-[#1747c2] text-[15px] font-medium text-white hover:bg-[#123a9e] disabled:bg-gray-300">
            {!user ? (ev.is_free ? 'Login To Register' : 'Login To Book') : ev.is_free ? 'Register' : 'Your Details & Pay'}
          </button>
        </div>
      </div>
    </div>
  )
}
