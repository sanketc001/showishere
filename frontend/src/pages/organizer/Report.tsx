import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import { ArrowClockwise, Download, Megaphone } from 'react-bootstrap-icons'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { EmptyBox, ErrorState, PageLoader } from '../../components/ui'
import { api, download, qs } from '../../lib/api'
import { inr } from '../../lib/format'
import { useToast } from '../../lib/toast'
import { Tabs, TOOLTIP_PROPS } from './shared'

type ReportData = {
  cards: { net_sales: number; net_earnings: number; refunds: number; registrations: number }
  summary: { item: string; qty: number | null; amount: number; bold?: boolean }[]
  by_mode: { online: { qty: number; amount: number }; offline: { qty: number; amount: number } }
  by_type: { name: string; qty: number; amount: number }[]
  events: { id: number; title: string }[]
}

const TYPE_COLORS = ['#3b82f6', '#8b5cf6', '#22c3a6', '#f59e0b', '#ef4444', '#94a3b8', '#ec4899', '#14b8a6', '#6366f1', '#84cc16']

const RAD = Math.PI / 180

/** Percent labels sit just outside the ring, inside the chart box, so nothing is cut off. */
function DonutLabel({ cx, cy, midAngle, outerRadius, percent, fill }: { cx?: number; cy?: number; midAngle?: number; outerRadius?: number; percent?: number; fill?: string }) {
  if (!percent || percent < 0.04 || cx == null || cy == null || midAngle == null || outerRadius == null) return null
  const r = outerRadius + 14
  const x = cx + r * Math.cos(-midAngle * RAD)
  const y = cy + r * Math.sin(-midAngle * RAD)
  return <text x={x} y={y} fill={fill} fontSize={11} textAnchor="middle" dominantBaseline="central">{`${Math.round(percent * 100)}%`}</text>
}

function Donut({ data, center, sub }: { data: { name: string; value: number; color: string }[]; center: string; sub: string }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="relative h-56 w-56 shrink-0" data-testid="donut">
      <ResponsiveContainer>
        <PieChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <Pie data={total ? data : [{ name: 'None', value: 1, color: '#e5e7eb' }]} dataKey="value" innerRadius={50} outerRadius={74} stroke="#fff" strokeWidth={2} startAngle={90} endAngle={-270}
            label={total ? DonutLabel : undefined} labelLine={false} isAnimationActive={false}
          >
            {(total ? data : [{ color: '#e5e7eb' }]).map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
          {total > 0 && <Tooltip {...TOOLTIP_PROPS} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-14 text-center">
        <span className="max-w-full truncate text-sm font-semibold text-gray-900" title={center}>{center}</span>
        <span className="text-[11px] text-gray-500">{sub}</span>
      </div>
    </div>
  )
}

export default function Report() {
  const toast = useToast()
  const [tab, setTab] = useState<'sales' | 'campaigns'>('sales')
  const [event, setEvent] = useState('all')
  const [range, setRange] = useState('all')
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['org', 'report', event, range],
    queryFn: () => api<ReportData>(`/org/report${qs({ event, range })}`),
    placeholderData: keepPreviousData,
  })
  const totalQty = data ? data.by_type.reduce((s, t) => s + t.qty, 0) : 0
  const modeTotal = data ? data.by_mode.online.amount + data.by_mode.offline.amount : 0
  const modeQty = data ? data.by_mode.online.qty + data.by_mode.offline.qty : 0
  const pct = (v: number, t: number) => (t ? Math.round((v * 100) / t) : 0)

  return (
    <div>
      <div className="mb-4 inline-flex rounded-md bg-gray-50 px-3 pt-1">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'sales', label: 'Sales' }, { value: 'campaigns', label: 'Campaigns' }]} className="border-b-0 [&>button]:text-base" />
      </div>
      {tab === 'campaigns' ? (
        <EmptyBox title="No campaigns yet" text="Promote your events with featured placements and newsletters. Contact our team to start your first campaign." action={<a className="btn-outline mt-2" href="mailto:showishereofficial@gmail.com?subject=Promote my event"><Megaphone /> Promote an event</a>} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-md bg-gray-50 px-4 py-4 md:px-16">
            <select className="max-w-full rounded border border-primary/60 bg-white px-3 py-2 text-xs font-medium uppercase text-primary" value={event} onChange={(e) => setEvent(e.target.value)} aria-label="Event">
              <option value="all">ALL EVENTS</option>
              {data?.events.map((e) => <option key={e.id} value={e.id}>{e.title.toUpperCase()}</option>)}
            </select>
            <select className="rounded border border-primary/60 bg-white px-3 py-2 text-xs font-medium text-primary" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Range">
              <option value="all">ALL TIME</option><option value="1">TODAY</option><option value="7">LAST 7 DAYS</option><option value="30">LAST 30 DAYS</option>
            </select>
            <button className="ml-auto rounded-full p-2 text-primary hover:bg-white" onClick={() => refetch()} aria-label="Refresh"><ArrowClockwise className={clsx(isFetching && 'animate-spin')} size={18} /></button>
          </div>
          {isLoading && <PageLoader />}
          {error && <ErrorState message={(error as Error).message} onRetry={refetch} />}
          {data && (
            <div className={clsx('mx-auto max-w-5xl transition', isFetching && 'opacity-60')}>
              <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  [inr(data.cards.net_sales), 'Net Sales'], [inr(data.cards.net_earnings), 'Net Earnings'],
                  [inr(data.cards.refunds), 'Refunds'], [data.cards.registrations.toLocaleString('en-IN'), 'Registration'],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-sm bg-white py-5 text-center shadow-[0_2px_6px_rgba(0,0,0,.08)]">
                    <p className="text-xl text-gray-900">{v}</p>
                    <p className="mt-1 text-lg text-gray-500">{l}</p>
                  </div>
                ))}
              </div>

              <div className="mt-10 rounded-sm bg-white shadow-[0_2px_6px_rgba(0,0,0,.08)]">
                <div className="flex items-center justify-between border-b border-gray-200 px-4 py-4">
                  <h3 className="text-lg text-gray-800">Summary</h3>
                  <button aria-label="Download summary" className="rounded p-1.5 hover:bg-gray-100" onClick={() => download(`/org/report/export${qs({ event, range })}`, 'sales-report.csv').catch((e) => toast(e.message, 'error'))}><Download /></button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-sm">
                    <thead className="text-xs text-gray-500"><tr><th className="px-4 py-3 text-left font-medium">Item</th><th className="px-4 py-3 text-right font-medium">Quantity</th><th className="px-4 py-3 text-right font-medium">Amount (INR)</th></tr></thead>
                    <tbody>
                      {data.summary.map((r) => (
                        <tr key={r.item} className={clsx('border-t border-gray-200', r.bold && 'font-semibold')}>
                          <td className="px-4 py-2.5">{r.item}</td>
                          <td className="px-4 py-2.5 text-right">{r.qty ?? ''}</td>
                          <td className="px-4 py-2.5 text-right">{Number(r.amount).toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-10 grid gap-4 lg:grid-cols-2">
                <div className="min-w-0 overflow-hidden rounded-md border border-gray-300 bg-white p-6">
                  <h3 className="text-sm font-semibold text-gray-800">Ticket Sales by Mode</h3>
                  <div className="mt-4 flex min-w-0 flex-col items-center gap-6 sm:flex-row">
                    <Donut
                      center={modeTotal ? inr(modeTotal, 2) : String(modeQty)}
                      sub={modeTotal ? 'Total Sales' : 'Tickets'}
                      data={[
                        { name: 'Online', value: modeTotal ? data.by_mode.online.amount : data.by_mode.online.qty, color: '#1a5ee8' },
                        { name: 'Offline', value: modeTotal ? data.by_mode.offline.amount : data.by_mode.offline.qty, color: '#22c39a' },
                      ]}
                    />
                    <div className="space-y-4 text-xs">
                      {(['online', 'offline'] as const).map((k) => (
                        <div key={k} className="flex gap-2">
                          <span className={clsx('mt-1 h-2.5 w-2.5 rounded-full', k === 'online' ? 'bg-accent' : 'bg-[#22c39a]')} />
                          <div>
                            <p className="capitalize text-gray-700">{k} Sales</p>
                            <p className="text-gray-500">{inr(data.by_mode[k].amount, 2)} ({pct(data.by_mode[k].qty, modeQty)}%) · {data.by_mode[k].qty} tickets</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="min-w-0 overflow-hidden rounded-md border border-gray-300 bg-white p-6">
                  <h3 className="text-sm font-semibold text-gray-800">Sales by Ticket Category</h3>
                  <div className="mt-4 flex min-w-0 flex-col items-center gap-6 sm:flex-row">
                    <Donut center={String(totalQty)} sub="Total Tickets" data={data.by_type.map((t, i) => ({ name: t.name, value: t.qty, color: TYPE_COLORS[i % TYPE_COLORS.length] }))} />
                    <div className="w-full min-w-0 space-y-2.5 text-xs">
                      {data.by_type.length === 0 && <p className="text-gray-400">No ticket sales yet.</p>}
                      {data.by_type.slice(0, 8).map((t, i) => (
                        <div key={t.name} className="flex min-w-0 items-center justify-between gap-3">
                          <span className="flex min-w-0 items-center gap-2 text-gray-700" title={t.name}><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TYPE_COLORS[i % TYPE_COLORS.length] }} /><span className="truncate">{t.name}</span></span>
                          <span className="shrink-0 text-gray-600">{t.qty} ({pct(t.qty, totalQty)}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
