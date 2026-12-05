import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { BarChartFill, CheckCircleFill, ChevronRight, ExclamationCircleFill, GeoAlt, People, Search } from 'react-bootstrap-icons'
import { useNavigate } from 'react-router-dom'
import { ErrorState, PageLoader } from '../../components/ui'
import { qs } from '../../lib/api'
import { Letter, PhoneFrame, StaffHeader, TabBar, timeOf, useStaffApi, type TicketInfo } from './shared'

type ActivityRes = {
  counts: { all: number; checked: number; pending: number }
  results: TicketInfo[]
  last_10_min: number
  gate: string
  gate_count: number
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'checked', label: 'Checked In' },
  { key: 'pending', label: 'Pending' },
] as const

export default function Activity() {
  const call = useStaffApi()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<'all' | 'checked' | 'pending'>('all')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['checkin', 'activity', filter, term],
    queryFn: () => call<ActivityRes>(`/checkin/activity${qs({ filter, q: term })}`),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  })

  return (
    <PhoneFrame>
      <StaffHeader back="/checkin/home" />
      <main className="flex flex-1 flex-col overflow-hidden bg-white">
        <div className="space-y-3 px-4 pt-4">
          <label className="flex h-12 items-center gap-3 rounded-lg border border-gray-300 px-3 focus-within:border-accent">
            <Search className="text-gray-500" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or code" aria-label="Search attendees" className="h-full w-full bg-transparent text-base" />
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {FILTERS.map((f) => {
              const n = data ? (f.key === 'all' ? data.counts.all : f.key === 'checked' ? data.counts.checked : data.counts.pending) : null
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className={clsx('min-h-11 shrink-0 rounded-full border px-4 text-xs font-medium transition', filter === f.key ? 'border-accent bg-accent text-white' : 'border-gray-200 bg-white text-gray-700')}
                >
                  {f.label}{n !== null ? ` (${n})` : ''}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-3 pt-2">
          {isLoading ? <PageLoader /> : error ? <ErrorState message={(error as Error).message} onRetry={() => refetch()} /> : (
            <ul className="space-y-2.5">
              {data?.results.map((t) => {
                const done = t.status === 'used'
                return (
                  <li key={t.code}>
                    <button
                      onClick={() => !done && navigate(`/checkin/scan?code=${encodeURIComponent(t.code)}`)}
                      className={clsx('flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left shadow-sm transition', !done && 'hover:border-accent/40 active:bg-gray-50')}
                    >
                      <Letter name={t.name} size={44} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{t.name}</p>
                        <p className="truncate text-xs text-gray-500">{t.ticket_type} · {t.mode}</p>
                        {done && t.gate && <p className="flex items-center gap-1 text-xs text-gray-600"><GeoAlt size={11} /> {t.gate}</p>}
                      </div>
                      <div className="shrink-0 text-right">
                        {done && <p className="text-[11px] text-gray-500">{timeOf(t.checked_in_at)}</p>}
                        {done
                          ? <p className="flex items-center gap-1 text-sm font-medium text-green-600"><CheckCircleFill /> Checked In</p>
                          : <p className="flex items-center gap-1 text-sm font-medium text-orange-500"><ExclamationCircleFill /> Pending</p>}
                      </div>
                      <ChevronRight size={14} className="shrink-0 text-gray-400" />
                    </button>
                  </li>
                )
              })}
              {data && !data.results.length && <li className="py-10 text-center text-sm text-gray-500">No attendees found.</li>}
            </ul>
          )}
        </div>

        {data && (
          <div className="mx-4 mb-3 grid grid-cols-2 divide-x divide-indigo-200 rounded-xl bg-indigo-50 p-3 text-xs">
            <div className="flex items-center gap-2 pr-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-indigo-600"><People /></span>
              <div><p className="text-gray-500">Last 10 minutes</p><p className="font-medium">{data.last_10_min} attendees checked in</p></div>
            </div>
            <div className="flex items-center gap-2 pl-3">
              <BarChartFill className="shrink-0 text-indigo-600" size={18} />
              <div><p className="text-gray-500">{data.gate}</p><p className="font-medium">{data.gate_count} checked in</p></div>
            </div>
          </div>
        )}
      </main>
      <TabBar />
    </PhoneFrame>
  )
}
