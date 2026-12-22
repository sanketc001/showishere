import clsx from 'clsx'
import { Check, ChevronLeft, ShieldCheck } from 'react-bootstrap-icons'
import { useNavigate } from 'react-router-dom'
import { isSeatPlan, type SeatPlan } from '../../components/SeatMapView'
import type { EventDetail } from '../../lib/types'

/** `seats`: Select your seat – the seats picked on the seat map, e.g. ["A-4", "A-5"]. */
export type Selection = { slot?: number; items: Record<number, number>; seats?: string[] }

const key = (slug: string) => `sih_sel_${slug}`
export const loadSelection = (slug: string): Selection | null => {
  try { return JSON.parse(sessionStorage.getItem(key(slug)) || 'null') } catch { return null }
}
export const saveSelection = (slug: string, s: Selection) => sessionStorage.setItem(key(slug), JSON.stringify(s))
export const clearSelection = (slug: string) => sessionStorage.removeItem(key(slug))
export const itemsArray = (s: Selection) => Object.entries(s.items).filter(([, q]) => q > 0).map(([id, qty]) => ({ ticket_type: Number(id), qty }))

/** The seat map buyers pick seats on for a date & time ("Select your seat" events only). */
export function slotSeatPlan(ev: EventDetail, slotId?: number): SeatPlan | null {
  if (ev.seat_mode !== 'select') return null
  const slot = ev.slots.find((s) => s.id === slotId)
  if (slot && isSeatPlan(slot.seat_map_layout)) return slot.seat_map_layout
  return ev.slots.length === 1 && isSeatPlan(ev.seat_map_layout) ? ev.seat_map_layout : null
}

export function Dots({ className = '' }: { className?: string }) {
  return (
    <div className={clsx('pointer-events-none absolute grid grid-cols-4 gap-2.5', className)} aria-hidden="true">
      {Array.from({ length: 16 }).map((_, i) => <span key={i} className="h-1 w-1 rounded-full bg-[#c5d3ea]" />)}
    </div>
  )
}

export function Wave({ className = '' }: { className?: string }) {
  return (
    <svg className={clsx('pointer-events-none absolute', className)} width="220" height="120" viewBox="0 0 220 120" fill="none" aria-hidden="true">
      {Array.from({ length: 14 }).map((_, i) => (
        <path key={i} d={`M0 ${90 - i * 2} C 50 ${20 + i * 3}, 110 ${10 + i * 2}, 220 ${60 + i}`} stroke="#c9daf3" strokeOpacity={0.55} strokeWidth="0.8" />
      ))}
    </svg>
  )
}

export function BookingHeader({ step, title, subtitle, onBack }: { step?: 1 | 2; title?: string; subtitle?: string; onBack?: () => void }) {
  const nav = useNavigate()
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex h-[52px] max-w-[1240px] items-center gap-3 px-3 md:px-24">
        <button aria-label="Back" onClick={onBack || (() => nav(-1))} className="p-1.5 text-gray-700"><ChevronLeft size={16} /></button>
        {title && (
          <div className="min-w-0 md:mr-auto">
            <p className="truncate text-[14px] font-medium">{title}</p>
            {subtitle && <p className="hidden truncate text-[12px] text-gray-700 md:block">{subtitle}</p>}
          </div>
        )}
        {step && (
          <div className={clsx('mx-auto hidden items-center gap-16 text-[13px] md:flex', title && 'md:mx-0 md:mr-auto')}>
            <span className={clsx('flex items-center gap-2', step === 1 ? 'font-medium text-[#2a3fd0]' : 'text-gray-500')}>
              {step > 1 ? <span className="grid h-5 w-5 place-items-center rounded-full bg-gray-100 text-[#2a3fd0]"><Check size={14} /></span>
                : <span className="grid h-5 w-5 place-items-center rounded-full bg-[#2a3fd0] text-[11px] text-white">1</span>}
              Ticket
            </span>
            <span className={clsx('flex items-center gap-2', step === 2 ? 'font-medium text-[#2a3fd0]' : 'text-gray-500')}>
              <span className={clsx('grid h-5 w-5 place-items-center rounded-full border text-[11px]', step === 2 ? 'border-[#2a3fd0] text-[#2a3fd0]' : 'border-gray-400')}>2</span>
              Your Details &amp; Pay
            </span>
          </div>
        )}
        <span className="ml-auto hidden items-center gap-2 text-[13px] text-gray-600 md:flex md:ml-0"><ShieldCheck className="text-[#2a3fd0]" /> 100% Secure</span>
      </div>
      {step && (
        <div className="flex items-center gap-4 border-t border-line px-4 py-1.5 text-[10px] md:hidden">
          <span className={clsx('flex items-center gap-1.5', step === 1 ? 'text-[#2a3fd0]' : 'text-gray-500')}>
            <span className={clsx('grid h-4 w-4 place-items-center rounded-full text-[9px]', step > 1 ? 'bg-gray-400 text-white' : 'bg-[#2a3fd0] text-white')}>{step > 1 ? <Check /> : 1}</span> Ticket
          </span>
          <span className={clsx('flex items-center gap-1.5', step === 2 ? 'text-[#2a3fd0]' : 'text-gray-500')}>
            <span className={clsx('grid h-4 w-4 place-items-center rounded-full text-[9px]', step === 2 ? 'bg-[#2a3fd0] text-white' : 'border border-gray-400')}>2</span> Your Details &amp; Pay
          </span>
        </div>
      )}
    </header>
  )
}
