import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import SeatMapView, { seatKey } from '../../components/SeatMapView'
import { ErrorState, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { dateLong, time12 } from '../../lib/format'
import { useToast } from '../../lib/toast'
import type { EventDetail } from '../../lib/types'
import { BookingHeader, loadSelection, saveSelection, slotSeatPlan } from './shared'

/**
 * Select your seat: after choosing tickets the buyer picks one seat per ticket on the seat map of the
 * date & time – only free seats in the categories of their tickets can be picked.
 */
export default function SelectSeats() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { requireLogin } = useAuth()
  const { data: ev, isLoading, error } = useQuery({ queryKey: ['event', slug, 'seats'], queryFn: () => api<EventDetail>(`/events/${slug}?track=0`) })
  const selection = useMemo(() => loadSelection(slug), [slug])
  const [picked, setPicked] = useState<{ key: string; cat: string }[]>([])
  const plan = ev ? slotSeatPlan(ev, selection?.slot) : null
  const taken = useMemo(() => ev?.taken_seats?.[String(selection?.slot)] || [], [ev, selection])
  // Seats wanted per ticket category = the tickets chosen on the previous step.
  const need = useMemo(() => {
    const out: Record<string, number> = {}
    Object.entries(selection?.items || {}).forEach(([id, q]) => {
      const t = ev?.ticket_types.find((x) => x.id === Number(id))
      if (t && q > 0) out[t.name] = (out[t.name] || 0) + q
    })
    return out
  }, [ev, selection])
  // Coming back from the details page keeps the seats picked before (if still free).
  useEffect(() => {
    if (!plan || !selection?.seats?.length) return
    const wheelAs = plan.categories?.find((c) => c.name === 'Wheelchair')?.counts_as || ''
    const cats: Record<string, string> = {}
    plan.zones?.forEach((z) => z.rows?.forEach((r) => r.seats?.forEach((s) => { cats[seatKey(r, s)] = s.category === 'Wheelchair' ? wheelAs : s.category || '' })))
    setPicked(selection.seats.filter((k) => !taken.includes(k) && need[cats[k]]).map((k) => ({ key: k, cat: cats[k] })))
  }, [plan, selection, taken, need])

  if (isLoading) return <><BookingHeader step={1} /><PageLoader /></>
  if (error || !ev) return <><BookingHeader step={1} /><ErrorState message={(error as Error)?.message || 'Event not found'} /></>
  if (!selection || !plan) return <Navigate to={`/book/${slug}`} replace />
  const count = (cat: string) => picked.filter((p) => p.cat === cat).length
  const total = Object.values(need).reduce((a, b) => a + b, 0)
  const done = picked.length === total && Object.entries(need).every(([c, n]) => count(c) === n)
  const toggle = (key: string, cat: string) => {
    if (picked.some((p) => p.key === key)) return setPicked(picked.filter((p) => p.key !== key))
    if (count(cat) >= (need[cat] || 0)) return toast(`You have already picked ${need[cat] || 0} ${cat} seat${need[cat] === 1 ? '' : 's'}.`, 'info')
    setPicked([...picked, { key, cat }])
  }
  const proceed = () => {
    if (!done) return
    saveSelection(slug, { ...selection, seats: picked.map((p) => p.key) })
    requireLogin(() => nav(`/book/${slug}/details`))
  }
  const slot = ev.slots.find((s) => s.id === selection.slot)
  const prices = Object.fromEntries(ev.ticket_types.filter((t) => !t.slot || t.slot === selection.slot).map((t) => [t.name, String(Number(t.price))]))

  return (
    <div className="min-h-screen bg-[#f6f9fe] pb-32">
      <BookingHeader step={1} title={ev.title} subtitle={slot ? `${ev.venue_name} | ${dateLong(slot.date)} | ${time12(slot.start_time)}` : ev.venue_name} onBack={() => nav(`/book/${slug}`)} />
      <div className="mx-auto max-w-[980px] px-3 pt-5 md:px-6">
        <h2 className="text-center text-[18px] font-semibold text-[#1e3a8a]">Choose Your Seats</h2>
        <p className="text-center text-[12px] text-gray-600">Pick one seat for each ticket – only seats in your ticket categories can be picked.</p>
        <div className="mx-auto mt-4 flex flex-wrap justify-center gap-2 text-[12px]" data-testid="seat-needs">
          {Object.entries(need).map(([c, n]) => (
            <span key={c} className={clsx('rounded-full border px-3 py-1', count(c) === n ? 'border-green-500 bg-green-50 text-green-700' : 'border-gray-300 bg-white text-gray-700')}>
              {c}: {count(c)}/{n}
            </span>
          ))}
        </div>
        <div className="mt-4 rounded-lg bg-white p-3 shadow-card md:p-5">
          <SeatMapView plan={plan} prices={prices} picking={{
            picked: picked.map((p) => p.key), taken,
            canPick: (cat) => count(cat) < (need[cat] || 0),
            onToggle: toggle,
          }} />
          <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-gray-600">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] border border-gray-500 bg-white" /> Available</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-[#2a3fd0]" /> Selected</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-gray-300" /> Booked</span>
          </div>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-[78px] max-w-[850px] items-center justify-between gap-3 px-5">
          <div className="min-w-0">
            <p className="text-[12px] text-gray-500">{picked.length} of {total} seat{total === 1 ? '' : 's'} selected</p>
            <p className="truncate text-[15px] font-semibold" data-testid="picked-seats">{picked.map((p) => p.key).join(', ') || '—'}</p>
          </div>
          <button onClick={proceed} disabled={!done} className="h-12 w-[52%] max-w-[236px] shrink-0 rounded-md bg-[#1747c2] text-[15px] font-medium text-white hover:bg-[#123a9e] disabled:bg-gray-300">
            {ev.is_free ? 'Register' : 'Your Details & Pay'}
          </button>
        </div>
      </div>
    </div>
  )
}
