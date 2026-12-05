import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { dateRange, dayShort, inr, monthShort, dayNum, time12 } from '../lib/format'
import type { EventCard as Ev } from '../lib/types'

export function Ribbon({ kind }: { kind: Ev['badges']['ribbon'] }) {
  if (!kind) return null
  return (
    <span className={clsx(
      'absolute right-0 top-0 z-10 rounded-bl-md px-2 py-[3px] text-[10px] font-semibold uppercase tracking-wider',
      kind === 'promoted' ? 'bg-hot text-white' : 'bg-trend text-ink',
    )}>
      {kind}
    </span>
  )
}

export function StatusText({ status, className = '' }: { status: Ev['badges']['status']; className?: string }) {
  if (!status) return null
  return (
    <span className={clsx('whitespace-nowrap', status === 'going_fast' ? 'text-going' : 'text-hot', className)}>
      {status === 'going_fast' ? 'Going Fast' : 'Sales end soon'}
    </span>
  )
}

export function priceLabel(ev: Pick<Ev, 'is_free' | 'min_price'>) {
  if (ev.is_free || Number(ev.min_price) === 0) return 'Free'
  return ev.min_price ? `${inr(ev.min_price)} onwards` : ''
}

export default function EventCard({ ev, variant = 'home', className = '' }: { ev: Ev; variant?: 'home' | 'compact'; className?: string }) {
  return (
    <Link
      to={`/event/${ev.slug}`}
      className={clsx('group relative flex flex-col overflow-hidden rounded-[10px] bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift', className)}
    >
      <Ribbon kind={ev.badges.ribbon} />
      <div className="relative aspect-[600/760] overflow-hidden bg-gray-100">
        <img src={ev.thumbnail} alt={ev.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        <span className="perforated-bottom absolute inset-x-0 bottom-0 h-2" />
      </div>
      {variant === 'home' ? (
        <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-2">
          <h3 className="line-clamp-1 text-[15px] font-medium text-ink">{ev.title}</h3>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-gray-500">{ev.venue_name}, {ev.city}</p>
          <p className="mt-2 text-right text-[11.5px] text-ink">{priceLabel(ev)}</p>
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[10.5px]">
            <span className="line-clamp-1 text-brand">{dateRange(ev.start, ev.end)}</span>
            <StatusText status={ev.badges.status} />
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-2">
          <h3 className="line-clamp-1 text-[14px] font-medium text-ink">{ev.title}</h3>
          {ev.start && (
            <p className="mt-2 text-[11px] text-ink">
              {dayNum(ev.start.date)} {monthShort(ev.start.date)} · {dayShort(ev.start.date)} · {time12(ev.start.time, true).toLowerCase()}
            </p>
          )}
          <p className="mt-1 line-clamp-1 text-[11px] text-gray-500">{ev.venue_name}, {ev.city}</p>
          <div className="mt-auto flex items-center justify-between border-t border-gray-100 pt-2 text-[12px]">
            <span className="font-medium">{priceLabel(ev)}</span>
            <StatusText status={ev.badges.status} />
          </div>
        </div>
      )}
    </Link>
  )
}

export function EventCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[10px] bg-white shadow-card">
      <div className="aspect-[600/760] animate-pulse bg-gray-200" />
      <div className="space-y-2 p-3">
        <div className="h-3 w-3/4 animate-pulse rounded bg-gray-200" />
        <div className="h-2.5 w-1/2 animate-pulse rounded bg-gray-100" />
        <div className="h-2.5 w-full animate-pulse rounded bg-gray-100" />
      </div>
    </div>
  )
}
