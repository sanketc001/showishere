import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Calendar4, GeoAlt, StarFill } from 'react-bootstrap-icons'
import { Link, useNavigate } from 'react-router-dom'
import EventCard, { EventCardSkeleton } from '../components/EventCard'
import { PartnerModal } from '../components/layout/Footer'
import TicketHero from '../components/TicketHero'
import { Avatar } from '../components/ui'
import { api, qs } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useCity } from '../lib/city'
import { asset } from '../lib/format'
import type { EventCard as Ev, EventDetail, OrganizerPublic } from '../lib/types'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'foryou', label: 'For you' },
  { key: 'today', label: 'Today' },
  { key: 'weekend', label: 'This weekend' },
]

const MOBILE_CATS = [
  { label: 'Events', to: '/events', icon: 'music' },
  { label: 'Drama', to: '/dramas', icon: 'performing-arts' },
  { label: 'Sports', to: '/sports', icon: 'sports' },
  { label: 'Comedy', to: '/events?subcategory=events-comedy-shows', icon: 'arts-culture' },
  { label: 'Workshop', to: '/events?subcategory=events-workshop', icon: 'workshop' },
  { label: 'Film Festival', to: '/events?subcategory=events-film-screenings', icon: 'film-media' },
]

function HeroCarousel({ city }: { city: string }) {
  const { data: featured, isLoading } = useQuery({
    queryKey: ['featured', city],
    queryFn: () => api<EventDetail | null>(`/events/featured${qs({ city })}`),
  })
  const { data: upcoming } = useQuery({
    queryKey: ['events', city, 'hero'],
    queryFn: () => api<Ev[]>(`/events${qs({ city, limit: 6 })}`),
  })
  const slugs = Array.from(new Set([featured?.slug, ...(upcoming || []).filter((e) => !e.is_free).map((e) => e.slug)].filter(Boolean))).slice(0, 4) as string[]
  const [idx, setIdx] = useState(0)
  useEffect(() => setIdx(0), [city])
  const slug = slugs[idx]
  const { data: current } = useQuery({
    queryKey: ['event', slug, 'hero'],
    queryFn: () => api<EventDetail>(`/events/${slug}?track=0`),
    enabled: !!slug && slug !== featured?.slug,
  })
  const ev = slug === featured?.slug ? featured : current
  if (isLoading) return <div className="h-[350px] animate-pulse rounded-2xl bg-white/70" />
  if (!featured) return null
  const step = (d: number) => setIdx((i) => (i + d + slugs.length) % slugs.length)
  return ev ? <TicketHero ev={ev} onPrev={slugs.length > 1 ? () => step(-1) : undefined} onNext={slugs.length > 1 ? () => step(1) : undefined} /> : <div className="h-[350px] animate-pulse rounded-2xl bg-white/70" />
}

function NoEventHero({ cityName }: { cityName: string }) {
  const { openPicker } = useCity()
  const nav = useNavigate()
  const [modal, setModal] = useState<null | 'partner' | 'promote'>(null)
  const cards = [
    { img: 'calendar', title: <>Your Stage.<br />Your Show.</>, mTitle: 'Your Stage. Your Show.', text: 'Publish events, sell tickets, and engage your audience.', cta: 'Create Event', onClick: () => nav('/organizer') },
    { img: 'handshake', title: <>Let&apos;s Create<br />Together.</>, mTitle: "Let's Create Together.", text: 'Become a ShowIsHere partner', cta: 'Partner With Us', onClick: () => setModal('partner') },
    { img: 'megaphone', title: <>Make Your Show<br />Unmissable.</>, mTitle: 'Make Your Show Unmissable.', text: 'Promote your event & turn interest into excitement.', cta: 'Promote Event', onClick: () => setModal('promote') },
  ]
  return (
    <>
      <div className="relative hidden min-h-[350px] overflow-hidden rounded-2xl bg-white shadow-[0_8px_30px_rgba(30,42,120,0.10)] md:flex">
        <div className="relative w-[26px] shrink-0 bg-[#1a2aa8]">
          <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 -rotate-90 items-center gap-3 whitespace-nowrap text-[11px] font-medium tracking-[0.12em] text-white">
            <StarFill size={9} className="rotate-90" /> RECOMMENDED FOR YOU
          </span>
          <span className="absolute -left-[9px] top-10 h-[22px] w-[22px] rounded-full bg-page" />
          <span className="absolute -left-[9px] bottom-10 h-[22px] w-[22px] rounded-full bg-page" />
        </div>
        <div className="flex w-[42%] flex-col justify-center px-10">
          <h1 className="text-[30px] font-bold leading-tight">Your next unforgettable experience is on its way.</h1>
          <p className="mt-6 text-lg text-gray-700">Stay tuned for what&apos;s coming to {cityName}.</p>
          <button onClick={openPicker} className="mt-12 flex max-w-[350px] items-center gap-4 rounded-lg bg-[#f3f4fd] px-4 py-3 text-left shadow-sm hover:bg-[#eceefc]">
            <GeoAlt className="text-[#1a2aa8]" size={20} />
            <span className="flex-1">
              <span className="block text-[13px] font-medium text-[#1a2aa8]">Explore events in other cities</span>
              <span className="block text-[11px] text-gray-600">Find amazing events happening near you.</span>
            </span>
            <ArrowRight className="text-[#1a2aa8]" />
          </button>
        </div>
        <div className="flex flex-1 bg-[#1a2aa8] text-white">
          {cards.map((c, i) => (
            <div key={c.cta} className={clsx('flex flex-1 flex-col items-center px-5 py-10 text-center', i > 0 && 'border-l-2 border-dashed border-white/60')}>
              <img src={asset(`illustrations/${c.img}.png`)} alt="" className="h-16 w-auto brightness-0 invert" />
              <h3 className="mt-7 text-[18px] font-medium leading-snug">{c.title}</h3>
              <p className="mt-4 text-[13px] leading-snug text-white/90">{c.text}</p>
              <button onClick={c.onClick} className="mt-auto flex items-center gap-3 rounded bg-white px-4 py-2 text-[12.5px] font-medium text-[#1a2aa8] hover:bg-blue-50">
                {c.cta} <ArrowRight />
              </button>
            </div>
          ))}
          <span className="absolute -right-[11px] top-10 h-[22px] w-[22px] rounded-full bg-page" />
          <span className="absolute -right-[11px] bottom-10 h-[22px] w-[22px] rounded-full bg-page" />
        </div>
      </div>
      {/* mobile */}
      <div className="space-y-3 md:hidden">
        <div className="relative overflow-hidden rounded-[18px] bg-white shadow-card">
          <div className="flex h-6 items-center justify-center gap-2 bg-[#2a3fd0] text-[10px] tracking-wider text-white"><StarFill size={8} /> RECOMMENDED FOR YOU</div>
          <div className="px-6 pb-6 pt-8">
            <h1 className="text-[19px] font-bold leading-snug">Your next unforgettable experience is on its way.</h1>
            <p className="mt-4 text-[13px] text-gray-700">Stay tuned for what&apos;s coming to {cityName}.</p>
            <button onClick={openPicker} className="mt-8 flex w-full items-center gap-3 rounded-lg bg-[#f3f4fd] px-3 py-3 text-left shadow-sm">
              <GeoAlt className="text-[#1a2aa8]" size={18} />
              <span className="flex-1"><span className="block text-[12px] font-medium text-[#1a2aa8]">Explore events in other cities</span><span className="block text-[10px] text-gray-600">Find amazing events happening near you.</span></span>
              <ArrowRight className="text-[#1a2aa8]" />
            </button>
          </div>
        </div>
        <div className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4">
          {cards.map((c) => (
            <div key={c.cta} className="relative w-[86%] shrink-0 snap-center overflow-hidden rounded-[18px] bg-[#2a3fd0] px-6 pb-8 pt-6 text-white">
              <h3 className="text-[17px] font-medium">{c.mTitle}</h3>
              <p className="mt-2 text-[12px] text-white/90">{c.text}</p>
              <button onClick={c.onClick} className="mx-auto mt-6 flex items-center gap-3 rounded bg-white px-4 py-2 text-[12px] font-medium text-[#1a2aa8]">{c.cta} <ArrowRight /></button>
            </div>
          ))}
        </div>
      </div>
      <PartnerModal open={!!modal} kind={modal || 'partner'} onClose={() => setModal(null)} />
    </>
  )
}

function Showmakers() {
  const { data } = useQuery({ queryKey: ['organizers'], queryFn: () => api<OrganizerPublic[]>('/organizers'), staleTime: 5 * 60_000 })
  if (!data?.length) return null
  return (
    <section className="py-14 md:py-16">
      <div className="container-page">
        <h2 className="text-center text-[26px] font-semibold md:text-[32px]">The Showmakers</h2>
        <p className="mt-2 text-center font-display text-[15px] text-gray-700 md:text-[19px]">Meet the organizers behind the events worth experiencing.</p>
        <div className="scrollbar-none -mx-4 mt-10 flex snap-x gap-5 overflow-x-auto px-4 pb-4 md:mx-auto md:grid md:max-w-[920px] md:grid-cols-4 md:overflow-visible md:px-0">
          {data.slice(0, 4).map((o) => (
            <Link key={o.id} to={`/organizers/${o.slug}`} className="group relative w-[200px] shrink-0 snap-center rounded-t-xl bg-white px-4 pb-8 pt-6 text-center shadow-card transition hover:-translate-y-1 md:w-auto">
              <Avatar src={o.logo} name={o.name} size={72} className="mx-auto !rounded-xl" />
              <h3 className="mt-4 font-poppins text-[15px] font-medium text-gray-800">{o.name}</h3>
              <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-gray-50 px-3 py-1 font-poppins text-[12px] text-gray-500">
                <Calendar4 size={11} /> {o.event_count} event{o.event_count === 1 ? '' : 's'}
              </span>
              <span className="mx-auto mt-5 block h-[3px] w-8 rounded bg-gray-200" />
              <span className="mt-4 block font-poppins text-[11px] text-gray-400 group-hover:text-accent">Click to explore events →</span>
              <span className="perforated-bottom absolute inset-x-0 -bottom-2 h-2 rotate-180" style={{ backgroundImage: 'radial-gradient(circle at 6px 8px, transparent 5px, #fff 5.5px)' }} />
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

function Recommended({ city }: { city: string }) {
  const { user } = useAuth()
  const [tab, setTab] = useState('all')
  const { data, isLoading } = useQuery({
    queryKey: ['events', city, 'rec', tab, !!user],
    queryFn: () => api<Ev[]>(`/events${qs({ city, tab: tab === 'all' ? undefined : tab, limit: 8 })}`),
  })
  const scroller = useRef<HTMLDivElement>(null)
  return (
    <section className="pt-10 md:pt-16">
      <div className="mx-auto max-w-[920px] px-4 md:px-0">
        <h2 className="text-[16px] font-medium md:text-[19px]">Recommended Shows &amp; Events</h2>
        <div className="mt-2 hidden gap-5 text-[13px] text-gray-700 md:flex">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={clsx('pb-1', tab === t.key ? 'border-b-2 border-accent font-medium text-accent' : 'hover:text-ink')}>{t.label}</button>
          ))}
        </div>
        <div className="mt-3 flex gap-2 md:hidden">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={clsx('rounded-md border px-3 py-1 text-[11px]', tab === t.key ? 'border-accent bg-tint text-accent' : 'border-gray-300 text-gray-700')}>{t.label}</button>
          ))}
        </div>
        <div ref={scroller} className="scrollbar-none -mx-4 mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[12%] pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-5 md:overflow-visible md:px-0">
          {isLoading && Array.from({ length: 4 }).map((_, i) => <div key={i} className="w-[76%] shrink-0 md:w-auto"><EventCardSkeleton /></div>)}
          {data?.map((ev) => <EventCard key={ev.id} ev={ev} className="w-[76%] shrink-0 snap-center md:w-auto" />)}
        </div>
        {data && !data.length && (
          <p className="mt-6 rounded-lg bg-white px-4 py-8 text-center text-sm text-muted shadow-card">
            {tab === 'foryou' && !user ? 'Sign in and tap ♡ on events you like to get personal picks.' : 'No events for this filter yet. Try another tab.'}
          </p>
        )}
        {data && data.length > 0 && (
          <div className="mt-6 text-center md:text-right">
            <Link to="/events" className="inline-flex items-center gap-2 text-[13px] font-medium text-primary hover:underline">View All Events <ArrowRight /></Link>
          </div>
        )}
      </div>
    </section>
  )
}

function ExploreWeek({ city }: { city: string }) {
  const [tab, setTab] = useState('today')
  const { data } = useQuery({ queryKey: ['events', city, 'week', tab], queryFn: () => api<Ev[]>(`/events${qs({ city, date: tab, limit: 6 })}`) })
  return (
    <section className="px-4 pt-10 md:hidden">
      <h2 className="text-[16px] font-medium">Explore This Week</h2>
      <p className="mt-1 text-[13px] text-gray-600">Monday to Sunday, we got you covered</p>
      <div className="mt-3 flex gap-2">
        {[['today', 'Today'], ['tomorrow', 'Tomorrow'], ['weekend', 'This Weekend']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={clsx('rounded-md border px-4 py-1 text-[12px]', tab === k ? 'border-accent bg-tint text-accent' : 'border-gray-300')}>{l}</button>
        ))}
      </div>
      <div className="scrollbar-none -mx-4 mt-5 flex snap-x gap-4 overflow-x-auto px-4 pb-3">
        {data?.map((ev) => <EventCard key={ev.id} ev={ev} className="w-[82%] shrink-0 snap-center" />)}
        {data && !data.length && <p className="w-full rounded-lg bg-white py-6 text-center text-sm text-muted shadow-card">Nothing scheduled — check another day.</p>}
      </div>
    </section>
  )
}

export default function Home() {
  const { citySlug, city } = useCity()
  const { data: list, isLoading } = useQuery({ queryKey: ['events', citySlug, 'count'], queryFn: () => api<Ev[]>(`/events${qs({ city: citySlug, limit: 1 })}`) })
  const hasEvents = isLoading || (list && list.length > 0)
  return (
    <div className="bg-page pb-4">
      <section className="bg-page px-4 pb-6 pt-5 md:px-6 md:pb-10 md:pt-12">
        <div className="mx-auto max-w-[1220px]">
          {hasEvents ? <HeroCarousel city={citySlug} /> : <NoEventHero cityName={city?.name || 'your city'} />}
        </div>
      </section>
      {hasEvents && (
        <>
          <nav className="scrollbar-none flex gap-1 overflow-x-auto bg-white px-3 py-3 md:hidden" aria-label="Categories">
            {MOBILE_CATS.map((c, i) => (
              <Link key={c.label} to={c.to} className={clsx('flex min-w-[68px] flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[12px]', i === 0 ? 'bg-tint text-accent' : 'text-gray-700')}>
                <img src={asset(`categories/${c.icon}.png`)} alt="" className="h-7 w-7 object-contain" />
                {c.label}
              </Link>
            ))}
          </nav>
          <Recommended city={citySlug} />
          <ExploreWeek city={citySlug} />
        </>
      )}
      <Showmakers />
    </div>
  )
}
