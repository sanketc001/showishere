import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight, Clock, Eye, GeoAlt, PlusCircleFill, Search, Share, Trash } from 'react-bootstrap-icons'
import { useNavigate } from 'react-router-dom'
import { EmptyBox, ErrorState, PageLoader } from '../../components/ui'
import { api, qs } from '../../lib/api'
import { asset, dayNum, monthLong, parseDate } from '../../lib/format'
import { useToast } from '../../lib/toast'
import { canCreateEvent, Menu, orgKeys, useOrgProfile } from './shared'
import type { OrgEventListItem } from './types'

const STATUS: Record<string, { label: string; ribbon: string; edge: string }> = {
  live: { label: 'LIVE', ribbon: 'bg-green-500', edge: 'bg-green-500' },
  pending: { label: 'PENDING APPROVAL', ribbon: 'bg-amber-500', edge: 'bg-amber-500' },
  completed: { label: 'COMPLETE', ribbon: 'bg-accent', edge: 'bg-accent' },
  cancelled: { label: 'CANCELLED', ribbon: 'bg-red-500', edge: 'bg-gray-300' },
  draft: { label: 'DRAFT', ribbon: 'bg-gray-500', edge: 'bg-gray-400' },
  rejected: { label: 'REJECTED', ribbon: 'bg-red-500', edge: 'bg-red-400' },
}

const publicUrl = (slug: string) => `${window.location.origin}${import.meta.env.BASE_URL}event/${slug}`

function Countdown({ date, time }: { date: string; time: string }) {
  const target = parseDate(date)
  const [h, m] = time.split(':').map(Number)
  target.setHours(h, m, 0, 0)
  const [now, setNow] = useState(() => Date.now())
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
            <p className="text-base font-bold tabular-nums text-gray-900">{String(v).padStart(2, '0')}</p>
            <p className="text-[9px] text-gray-500">{l}</p>
          </div>
          {i < 3 && <span className="font-semibold">:</span>}
        </div>
      ))}
    </div>
  )
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick() }}
      className="grid h-7 w-7 place-items-center rounded-full text-gray-600 hover:bg-gray-100 hover:text-accent"
    >
      {children}
    </button>
  )
}

export default function MyEvents() {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const { data: profile } = useOrgProfile()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...orgKeys.events, q],
    queryFn: () => api<OrgEventListItem[]>(`/org/events${qs({ q })}`),
  })
  const { data: all } = useQuery({ queryKey: [...orgKeys.events, ''], queryFn: () => api<OrgEventListItem[]>('/org/events') })
  const gate = canCreateEvent(profile?.kyc_status, all?.length ?? 0)
  const del = useMutation({
    mutationFn: (id: number) => api(`/org/events/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: orgKeys.events }); toast('Draft deleted') },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const share = async (ev: OrgEventListItem) => {
    const url = publicUrl(ev.slug)
    try {
      if (navigator.share && /Mobi/.test(navigator.userAgent)) await navigator.share({ title: ev.title, url })
      else { await navigator.clipboard.writeText(url); toast('Event link copied to clipboard') }
    } catch { /* cancelled */ }
  }
  const view = (ev: OrgEventListItem, preview: boolean) => window.open(preview ? `${publicUrl(ev.slug)}?preview=1` : publicUrl(ev.slug), '_blank', 'noopener')
  const create = () => (gate.ok ? navigate('/organizer/events/new') : toast(gate.reason, 'info'))

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={create}
          disabled={!gate.ok}
          title={gate.reason || 'Create a new event'}
          className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-accent hover:underline disabled:cursor-not-allowed disabled:text-gray-400 disabled:no-underline"
        >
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
        <EmptyBox
          title={q ? 'No events match your search' : 'No events yet'}
          text="Create your first event – it only takes a few minutes."
          action={<button className="btn-accent mt-2 disabled:bg-gray-300" disabled={!gate.ok} title={gate.reason} onClick={create}>Create event</button>}
        />
      )}
      <div className="space-y-4">
        {data?.map((ev) => {
          const status = ev.display_status
          const st = STATUS[status] || STATUS.draft
          const cancelled = status === 'cancelled'
          const isDraft = status === 'draft' || status === 'rejected'
          const open = () => navigate(isDraft ? `/organizer/events/${ev.id}/edit` : `/organizer/events/${ev.id}`)
          const place = [ev.venue_name, ev.city].filter(Boolean).join(', ')
          const mapUrl = place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : ''
          return (
            <article
              key={ev.id}
              onClick={open}
              className={clsx(
                'group relative flex cursor-pointer flex-col overflow-hidden rounded-md border border-gray-200 bg-white transition hover:shadow-card sm:flex-row',
                cancelled && 'bg-gray-50 opacity-70',
              )}
            >
              <span className={clsx('absolute right-0 top-0 z-10 px-2.5 py-1 text-[9px] font-bold tracking-wide text-white', st.ribbon)}>{st.label}</span>
              <div className="relative flex h-44 shrink-0 bg-white sm:h-auto sm:min-h-40 sm:w-40">
                <img src={ev.thumbnail || asset('brand/logo.png')} alt="" className={clsx('h-full w-full object-cover', !ev.thumbnail && 'object-contain p-6', cancelled && 'grayscale')} />
                <span className={clsx('absolute bottom-0 right-0 top-0 hidden w-1 sm:block', st.edge)} />
                <span className={clsx('absolute bottom-0 left-0 right-0 h-1 sm:hidden', st.edge)} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col px-5 py-4">
                <div className="flex items-center gap-2 pr-24">
                  <h3 className={clsx('truncate text-[15px] font-semibold', cancelled ? 'text-gray-400' : 'text-gray-900')}>{ev.title}</h3>
                  {(status === 'pending' || status === 'live' || status === 'completed') && (
                    <IconBtn label={status === 'pending' ? 'Preview – how it looks after publish' : 'View live event page'} onClick={() => view(ev, status === 'pending')}><Eye size={15} /></IconBtn>
                  )}
                  {status === 'live' && <IconBtn label="Share event link" onClick={() => share(ev)}><Share size={13} /></IconBtn>}
                </div>
                {(ev.subcategory || ev.category) && (
                  <span className={clsx('mt-2 w-fit rounded px-2 py-0.5 text-[10px] font-medium text-white', cancelled ? 'bg-gray-400' : 'bg-gray-800')}>{ev.subcategory || ev.category}</span>
                )}
                <p className="mt-2 line-clamp-2 max-w-2xl text-xs text-gray-500">{ev.description || 'No description yet.'}</p>
                <p className="mt-auto flex items-center gap-2 pt-4 text-[11px] text-gray-700">
                  <GeoAlt className="shrink-0 text-gray-500" />
                  <span className="font-medium">{place || 'Venue TBA'}</span>
                  {mapUrl && (
                    <a href={mapUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-accent hover:text-accent-dark" aria-label="Open in Google Maps" title="Open in Google Maps">
                      <ArrowUpRight size={11} />
                    </a>
                  )}
                </p>
              </div>
              <div className="relative flex shrink-0 items-center justify-center border-t border-gray-100 px-5 py-4 sm:w-56 sm:border-l sm:border-t-0">
                {ev.start ? (
                  <div className="text-center">
                    <div className="flex items-end justify-center gap-1">
                      <span className={clsx('text-5xl font-black leading-none tracking-tight', cancelled ? 'text-gray-400' : 'text-gray-900')}>{dayNum(ev.start.date)}</span>
                      <span className={clsx('pb-0.5 text-[10px] font-semibold tracking-wide', cancelled ? 'text-gray-400' : 'text-pink-600')}>{monthLong(ev.start.date).toUpperCase()}</span>
                    </div>
                    <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] font-medium text-gray-700">
                      <Clock size={10} />{ev.start.time.slice(0, 5)}{ev.start.end_time ? `-${ev.start.end_time.slice(0, 5)}` : ''}
                    </p>
                    {status === 'live' && <Countdown date={ev.start.date} time={ev.start.time} />}
                  </div>
                ) : <p className="text-xs text-gray-400">Date not set</p>}
                {status === 'draft' && (
                  <Menu
                    className="absolute bottom-2 right-2"
                    items={[{
                      label: 'Delete event', icon: <Trash />, danger: true,
                      onClick: () => { if (confirm(`Delete the draft “${ev.title}” permanently?`)) del.mutate(ev.id) },
                    }]}
                  />
                )}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
