import clsx from 'clsx'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, GeoAlt, ListUl, ReceiptCutoff, StarFill } from 'react-bootstrap-icons'
import { Link, useNavigate } from 'react-router-dom'
import { dayNum, monthShort, time12 } from '../lib/format'
import type { EventDetail } from '../lib/types'

function SlotButton({ active, date, time, onClick, small = false }: { active: boolean; date: string; time: string; onClick: () => void; small?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'rounded-md border text-center leading-tight transition',
        small ? 'px-2 py-1.5 text-[10px]' : 'min-w-[106px] px-4 py-1.5 text-[13px]',
        active ? 'border-[#2a3fd0] bg-[#2a3fd0] text-white' : 'border-gray-200 bg-white text-gray-500 hover:border-[#2a3fd0]/40',
      )}
    >
      {small ? (<><span className="block">{dayNum(date)}</span><span className="block">{monthShort(date)}</span><span className="block text-[8px]">{time12(time, true)}</span></>)
        : (<><span className="block">{dayNum(date)} {monthShort(date)}</span><span className="block">{time12(time)}</span></>)}
    </button>
  )
}

function Tier({ active, name, price, soldOut, onClick, small = false }: { active: boolean; name: string; price: string; soldOut: boolean; onClick: () => void; small?: boolean }) {
  return (
    <button
      disabled={soldOut}
      onClick={onClick}
      className={clsx(
        'flex flex-col items-start rounded-lg border bg-white text-left transition disabled:opacity-40',
        small ? 'px-2.5 py-2' : 'w-[100px] px-3 pb-3 pt-2.5',
        active ? 'border-[#2a3fd0] shadow-[0_0_0_1px_#2a3fd0] ring-0' : 'border-gray-200 hover:border-[#2a3fd0]/40',
      )}
    >
      <span className={clsx('mb-3 grid h-4 w-4 place-items-center rounded-full border', active ? 'border-[#2a3fd0]' : 'border-gray-400')}>
        {active && <span className="h-2.5 w-2.5 rounded-full bg-[#2a3fd0]" />}
      </span>
      <span className={clsx('font-medium uppercase', small ? 'text-[11px]' : 'text-[13.5px]', active ? 'text-[#1e2a8a]' : 'text-gray-800')}>{name}</span>
      <span className={clsx('mt-0.5', small ? 'text-[9.5px]' : 'text-[11.5px]', active ? 'text-[#2a3fd0]' : 'text-gray-600')}>{soldOut ? 'SOLD OUT' : `INR ${Number(price).toLocaleString('en-IN')}`}</span>
    </button>
  )
}

export default function TicketHero({ ev, onPrev, onNext }: { ev: EventDetail; onPrev?: () => void; onNext?: () => void }) {
  const nav = useNavigate()
  const tiers = useMemo(() => ev.ticket_types.slice(0, 5), [ev])
  const [slot, setSlot] = useState(ev.slots[0]?.id)
  const [tier, setTier] = useState(tiers.find((t) => !t.sold_out)?.id)
  const [seats, setSeats] = useState(2)
  useEffect(() => {
    setSlot(ev.slots[0]?.id)
    setTier(tiers.find((t) => !t.sold_out)?.id)
    setSeats(ev.is_free ? 1 : 2)
  }, [ev, tiers])
  const max = Math.min(10, tiers.find((t) => t.id === tier)?.available ?? 10)
  const book = () => nav(`/book/${ev.slug}?slot=${slot ?? ''}&tt=${tier ?? ''}&qty=${Math.max(1, Math.min(seats, max))}`)
  const slots = ev.slots.slice(0, 3)
  const serial = `SIH${String(ev.id).padStart(4, '0')} ${String(ev.interest_count * 7 + 3245).padStart(6, '0')}`

  const seatsInput = (small = false) => (
    <div>
      <p className={clsx('text-gray-700', small ? 'text-[11px]' : 'text-[12.5px]')}>Seats</p>
      <input
        type="number"
        min={1}
        max={max}
        value={seats}
        aria-label="Seats"
        onChange={(e) => setSeats(Math.max(1, Math.min(max, Number(e.target.value) || 1)))}
        className={clsx('mt-1 rounded-md bg-[#eef3fb] text-center font-medium', small ? 'h-10 w-16 text-base' : 'h-[42px] w-[66px] text-lg')}
      />
    </div>
  )

  return (
    <>
      {/* Desktop ticket */}
      <div className="relative hidden md:block">
        <div className="relative flex min-h-[350px] overflow-visible rounded-2xl bg-white shadow-[0_8px_30px_rgba(30,42,120,0.10)]">
          {/* left strip */}
          <div className="relative w-[26px] shrink-0 rounded-l-2xl bg-[#2a3fd0]">
            <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 -rotate-90 items-center gap-3 whitespace-nowrap text-[11px] font-medium tracking-[0.12em] text-white">
              <StarFill size={9} className="rotate-90" /> LIVE EVENT
            </span>
            <span className="absolute -left-[9px] top-10 h-[22px] w-[22px] rounded-full bg-page" />
            <span className="absolute -left-[9px] bottom-10 h-[22px] w-[22px] rounded-full bg-page" />
          </div>
          <div className="flex flex-1 flex-col px-9 py-9">
            <Link to={`/event/${ev.slug}`} className="text-[30px] font-bold leading-tight tracking-tight text-[#1a1f3a] hover:text-[#2a3fd0]">{ev.title}</Link>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-gray-200 pb-3.5">
              {slots.map((s) => <SlotButton key={s.id} active={slot === s.id} date={s.date} time={s.start_time} onClick={() => setSlot(s.id)} />)}
              <span className="mx-3 h-9 w-px bg-gray-200" />
              <GeoAlt className="text-[#2a3fd0]" size={18} />
              <span className="text-[12.5px] font-medium uppercase tracking-wide">{ev.venue_name}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-6">
              {tiers.map((t) => <Tier key={t.id} active={tier === t.id} name={t.name} price={t.price} soldOut={t.sold_out} onClick={() => setTier(t.id)} />)}
            </div>
            <div className="mt-6 flex items-end gap-4">
              {seatsInput()}
              <button onClick={book} disabled={!tier} className="flex h-[42px] items-center gap-3 rounded-md bg-[#2a3fd0] px-5 text-[14px] font-medium text-white hover:bg-[#1f2fa8] disabled:opacity-50">
                <ReceiptCutoff size={16} /> {ev.is_free ? 'Register' : 'Book Tickets'}
              </button>
              <Link to={`/event/${ev.slug}`} className="flex h-[42px] items-center gap-3 rounded-md border border-gray-300 px-5 text-[14px] font-medium text-[#1e2a8a] hover:bg-gray-50">
                <ListUl size={16} className="text-[#2a3fd0]" /> Details
              </Link>
            </div>
          </div>
          {/* image */}
          <div className="relative w-[38%] max-w-[420px] shrink-0 overflow-hidden rounded-r-2xl bg-[#1f2a6b]">
            <img src={ev.banner} alt={ev.title} className="h-full w-full object-cover object-left" />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[8px] tracking-widest text-white/70">{serial}</span>
            <span className="absolute -right-[11px] top-10 h-[22px] w-[22px] rounded-full bg-page" />
            <span className="absolute -right-[11px] bottom-10 h-[22px] w-[22px] rounded-full bg-page" />
          </div>
        </div>
        {(onPrev || onNext) && (
          <>
            <button aria-label="Previous event" onClick={onPrev} className="absolute -left-12 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-gray-300 bg-white text-gray-500 hover:text-ink xl:grid"><ChevronLeft size={14} /></button>
            <button aria-label="Next event" onClick={onNext} className="absolute -right-12 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-gray-300 bg-white text-gray-500 hover:text-ink xl:grid"><ChevronRight size={14} /></button>
          </>
        )}
      </div>

      {/* Mobile ticket */}
      <div className="relative md:hidden">
        <div className="relative overflow-hidden rounded-[18px] bg-white shadow-card">
          <div className="relative flex h-6 items-center justify-center gap-2 bg-[#2a3fd0] text-[10px] tracking-wider text-white">
            <StarFill size={8} /> LIVE EVENT
          </div>
          <span className="absolute left-7 top-0 h-5 w-9 -translate-y-1/2 rounded-full bg-page" />
          <span className="absolute right-7 top-0 h-5 w-9 -translate-y-1/2 rounded-full bg-page" />
          <div className="relative aspect-[16/10] bg-gray-100">
            <img src={ev.banner} alt={ev.title} className="h-full w-full object-cover" />
            {onPrev && <button aria-label="Previous event" onClick={onPrev} className="absolute left-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-black/20 text-white"><ChevronLeft size={12} /></button>}
            {onNext && <button aria-label="Next event" onClick={onNext} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-black/20 text-white"><ChevronRight size={12} /></button>}
          </div>
          <div className="border-t-2 border-dashed border-gray-300 px-4 pb-6 pt-3">
            <Link to={`/event/${ev.slug}`} className="text-[21px] font-semibold leading-tight text-[#1e2a6b]">{ev.title}</Link>
            <p className="mt-2 flex items-center gap-2 text-[9.5px] font-medium uppercase"><GeoAlt className="text-[#2a3fd0]" size={11} /> {ev.venue_name}</p>
            <div className="mt-3 flex gap-1.5 border-b border-gray-200 pb-3">
              {slots.map((s) => <SlotButton key={s.id} small active={slot === s.id} date={s.date} time={s.start_time} onClick={() => setSlot(s.id)} />)}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {tiers.map((t) => <Tier key={t.id} small active={tier === t.id} name={t.name} price={t.price} soldOut={t.sold_out} onClick={() => setTier(t.id)} />)}
            </div>
            <div className="mt-5 flex items-end gap-3">
              {seatsInput(true)}
              <button onClick={book} disabled={!tier} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-[#2a3fd0] text-[14px] font-medium text-white">
                <ReceiptCutoff /> {ev.is_free ? 'Register' : 'Book Tickets'}
              </button>
            </div>
            <Link to={`/event/${ev.slug}`} className="mt-3 inline-flex h-10 items-center gap-3 rounded-md border border-gray-300 px-4 text-[14px] text-[#1e2a8a]">
              <ListUl className="text-[#2a3fd0]" /> Details
            </Link>
          </div>
          <span className="absolute bottom-0 left-7 h-5 w-9 translate-y-1/2 rounded-full bg-page" />
          <span className="absolute bottom-0 right-7 h-5 w-9 translate-y-1/2 rounded-full bg-page" />
        </div>
      </div>
    </>
  )
}
