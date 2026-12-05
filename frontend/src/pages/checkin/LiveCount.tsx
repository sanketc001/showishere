import { useQuery } from '@tanstack/react-query'
import { CheckLg, Clock } from 'react-bootstrap-icons'
import { ErrorState, PageLoader } from '../../components/ui'
import { parseDate } from '../../lib/format'
import { PhoneFrame, StaffHeader, TabBar, timeOf, useMe, useStaffApi, type TicketInfo } from './shared'

type Stats = {
  total: number
  checked_in: number
  remaining: number
  percent: number
  by_type: { name: string; total: number; checked_in: number; percent: number }[]
  recent: TicketInfo[]
  last_10_min: number
  gate_count: number
}

function Ring({ value, total }: { value: number; total: number }) {
  const r = 62
  const c = 2 * Math.PI * r
  const pct = total ? value / total : 0
  return (
    <div className="relative h-40 w-40 shrink-0">
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
        <circle cx="80" cy="80" r={r} fill="none" stroke="#dcfce7" strokeWidth="14" />
        <circle
          cx="80" cy="80" r={r} fill="none" stroke="#16a34a" strokeWidth="14" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .8s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold">{value}</span>
        <span className="text-xs text-gray-600">Checked In</span>
      </div>
    </div>
  )
}

export default function LiveCount() {
  const call = useStaffApi()
  const { data: me } = useMe()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['checkin', 'stats'],
    queryFn: () => call<Stats>('/checkin/stats'),
    refetchInterval: 10_000,
  })
  const d = me?.event.date ? parseDate(me.event.date) : null

  return (
    <PhoneFrame>
      <StaffHeader back="/checkin/home" />
      <main className="flex-1 overflow-y-auto bg-white px-4 py-5">
        <h1 className="text-lg font-semibold">Live Check-in Count</h1>
        <p className="text-xs text-gray-500">
          {me?.event.title}{d ? ` · ${d.toLocaleString('en-US', { month: 'short' })} ${d.getDate()}, ${d.getFullYear()}` : ''}
        </p>
        {isLoading ? <PageLoader /> : error ? <ErrorState message={(error as Error).message} onRetry={() => refetch()} /> : data && (
          <>
            <section className="mt-4 flex items-center gap-4 rounded-2xl border border-gray-200 p-4 shadow-sm">
              <Ring value={data.checked_in} total={data.total} />
              <dl className="flex-1 space-y-3 border-l border-gray-200 pl-4">
                <div><dt className="sr-only">Total</dt><dd className="text-xl font-semibold">{data.total}</dd><p className="text-xs text-gray-500">Total Attendees</p></div>
                <div><dt className="sr-only">Remaining</dt><dd className="text-xl font-semibold">{data.remaining}</dd><p className="text-xs text-gray-500">Remaining</p></div>
                <div><dt className="sr-only">Progress</dt><dd className="text-xl font-semibold">{data.percent}%</dd><p className="text-xs text-gray-500">Progress</p></div>
              </dl>
            </section>

            <section className="mt-5 space-y-3">
              {data.by_type.map((t) => (
                <div key={t.name} className="grid grid-cols-[72px_56px_1fr_36px] items-center gap-2 text-xs">
                  <span className="truncate font-semibold">{t.name}</span>
                  <span className="text-gray-500">{t.checked_in} / {t.total}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-gray-100">
                    <span className="block h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${t.percent}%` }} />
                  </span>
                  <span className="text-right text-gray-500">{t.percent}%</span>
                </div>
              ))}
              {!data.by_type.length && <p className="text-sm text-gray-500">No tickets assigned yet.</p>}
            </section>

            <section className="mt-6 border-t border-gray-100 pt-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-brand"><Clock /> Recent Activity</h2>
              <ul className="mt-2 divide-y divide-gray-100">
                {data.recent.map((t) => (
                  <li key={t.code} className="flex items-center gap-3 py-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-green-500 text-green-600"><CheckLg size={14} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.name}</p>
                      <p className="text-xs text-gray-500">{t.ticket_type} · {t.mode}</p>
                    </div>
                    <span className="text-xs text-gray-500">{timeOf(t.checked_in_at)}</span>
                  </li>
                ))}
                {!data.recent.length && <li className="py-6 text-center text-sm text-gray-500">No check-ins yet.</li>}
              </ul>
            </section>
          </>
        )}
      </main>
      <TabBar />
    </PhoneFrame>
  )
}
