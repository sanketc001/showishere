import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { Clock, Files, GeoAltFill, PlusCircleFill, Search, Share } from 'react-bootstrap-icons'
import { useNavigate } from 'react-router-dom'
import { EmptyBox, ErrorState, PageLoader } from '../../components/ui'
import { api, qs } from '../../lib/api'
import { asset, dayNum, monthLong, parseDate } from '../../lib/format'
import { useToast } from '../../lib/toast'
import { Menu, orgKeys } from './shared'
import type { OrgEventListItem } from './types'

const STATUS: Record<string, { label: string; ribbon: string; border: string }> = {
  live: { label: 'LIVE', ribbon: 'bg-green-500', border: 'border-l-green-500' },
  pending: { label: 'PENDING APPROVAL', ribbon: 'bg-amber-500', border: 'border-l-amber-500' },
  completed: { label: 'COMPLETE', ribbon: 'bg-accent', border: 'border-l-accent' },
  cancelled: { label: 'CANCELLED', ribbon: 'bg-red-600', border: 'border-l-gray-300' },
  draft: { label: 'DRAFT', ribbon: 'bg-gray-500', border: 'border-l-gray-500' },
  rejected: { label: 'REJECTED', ribbon: 'bg-red-600', border: 'border-l-red-400' },
}

function Countdown({ date, time }: { date: string; time: string }) {
  const target = parseDate(date)
  const [h, m] = time.split(':').map(Number)
  target.setHours(h, m, 0, 0)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const diff = Math.max(0, target.getTime() - now)
  if (diff === 0) return <p className="mt-2 text-xs font-semibold text-green-600">Happening now</p>
  const parts = [
    [Math.floor(diff / 86400000), 'Days'], [Math.floor(diff / 3600000) % 24, 'Hours'],
    [Math.floor(diff / 60000) % 60, 'Minutes'], [Math.floor(diff / 1000) % 60, 'Seconds'],
  ] as const
  return (
    <div className="mt-3 flex items-start gap-1.5">
      {parts.map(([v, l], i) => (
        <div key={l} className="flex items-start gap-1.5">
          <div className="text-center">
            <p className="text-base font-semibold tabular-nums text-gray-900">{String(v).padStart(2, '0')}</p>
            <p className="text-[9px] text-gray-500">{l}</p>
          </div>
          {i < 3 && <span className="font-semibold">:</span>}
        </div>
      ))}
    </div>
  )
}

export default function MyEvents() {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...orgKeys.events, q],
    queryFn: () => api<OrgEventListItem[]>(`/org/events${qs({ q })}`),
  })
  const duplicate = useMutation({
    mutationFn: (id: number) => api<OrgEventListItem>(`/org/events/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (ev) => { qc.invalidateQueries({ queryKey: orgKeys.events }); toast(`Draft “${ev.title}” created`) },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const share = async (ev: OrgEventListItem) => {
    const url = `${window.location.origin}${import.meta.env.BASE_URL}event/${ev.slug}`
    try {
      if (navigator.share && /Mobi/.test(navigator.userAgent)) await navigator.share({ title: ev.title, url })
      else { await navigator.clipboard.writeText(url); toast('Event link copied to clipboard') }
    } catch { /* cancelled */ }
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button onClick={() => navigate('/organizer/events/new')} className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-accent hover:underline">
          <PlusCircleFill size={18} /> CREATE NEW EVENT
        </button>
        <label className="flex w-full items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm sm:w-64">
          <input className="w-full text-xs outline-none" placeholder="Search an event" value={q} onChange={(e) => setQ(e.target.value)} />
          <Search className="text-gray-400" size={13} />
        </label>
      </div>
      {isLoading && <PageLoader />}
      {error && <ErrorState message={(error as Error).message} onRetry={refetch} />}
      {data && data.length === 0 && (
        <EmptyBox title={q ? 'No events match your search' : 'No events yet'} text="Create your first event – it only takes a few minutes." action={<button className="btn-accent mt-2" onClick={() => navigate('/organizer/events/new')}>Create event</button>} />
      )}
      <div className="space-y-4">
        {data?.map((ev) => {
          const st = STATUS[ev.display_status] || STATUS.draft
          const cancelled = ev.display_status === 'cancelled'
          const open = () => navigate(ev.status === 'draft' || ev.status === 'rejected' ? `/organizer/events/${ev.id}/edit` : `/organizer/events/${ev.id}`)
          return (
            <article
              key={ev.id}
              onClick={open}
              className={clsx('group relative flex cursor-pointer flex-col overflow-hidden rounded-md border border-gray-200 bg-white transition hover:shadow-card sm:flex-row', cancelled && 'bg-gray-50 opacity-70')}
            >
              <span className={clsx('absolute right-0 top-0 z-10 px-2.5 py-1 text-[9px] font-bold tracking-wide text-white', st.ribbon)}>{st.label}</span>
              <div className="flex h-40 shrink-0 items-center justify-center bg-white sm:h-auto sm:w-44">
                <img src={ev.thumbnail || asset('brand/logo.png')} alt="" className={clsx('h-full w-full object-cover', !ev.thumbnail && 'object-contain p-6', cancelled && 'grayscale')} />
              </div>
              <div className={clsx('flex flex-1 flex-col border-l-4 px-5 py-4', st.border)}>
                <h3 className={clsx('pr-24 text-[15px] font-semibold', cancelled ? 'text-gray-400' : 'text-gray-900')}>{ev.title}</h3>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-500"><span className="h-1.5 w-1.5 rounded-full bg-pink-600" />{ev.subcategory || ev.category || 'Uncategorised'}</p>
                <p className="mt-2 line-clamp-2 max-w-2xl text-xs text-gray-500">{ev.description || 'No description yet.'}</p>
                <p className="mt-auto flex items-center gap-1.5 pt-4 text-[11px] text-gray-600"><GeoAltFill className="text-pink-600" />{[ev.venue_name, ev.city].filter(Boolean).join(', ') || 'Venue TBA'}</p>
              </div>
              <div className="flex shrink-0 items-center justify-between gap-4 border-t border-gray-100 px-5 py-4 sm:w-56 sm:flex-col sm:justify-center sm:border-l sm:border-t-0">
                {ev.start ? (
                  <div className="text-center">
                    <p className={clsx('text-3xl font-light', cancelled ? 'text-gray-400' : 'text-pink-600')}>{dayNum(ev.start.date)}</p>
                    <p className={clsx('text-xs font-semibold tracking-wide', cancelled ? 'text-gray-400' : 'text-pink-600')}>{monthLong(ev.start.date).toUpperCase()}</p>
                    <p className="mt-1 flex items-center justify-center gap-1 text-[11px] font-semibold text-gray-700"><Clock size={10} />{ev.start.time.slice(0, 5)}{ev.start.end_time ? `-${ev.start.end_time.slice(0, 5)}` : ''}</p>
                    {ev.display_status === 'live' && <Countdown date={ev.start.date} time={ev.start.time} />}
                  </div>
                ) : <p className="text-xs text-gray-400">Date not set</p>}
                <Menu
                  className="sm:absolute sm:bottom-2 sm:right-2"
                  items={[
                    { label: 'Share', icon: <Share />, onClick: () => share(ev) },
                    { label: 'Duplicate', icon: <Files />, onClick: () => duplicate.mutate(ev.id) },
                  ]}
                />
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
