import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useMemo, useState, type ReactNode } from 'react'
import { Calendar2Check, ChevronDown, ChevronUp, Funnel, XLg } from 'react-bootstrap-icons'
import { useSearchParams } from 'react-router-dom'
import EventCard, { EventCardSkeleton } from '../components/EventCard'
import RangeCalendar from '../components/RangeCalendar'
import { EmptyBox } from '../components/ui'
import { api, qs } from '../lib/api'
import { useCity, useMeta } from '../lib/city'
import { parseDate } from '../lib/format'
import type { EventCard as Ev, Section } from '../lib/types'

const DATES = [
  ['', 'All dates'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This week'], ['month', 'This Month'],
] as const
const PRICES = [['free', 'Free'], ['paid', 'Paid'], ['0-500', '0 - 500'], ['500-1000', '500- 1000'], ['2000+', 'Above 2000']] as const
const MORE = [['outdoor', 'Outdoor'], ['online', 'Online'], ['fast', 'Fast filling'], ['kids', 'Kids allowed']] as const
const TITLES: Record<Section, string> = { events: 'Events', dramas: 'Dramas', sports: 'Sports', activities: 'Activities' }

function Group({ title, count, onClear, children, defaultOpen = true }: { title: string; count: number; onClear: () => void; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-gray-200 py-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <div className="flex items-center gap-2">
          {count > 0 && <button onClick={onClear} className="text-[10.5px] text-accent">Clear ({count})</button>}
          <button aria-label={open ? 'Collapse' : 'Expand'} onClick={() => setOpen((o) => !o)} className="text-gray-500">{open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}</button>
        </div>
      </div>
      {open && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} className={clsx('chip', active && 'chip-active')}>{children}</button>
}

export default function Listing({ section }: { section?: Section }) {
  const [params, setParams] = useSearchParams()
  const { citySlug, city } = useCity()
  const { data: meta } = useMeta()
  const [drawer, setDrawer] = useState(false)
  const [calOpen, setCalOpen] = useState(false)

  const list = (k: string) => (params.get(k) || '').split(',').filter(Boolean)
  const subs = list('subcategory')
  const prices = list('price')
  const more = list('more')
  const langs = list('language')
  const date = params.get('date') || ''
  const from = params.get('from') || ''
  const to = params.get('to') || ''
  const q = params.get('q') || ''

  const update = (k: string, v: string | string[] | null) => {
    const p = new URLSearchParams(params)
    const val = Array.isArray(v) ? v.join(',') : v
    if (val) p.set(k, val); else p.delete(k)
    setParams(p, { replace: true })
  }
  const toggle = (k: string, arr: string[], v: string) => update(k, arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

  const categories = useMemo(
    () => (meta?.subcategories || []).filter((s) => (section ? s.section === section : true)),
    [meta, section],
  )

  const { data, isLoading } = useQuery({
    queryKey: ['events', citySlug, 'list', section, params.toString()],
    queryFn: () => api<Ev[]>(`/events${qs({ city: citySlug, section, subcategory: subs, price: prices, more, language: langs, date: from ? 'range' : date, from, to, q })}`),
  })

  const activeCount = subs.length + prices.length + more.length + langs.length + (date || from ? 1 : 0)
  const clearAll = () => setParams(q ? { q } : {}, { replace: true })

  const filters = (
    <div>
      <div className="flex items-center gap-3 pb-1">
        <h2 className="text-[17px] font-semibold">Filters</h2>
        {activeCount > 0 && <button onClick={clearAll} className="text-[10.5px] text-accent">Clear All</button>}
      </div>
      <Group title={section ? 'Category' : 'Type'} count={subs.length} onClear={() => update('subcategory', null)}>
        {categories.map((c) => <Chip key={c.slug} active={subs.includes(c.slug)} onClick={() => toggle('subcategory', subs, c.slug)}>{c.name}</Chip>)}
      </Group>
      <Group title="Date" count={date || from ? 1 : 0} onClear={() => { const p = new URLSearchParams(params); ['date', 'from', 'to'].forEach((k) => p.delete(k)); setParams(p, { replace: true }) }}>
        {DATES.map(([k, l]) => (
          <Chip key={k} active={!from && date === k} onClick={() => { const p = new URLSearchParams(params); p.delete('from'); p.delete('to'); if (k) p.set('date', k); else p.delete('date'); setParams(p, { replace: true }) }}>{l}</Chip>
        ))}
        <div className="relative">
          <Chip active={!!from} onClick={() => setCalOpen((o) => !o)}>Date range</Chip>
          {calOpen && (
            <div className="absolute left-0 top-9 z-30 md:left-auto md:right-auto">
              <RangeCalendar
                from={from || undefined}
                to={to || undefined}
                onClear={() => { const p = new URLSearchParams(params); p.delete('from'); p.delete('to'); setParams(p, { replace: true }); setCalOpen(false) }}
                onDone={(a, b) => { const p = new URLSearchParams(params); p.set('from', a); p.set('to', b); p.delete('date'); setParams(p, { replace: true }); setCalOpen(false) }}
              />
            </div>
          )}
        </div>
        {from && (
          <p className="flex w-full items-center gap-2 text-[11px] text-gray-700">
            <Calendar2Check size={11} />
            {parseDate(from).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} – {parseDate(to || from).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
          </p>
        )}
      </Group>
      <Group title="Language" count={langs.length} onClear={() => update('language', null)} defaultOpen={langs.length > 0}>
        {(meta?.languages || []).map((l) => <Chip key={l} active={langs.includes(l)} onClick={() => toggle('language', langs, l)}>{l}</Chip>)}
      </Group>
      <Group title="Price" count={prices.length} onClear={() => update('price', null)}>
        {PRICES.map(([k, l]) => <Chip key={k} active={prices.includes(k)} onClick={() => toggle('price', prices, k)}>{l}</Chip>)}
      </Group>
      <Group title="More" count={more.length} onClear={() => update('more', null)}>
        {MORE.map(([k, l]) => <Chip key={k} active={more.includes(k)} onClick={() => toggle('more', more, k)}>{l}</Chip>)}
      </Group>
    </div>
  )

  const heading = q ? `Results for “${q}”` : section ? `${TITLES[section]} Found in ${city?.name || 'your city'}` : `Events Found in ${city?.name || 'your city'}`

  return (
    <div className="bg-white">
      <div className="mx-auto flex max-w-[1240px] gap-8 px-4 py-6 md:px-6 md:py-9">
        <aside className="hidden w-[250px] shrink-0 md:block">
          <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto border-r border-gray-200 pr-5">{filters}</div>
        </aside>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[17px] font-semibold md:text-[19px]">{heading}</h1>
            <button onClick={() => setDrawer(true)} className="relative flex items-center gap-2 rounded-md border border-gray-300 px-3 py-1.5 text-xs md:hidden">
              <Funnel size={12} /> Filters
              {activeCount > 0 && <span className="grid h-4 w-4 place-items-center rounded-full bg-accent text-[9px] text-white">{activeCount}</span>}
            </button>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {isLoading && Array.from({ length: 6 }).map((_, i) => <EventCardSkeleton key={i} />)}
            {data?.map((ev) => <EventCard key={ev.id} ev={ev} variant="compact" />)}
          </div>
          {data && !data.length && (
            <div className="mt-4">
              <EmptyBox
                title="No events match your filters"
                text="Try removing a filter or exploring another city."
                action={activeCount > 0 ? <button onClick={clearAll} className="btn-outline mt-2">Clear all filters</button> : undefined}
              />
            </div>
          )}
        </div>
      </div>
      {drawer && (
        <div className="fixed inset-0 z-[70] bg-black/40 md:hidden" onClick={() => setDrawer(false)}>
          <div className="animate-slide-up absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white px-5 pb-24 pt-4" onClick={(e) => e.stopPropagation()}>
            <button aria-label="Close filters" onClick={() => setDrawer(false)} className="absolute right-4 top-4 p-1 text-gray-500"><XLg /></button>
            {filters}
          </div>
          <div className="fixed inset-x-0 bottom-0 z-[71] border-t border-line bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setDrawer(false)} className="btn-primary w-full">Show {data?.length ?? ''} events</button>
          </div>
        </div>
      )}
    </div>
  )
}
