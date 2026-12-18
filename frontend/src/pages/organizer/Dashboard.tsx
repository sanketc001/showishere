import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useRef, useState } from 'react'
import { CalendarCheck, CaretDownFill, CaretUpFill, ChevronLeft, ChevronRight, CurrencyRupee, PlusCircleFill, Search, TicketPerforated } from 'react-bootstrap-icons'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ErrorState, PageLoader, Pagination, StatusPill } from '../../components/ui'
import { api, qs } from '../../lib/api'
import { inr, initials, parseDate, time12 } from '../../lib/format'
import { canCreateEvent, CHART_COLORS, Panel, TOOLTIP_PROPS } from './shared'
import type { PageMeta } from './types'

type Dash = {
  organizer: { name: string; kyc_status: string }
  wallet: number
  kpis: { total_tickets: number; total_tickets_added: number; tickets_sold: number; sold_change: number; revenue: number; revenue_change: number }
  completion: { id: number; title: string; percent: number; buyers: string[]; buyer_count: number }[]
  donut: { sold: number; available: number; events: { name: string; value: number }[] }
  sales_by_day: { types: string[]; days: Record<string, number | string>[] }
  calendar: { title: string; date: string; start: string; end: string | null; venue: string }[]
  counts?: Record<string, number>
}

type Buyer = { code: string; name: string; email: string; phone: string; ticket_type: string; event: string; date: string; status: string }

const PASTEL = [
  { bg: 'bg-[#cdeccf]', bar: 'bg-green-500' },
  { bg: 'bg-[#f6c3a6]', bar: 'bg-orange-500' },
  { bg: 'bg-[#a9d3ee]', bar: 'bg-blue-600' },
]
const CAL_COLORS = ['border-violet-500 bg-violet-50 text-violet-700', 'border-pink-500 bg-pink-50 text-pink-700', 'border-emerald-500 bg-emerald-50 text-emerald-700', 'border-blue-500 bg-blue-50 text-blue-700']

function Kpi({ icon, label, value, delta, sub }: { icon: React.ReactNode; label: string; value: string; delta: number; sub: string }) {
  const up = delta >= 0
  return (
    <div className="rounded-xl border border-gray-300 bg-white p-5">
      <p className="flex items-center gap-2 text-sm text-gray-600"><span className="text-brand">{icon}</span>{label}<CaretDownFill size={10} className="text-gray-500" /></p>
      <div className="mt-4 flex items-end justify-between gap-2">
        <span className="text-2xl font-semibold tracking-tight text-gray-900">{value}</span>
        <div className="flex items-center gap-2 text-[11px] text-gray-400">
          <span className={clsx('grid h-5 w-5 place-items-center rounded-full', up ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500')}>{up ? <CaretUpFill size={9} /> : <CaretDownFill size={9} />}</span>
          <span>{up ? 'Up' : 'Down'} <b className={up ? 'text-green-600' : 'text-red-500'}>{Math.abs(delta)}%</b><br />{sub}</span>
        </div>
      </div>
    </div>
  )
}

function BuyersList() {
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [month, setMonth] = useState('')
  const [page, setPage] = useState(1)
  const { data, isFetching } = useQuery({
    queryKey: ['org', 'buyers', q, type, month, page],
    queryFn: () => api<{ results: Buyer[]; meta: PageMeta; ticket_types: string[] }>(`/org/buyers${qs({ q, ticket_type: type, month, page })}`),
    placeholderData: keepPreviousData,
  })
  return (
    <Panel className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <h3 className="font-semibold">Buyers List</h3>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-md border border-gray-300 px-3 py-1.5 text-xs">
            <Search className="text-gray-400" />
            <input className="w-48 outline-none" placeholder="Search ticket id, type, name, etc" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          </label>
          <select className="rounded-md border border-gray-300 px-2 py-1.5 text-xs" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }} aria-label="Ticket type">
            <option value="">Ticket Type</option>
            {data?.ticket_types.map((t) => <option key={t}>{t}</option>)}
          </select>
          <input type="month" className="rounded-md border border-gray-300 px-2 py-1 text-xs" value={month} onChange={(e) => { setMonth(e.target.value); setPage(1) }} aria-label="Month" />
        </div>
      </div>
      <div className="mt-4 overflow-x-auto px-5">
        <table className={clsx('w-full min-w-[760px] text-left text-xs', isFetching && 'opacity-60')}>
          <thead className="bg-tint text-[11px] font-semibold text-gray-700">
            <tr>{['Ticket ID', 'Name', 'Email', 'Phone Number', 'Ticket Type', 'Date & Time', 'Status'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
          </thead>
          <tbody>
            {data?.results.map((b) => (
              <tr key={b.code} className="border-b border-gray-100 text-gray-600">
                <td className="px-3 py-3 font-medium text-gray-700">{b.code}</td>
                <td className="px-3 py-3">{b.name || '—'}</td>
                <td className="px-3 py-3">{b.email || '—'}</td>
                <td className="px-3 py-3">{b.phone || '—'}</td>
                <td className="px-3 py-3">{b.ticket_type}</td>
                <td className="whitespace-nowrap px-3 py-3">{new Date(b.date).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}</td>
                <td className="px-3 py-3"><StatusPill status={b.status} /></td>
              </tr>
            ))}
            {data && !data.results.length && <tr><td colSpan={7} className="py-10 text-center text-muted">No buyers found.</td></tr>}
          </tbody>
        </table>
      </div>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-gray-500">
          <span>Show <b className="text-gray-700">{data.results.length}</b> of {data.meta.total} results</span>
          <Pagination page={data.meta.page} pages={data.meta.pages} onChange={setPage} />
        </div>
      )}
    </Panel>
  )
}

/** Every active event as a card in a horizontal slider (three visible on a wide screen). */
function ActiveEvents({ items }: { items: Dash['completion'] }) {
  const track = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth, behavior: 'smooth' })
  if (!items.length) {
    return <div className="flex items-center justify-center rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-muted">Your live events will show progress here.</div>
  }
  return (
    <section className="relative min-w-0" aria-label="Active events">
      <div ref={track} data-testid="active-events" className="scrollbar-none flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth">
        {items.map((c, i) => (
          <Link to={`/organizer/events/${c.id}`} key={c.id} data-event={c.title}
            className={clsx('flex min-h-40 w-[calc((100%-2rem)/3)] min-w-[9.5rem] shrink-0 snap-start flex-col justify-end rounded-2xl p-4 transition hover:shadow-card', PASTEL[i % 3].bg)}>
            <p className="line-clamp-1 text-xs text-gray-700">{c.title}</p>
            <div className="mt-2 flex -space-x-2">
              {c.buyers.slice(0, 4).map((b, j) => (
                <span key={j} className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-white/80 text-[10px] font-semibold text-gray-700">{initials(b)}</span>
              ))}
              {c.buyer_count > 4 && <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-white text-[9px] text-gray-500">+{c.buyer_count - 4}</span>}
            </div>
            <div className="mt-4 flex justify-between text-[11px] text-gray-700"><span>Event Completion</span><span>{c.percent}%</span></div>
            <div className="mt-1 h-1 rounded-full bg-white/70"><div className={clsx('h-full rounded-full', PASTEL[i % 3].bar)} style={{ width: `${c.percent}%` }} /></div>
          </Link>
        ))}
      </div>
      {items.length > 3 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-xs text-gray-500">
          <span>{items.length} active events</span>
          <button type="button" aria-label="Previous events" className="grid h-7 w-7 place-items-center rounded-full border border-gray-300 bg-white hover:bg-gray-50" onClick={() => scroll(-1)}><ChevronLeft size={12} /></button>
          <button type="button" aria-label="Next events" className="grid h-7 w-7 place-items-center rounded-full border border-gray-300 bg-white hover:bg-gray-50" onClick={() => scroll(1)}><ChevronRight size={12} /></button>
        </div>
      )}
    </section>
  )
}

export default function Dashboard() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['org', 'dashboard'], queryFn: () => api<Dash>('/org/dashboard') })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState message={(error as Error)?.message || 'Could not load dashboard'} onRetry={refetch} />
  const k = data.kpis
  const donutData = [
    ...data.donut.events.map((e) => ({ name: e.name, value: e.value })),
    ...(data.donut.available ? [{ name: 'Available', value: data.donut.available }] : []),
  ]
  const today = new Date()
  const gate = canCreateEvent(data.organizer.kyc_status, Object.values(data.counts || {}).reduce((a, b) => a + b, 0))
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_250px]">
      <div className="min-w-0">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
          <div className="flex flex-col justify-center py-2">
            <h2 className="text-xl text-gray-900">Add Event</h2>
            <p className="mt-1 text-xs leading-relaxed text-gray-500">Create an event on ShowIsHere.<br />Give event attendees a better event experience.</p>
            {gate.ok ? (
              <Link to="/organizer/events/new" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-accent hover:underline">
                <PlusCircleFill size={22} /> CREATE NEW EVENT
              </Link>
            ) : (
              <span title={gate.reason} aria-disabled="true" className="mt-4 inline-flex cursor-not-allowed items-center gap-2 text-xs font-semibold tracking-wide text-gray-400">
                <PlusCircleFill size={22} /> CREATE NEW EVENT
              </span>
            )}
            {!gate.ok && <p className="mt-1 text-[11px] text-gray-400">{gate.reason}</p>}
          </div>
          <ActiveEvents items={data.completion} />
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <Kpi icon={<TicketPerforated />} label="Total Tickets" value={k.total_tickets.toLocaleString('en-IN')} delta={k.total_tickets_added ? 1 : 0} sub={`Update +${k.total_tickets_added}`} />
          <Kpi icon={<TicketPerforated />} label="Tickets Sold" value={k.tickets_sold.toLocaleString('en-IN')} delta={k.sold_change} sub="from last week" />
          <Kpi icon={<CurrencyRupee />} label="Total Revenue" value={inr(k.revenue)} delta={k.revenue_change} sub="this week" />
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.6fr]">
          <Panel title={<span>Total Ticket <span className="font-normal text-gray-400">/ Ticket Type</span></span>}>
            <div className="relative h-60">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={donutData} dataKey="value" innerRadius={62} outerRadius={92} paddingAngle={1} stroke="none">
                    {donutData.map((d, i) => <Cell key={i} fill={d.name === 'Available' ? '#e5e7eb' : CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip {...TOOLTIP_PROPS} formatter={(v, n) => [`${v} tickets`, String(n)]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-semibold">{data.donut.sold.toLocaleString('en-IN')} <span className="text-xs font-normal text-gray-400">/ {data.donut.available}</span></span>
                <span className="text-xs text-gray-600">Sold / <span className="text-gray-400">Available</span></span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 px-5 pb-5 text-xs text-gray-600">
              {data.donut.events.map((e, i) => (
                <span key={e.name} className="flex items-center gap-2 truncate" title={e.name}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  <span className="truncate">{e.name}</span>
                </span>
              ))}
            </div>
          </Panel>
          <Panel title="Ticket Sales Analytics">
            <div className="h-72 px-2 pb-4 pt-2">
              <ResponsiveContainer>
                <BarChart data={data.sales_by_day.days} barGap={2}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#eef0f4" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={30} allowDecimals={false} />
                  <Tooltip {...TOOLTIP_PROPS} cursor={{ fill: '#f4f7fc' }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  {data.sales_by_day.types.map((t, i) => (
                    <Bar key={t} dataKey={t} fill={['#a033c9', '#b3a21f', '#1e2aa8'][i % 3]} radius={[4, 4, 0, 0]} maxBarSize={8} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
        <BuyersList />
      </div>

      <aside className="space-y-6">
        <div className="rounded-lg bg-accent p-6 text-white shadow-card">
          <p className="text-base font-semibold">Your Wallet</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{inr(data.wallet, 2)}</p>
          <Link to="/organizer/paycheque" className="mt-3 inline-block text-xs text-white/80 hover:text-white">View paycheque →</Link>
        </div>
        <div>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-500">Calendar</p>
              <p className="text-[15px] text-gray-900">{today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-lg border border-blue-200 text-accent"><CalendarCheck size={20} /></span>
          </div>
          <div className="mt-4 space-y-3">
            {data.calendar.length === 0 && <p className="rounded-lg border border-dashed border-gray-200 p-4 text-center text-xs text-muted">No upcoming event dates.</p>}
            {data.calendar.map((c, i) => (
              <div key={i} className="flex gap-3">
                <div className="w-12 shrink-0 pt-1 text-right text-[10px] leading-tight text-gray-400">
                  {parseDate(c.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}<br />{time12(c.start, true)}
                </div>
                <div className={clsx('flex-1 rounded-r-md border-r-4 px-3 py-2', CAL_COLORS[i % CAL_COLORS.length])}>
                  <p className="line-clamp-1 text-xs font-medium">{c.title}</p>
                  <p className="mt-0.5 text-[10px] opacity-75">{time12(c.start)}{c.end ? ` - ${time12(c.end)}` : ''}</p>
                  {c.venue && <p className="text-[10px] opacity-60">{c.venue}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  )
}
