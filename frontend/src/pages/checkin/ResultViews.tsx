import clsx from 'clsx'
import { ArrowRight, Calendar3, CheckLg, ExclamationLg, Flag, ShieldFillCheck, Ticket, XLg } from 'react-bootstrap-icons'
import { Spinner } from '../../components/ui'
import { parseDate, time12 } from '../../lib/format'
import { Letter, timeOf, type TicketInfo } from './shared'

function shortDate(d: string | null) {
  if (!d) return '—'
  const x = parseDate(d)
  return `${x.getDate()} ${x.toLocaleString('en-US', { month: 'short' })} ${x.getFullYear()}`
}

export function AttendeeCard({ t }: { t: TicketInfo }) {
  return (
    <div className="w-full rounded-2xl border border-gray-200 bg-slate-50/70 p-4 text-left shadow-sm">
      <div className="flex items-center gap-3 border-b border-gray-200 pb-3">
        <Letter name={t.name} size={52} />
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold">{t.name}</p>
          <p className="text-sm text-gray-700">{t.ticket_type} <span className="mx-1">•</span> {t.mode}</p>
        </div>
      </div>
      <div className="flex gap-3 border-b border-gray-200 py-3">
        <Calendar3 className="mt-1 shrink-0 text-gray-600" />
        <div>
          <p className="text-[11px] font-medium tracking-wider text-gray-500">EVENT</p>
          <p className="font-medium">{t.event}</p>
        </div>
      </div>
      <div className="flex pt-3">
        <div className="flex flex-1 gap-3">
          <Calendar3 className="mt-1 shrink-0 text-gray-600" />
          <div>
            <p className="text-[11px] font-medium tracking-wider text-gray-500">DATE & TIME</p>
            <p className="font-medium">{shortDate(t.date)} <span className="mx-0.5">•</span> {time12(t.time)}</p>
          </div>
        </div>
        <div className="flex gap-2 border-l border-gray-200 pl-3">
          <Ticket className="mt-1 shrink-0 text-gray-600" />
          <div>
            <p className="text-[11px] font-medium tracking-wider text-gray-500">TICKET</p>
            <p className="font-medium">{t.count} Ticket</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export function PendingView({ t, onAllow, onFlag, busy }: { t: TicketInfo; onAllow: () => void; onFlag: () => void; busy: 'allow' | 'flag' | null }) {
  return (
    <div className="animate-fade flex flex-col items-center px-5 pb-6 pt-8 text-center">
      <span className="animate-pop grid h-24 w-24 place-items-center rounded-full bg-orange-500 text-white shadow-[0_8px_24px_rgba(249,115,22,.35)]">
        <ExclamationLg size={56} />
      </span>
      <h2 className="mt-4 text-2xl font-semibold text-orange-500">Check In Pending</h2>
      <p className="mb-5 text-gray-600">Ticket verified. Ready for entry.</p>
      <AttendeeCard t={t} />
      <div className="mt-4 flex w-full items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-3 text-left">
        <ShieldFillCheck size={30} className="shrink-0 text-green-600" />
        <div>
          <p className="font-semibold text-green-700">Ticket Verified</p>
          <p className="text-xs text-gray-600">Event, category and gate matched.</p>
        </div>
      </div>
      <button onClick={onAllow} disabled={!!busy} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand text-base font-semibold tracking-wide text-white shadow-md transition hover:bg-brand-dark disabled:opacity-60">
        {busy === 'allow' ? <Spinner /> : <>ALLOW ENTRY <ArrowRight /></>}
      </button>
      <button onClick={onFlag} disabled={!!busy} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-brand text-sm font-medium text-brand hover:bg-tint disabled:opacity-60">
        {busy === 'flag' ? <Spinner className="h-4 w-4" /> : <><Flag /> Flag</>}
      </button>
    </div>
  )
}

export function SuccessView({ t, gate, onNext }: { t: TicketInfo; gate?: string; onNext: () => void }) {
  return (
    <div className="animate-fade flex flex-col items-center px-5 pb-6 pt-8 text-center">
      <div className="relative grid h-36 w-36 place-items-center">
        {Array.from({ length: 8 }).map((_, i) => (
          <span
            key={i}
            className="absolute left-1/2 top-1/2 h-3 w-1 rounded-full"
            style={{
              background: i % 2 ? '#1a5ee8' : '#16a34a',
              transform: `translate(-50%,-50%) rotate(${i * 45 + 20}deg) translateY(-66px)`,
              animation: `pop .5s ${0.15 + i * 0.03}s ease-out both`,
            }}
          />
        ))}
        <span className="grid h-28 w-28 place-items-center rounded-full bg-green-100">
          <span className="animate-pop grid h-20 w-20 place-items-center rounded-full bg-green-600 text-white shadow-lg">
            <CheckLg size={48} />
          </span>
        </span>
      </div>
      <h2 className="mb-5 mt-3 text-2xl font-semibold text-green-600">Checked In Successfully</h2>
      <AttendeeCard t={t} />
      <div className="mt-4 flex w-full items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-3 text-left">
        <ShieldFillCheck size={30} className="shrink-0 text-green-600" />
        <div>
          <p className="font-semibold text-green-700">Valid Ticket</p>
          <p className="text-xs text-gray-600">Check In completed at {timeOf(t.checked_in_at)}{(t.gate || gate) ? ` (${t.gate || gate})` : ''}</p>
        </div>
      </div>
      <button onClick={onNext} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-accent font-semibold text-white hover:bg-accent-dark">
        Scan next ticket
      </button>
    </div>
  )
}

export function AlertCard({ kind, t, onClose }: { kind: 'already' | 'invalid' | 'wrong_gate'; t: TicketInfo | null; onClose?: () => void }) {
  const cfg = {
    already: {
      wrap: 'border-amber-200 bg-amber-50', icon: 'bg-orange-500', title: 'text-gray-900', Icon: ExclamationLg,
      head: 'Already Checked In',
      text: t?.checked_in_at ? `This QR was scanned at ${timeOf(t.checked_in_at)}${t.gate ? ` (${t.gate})` : ''}` : 'This ticket has already been used.',
    },
    invalid: { wrap: 'border-red-200 bg-red-50', icon: 'bg-red-600', title: 'text-red-600', Icon: XLg, head: 'Invalid Ticket', text: 'Scan failed, invalid or expired ticket.' },
    wrong_gate: {
      wrap: 'border-red-200 bg-orange-50', icon: 'bg-orange-600', title: 'text-orange-700', Icon: XLg,
      head: 'Not allowed at this gate', text: t ? `${t.name} holds a ${t.ticket_type} ticket. Please direct them to the right gate.` : 'This ticket type is not assigned to your gate.',
    },
  }[kind]
  return (
    <div role="alert" className={clsx('animate-slide-up flex items-center gap-3 rounded-xl border p-4 shadow-sm', cfg.wrap)}>
      <span className={clsx('grid h-11 w-11 shrink-0 place-items-center rounded-full text-white', cfg.icon)}><cfg.Icon size={22} /></span>
      <div className="min-w-0 flex-1">
        <p className={clsx('text-lg font-semibold', cfg.title)}>{cfg.head}</p>
        <p className="text-sm text-gray-600">{cfg.text}</p>
      </div>
      {onClose && (
        <button aria-label="Dismiss" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-gray-500 hover:bg-white/70"><XLg size={14} /></button>
      )}
    </div>
  )
}
