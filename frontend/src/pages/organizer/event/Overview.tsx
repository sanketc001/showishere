import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Area, AreaChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Avatar, ErrorState, PageLoader } from '../../../components/ui'
import { api } from '../../../lib/api'
import { inr } from '../../../lib/format'
import { eventMode, FrozenNotice, TOOLTIP_PROPS, useEventId, useOrgEvent } from '../shared'

type Overview = {
  event: { id: number; title: string; status: string }
  progress: number
  sale_trend: { this_week: number; prev_week: number; days: { day: string; this: number; prev: number; tickets: number; prev_tickets: number }[] }
  earlybird: { sold: number; total: number; gross: number; is_eb: boolean }
  gross: number
  category: { sold: number; online: number; offline: number }
  recent: { name: string; city: string; amount: number; type: string; qty: number }[]
  recent_week: number
  recent_prev_week: number
  goal: { goal: number; sold: number }
}

function Card({ title, children, className = '', dot = 'border-accent' }: { title: string; children: React.ReactNode; className?: string; dot?: string }) {
  return (
    <section className={clsx('rounded-xl bg-white p-5 shadow-[0_4px_24px_rgba(15,23,42,0.06)]', className)}>
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-800"><span className={clsx('h-2.5 w-2.5 rounded-full border-2', dot)} />{title}</h3>
      {children}
    </section>
  )
}

function Ring({ value, fill, color, label, size = 150 }: { value: number; fill: number; color: string; label: string; size?: number }) {
  const pct = Math.max(0, Math.min(1, fill || 0))
  const data = [{ v: pct }, { v: 1 - pct }]
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="v" innerRadius={size / 2 - 10} outerRadius={size / 2 - 4} startAngle={225} endAngle={-135} stroke="none" cornerRadius={6}>
            <Cell fill={color} /><Cell fill="#eef1f6" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-light text-gray-800">{value}</span>
        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-600">{label}</span>
      </div>
    </div>
  )
}

const spark = (vals: number[]) => vals.map((v, i) => ({ i, v }))

export default function EventOverview() {
  const id = useEventId()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['org', 'event-overview', id], queryFn: () => api<Overview>(`/org/events/${id}/overview`) })
  const { data: ev } = useOrgEvent(id)
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState message={(error as Error)?.message || 'Could not load overview'} onRetry={refetch} />
  const t = data.sale_trend
  const catData = [{ name: 'Online', value: data.category.online }, { name: 'Offline', value: data.category.offline }]
  return (
    <>
    {ev && <FrozenNotice mode={eventMode(ev)} />}
    <div className="grid gap-5 xl:grid-cols-[1.75fr_1fr_1fr]">
      <Card title="Sale Trend" className="xl:col-span-1">
        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex gap-10">
            <div><p className="text-xs text-gray-700">This week:</p><p className="text-2xl font-light text-accent">{inr(t.this_week)}</p></div>
            <div><p className="text-xs text-gray-700">Previous week:</p><p className="text-2xl font-light text-gray-300">{inr(t.prev_week)}</p></div>
          </div>
          <span className="text-xl font-light text-gray-800">this week</span>
        </div>
        <div className="mt-4 h-56">
          <ResponsiveContainer>
            <AreaChart data={t.days} margin={{ left: -10, right: 8 }}>
              <defs>
                <linearGradient id="trend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1a5ee8" stopOpacity={0.25} /><stop offset="100%" stopColor="#1a5ee8" stopOpacity={0} /></linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#f1f3f7" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={10} />
              <YAxis tickLine={false} axisLine={false} fontSize={10} width={50} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
              <Tooltip {...TOOLTIP_PROPS} formatter={(v, n) => [inr(Number(v)), n === 'this' ? 'This week' : 'Previous week']} />
              <Area type="monotone" dataKey="prev" stroke="#9ca3af" strokeDasharray="2 4" fill="none" strokeWidth={1.5} />
              <Area type="monotone" dataKey="this" stroke="#1a5ee8" strokeWidth={2.5} fill="url(#trend)" dot={{ r: 3, fill: '#fff', strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title={data.earlybird.is_eb ? 'Earlybird Ticket' : 'Tickets Sold'}>
        <div className="mt-6"><Ring value={data.earlybird.sold} fill={data.earlybird.total ? data.earlybird.sold / data.earlybird.total : 0} color="#1a5ee8" label="Sold Seats" /></div>
        <div className="mt-6 flex justify-between text-center">
          <div><p className="text-[11px] text-accent">Total Seat</p><p className="text-xl text-gray-800">{data.earlybird.total}</p></div>
          <div><p className="text-[11px] text-accent">Gross</p><p className="text-xl text-gray-800">{inr(data.earlybird.gross)}</p></div>
        </div>
      </Card>

      <div className="space-y-5">
        <section className="rounded-xl bg-accent p-5 text-white shadow-card">
          <p className="text-xs font-bold uppercase tracking-wide">Gross Sells</p>
          <div className="flex items-end justify-between">
            <p className="text-2xl font-light">{inr(data.gross)}</p>
            <p className="text-sm font-semibold">{data.category.sold} tickets</p>
          </div>
          <div className="h-16">
            <ResponsiveContainer>
              <LineChart data={spark(t.days.map((d) => d.this))}><Line type="monotone" dataKey="v" stroke="#fff" strokeWidth={2} dot={false} /></LineChart>
            </ResponsiveContainer>
          </div>
        </section>
        <Card title="Category">
          <div className="relative mx-auto mt-3 h-36 w-36">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={data.category.sold ? catData : [{ name: 'None', value: 1 }]} dataKey="value" innerRadius={50} outerRadius={64} stroke="none" startAngle={90} endAngle={-270}>
                  {data.category.sold ? [<Cell key="a" fill="#60b5ff" />, <Cell key="b" fill="#ff7aa2" />] : <Cell fill="#eef1f6" />}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-lg font-semibold">{data.category.sold}</span><span className="text-[9px] text-gray-500">Ticket Sold</span></div>
          </div>
          <div className="mt-3 grid grid-cols-2 divide-x divide-gray-100 text-center">
            <div><p className="font-semibold">{data.category.online}</p><p className="text-[10px] text-gray-500">Online</p></div>
            <div><p className="font-semibold">{data.category.offline}</p><p className="text-[10px] text-gray-500">Offline</p></div>
          </div>
        </Card>
      </div>

      <Card title="Recent Sells" className="xl:col-span-1">
        <div className="mt-4 flex flex-wrap gap-6 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3">
            <div><p className="text-[11px] text-gray-700">This week:</p><p className="text-lg text-accent">{data.recent_week} tickets</p></div>
            <div className="h-8 w-24"><ResponsiveContainer><LineChart data={spark(t.days.map((d) => d.tickets))}><Line type="monotone" dataKey="v" stroke="#1a5ee8" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>
          </div>
          <div className="flex items-center gap-3 opacity-50">
            <div><p className="text-[11px] text-gray-700">Previous week:</p><p className="text-lg text-gray-400">{data.recent_prev_week} tickets</p></div>
            <div className="h-8 w-24"><ResponsiveContainer><LineChart data={spark(t.days.map((d) => d.prev_tickets))}><Line type="monotone" dataKey="v" stroke="#9ca3af" strokeWidth={1.5} strokeDasharray="2 3" dot={false} /></LineChart></ResponsiveContainer></div>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {data.recent.length === 0 && <p className="py-6 text-center text-xs text-gray-400">No sales yet.</p>}
          {data.recent.map((r, i) => (
            <div key={i} className={clsx('flex items-center gap-3 rounded-md px-3 py-2', i === 1 ? 'bg-accent text-white' : '')}>
              <Avatar name={r.name} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{r.name || 'Guest'}</p>
                <p className={clsx('truncate text-[10px]', i === 1 ? 'text-white/70' : 'text-gray-400')}>{r.city}</p>
              </div>
              <span className="text-[10px] font-bold uppercase">{r.type.slice(0, 3)} x {r.qty}</span>
              <span className={clsx('w-16 text-right text-sm', i === 1 ? 'text-white' : 'text-accent')}>{inr(r.amount)}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Event Goals" dot="border-pink-500">
        <div className="mt-6"><Ring value={data.goal.goal} fill={data.goal.goal ? data.goal.sold / data.goal.goal : 0} color="#e6176b" label="Total Seats" /></div>
        <div className="mt-6 flex justify-between text-center">
          <div><p className="text-[11px] text-pink-600">Event Goal</p><p className="text-xl text-gray-800">{data.goal.goal}</p></div>
          <div><p className="text-[11px] text-pink-600">Sold Seats</p><p className="text-xl text-gray-800">{data.goal.sold}</p></div>
        </div>
        <div className="mt-4 h-1.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-pink-600" style={{ width: `${data.goal.goal ? Math.min(100, (data.goal.sold * 100) / data.goal.goal) : 0}%` }} /></div>
      </Card>
    </div>
    </>
  )
}
