import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, Calendar4, ChevronLeft, ChevronRight, Clock, CursorFill, Facebook, FlagFill, GeoAlt, Heart, HeartFill,
  Instagram, Linkedin, LightningChargeFill, People, ReceiptCutoff, Share, Telephone, Translate, Twitter, HandThumbsUp,
  Grid3x3Gap, Send, ArrowRepeat, CheckCircleFill, Broadcast, Eye,
} from 'react-bootstrap-icons'
import { Link, useNavigate, useParams } from 'react-router-dom'
import EventCard from '../components/EventCard'
import { isSeatPlan, SeatMapDates, type DatedSeatMap, type SeatPlan } from '../components/SeatMapView'
import Header from '../components/layout/Header'
import { Avatar, ErrorState, Modal, PageLoader, Spinner } from '../components/ui'
import { api, qs } from '../lib/api'
import { useAuth } from '../lib/auth'
import { dateRangeYear, dateShort, duration, inr, time12 } from '../lib/format'
import { useToast } from '../lib/toast'
import type { Artist, EventCard as Ev, EventDetail as Detail } from '../lib/types'

export function useShare() {
  const toast = useToast()
  return async (title: string, path: string) => {
    const url = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`
    try {
      if (navigator.share) { await navigator.share({ title, url }); return }
    } catch { return }
    try {
      await navigator.clipboard.writeText(url)
      toast('Link copied to clipboard')
    } catch {
      toast(url, 'info')
    }
  }
}

function ContactModal({ ev, open, onClose }: { ev: Detail; open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' })
  const [done, setDone] = useState<{ title: string; detail: string } | null>(null)
  useEffect(() => {
    if (open) { setForm({ name: user?.full_name || '', email: user?.email || '', phone: user?.phone || '', message: '' }); setDone(null) }
  }, [open, user])
  const m = useMutation({
    mutationFn: () => api<{ title?: string; detail: string }>(`/events/${ev.slug}/contact`, { body: form }),
    onSuccess: (r) => setDone({ title: r.title || 'Your query has been submitted successfully!', detail: r.detail }),
    onError: (e: Error) => toast(e.message, 'error'),
  })
  if (done) {
    return (
      <Modal open={open} onClose={onClose} className="max-w-md">
        <div className="p-7">
          <p className="flex items-center gap-2 font-semibold text-gray-900"><CheckCircleFill className="shrink-0 text-green-600" size={18} /> {done.title}</p>
          <p className="mt-3 text-sm leading-relaxed text-gray-600">{done.detail}</p>
          <div className="mt-5 text-right"><button onClick={onClose} className="rounded bg-[#1557b0] px-5 py-1.5 text-sm text-white">Close</button></div>
        </div>
      </Modal>
    )
  }
  return (
    <Modal open={open} onClose={onClose} className="max-w-md">
      <form className="space-y-4 p-7" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
        <div>
          <h3 className="text-base font-semibold">Contact {ev.organizer.name}</h3>
          <p className="text-xs text-muted">About “{ev.title}”</p>
        </div>
        <input className="input" required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input" required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className="input" placeholder="Phone no." value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <textarea className="input min-h-24" required placeholder="Message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        <div className="flex justify-between">
          <button type="button" onClick={onClose} className="rounded border border-gray-300 px-4 py-1.5 text-sm">Cancel</button>
          <button disabled={m.isPending} className="rounded bg-[#1557b0] px-5 py-1.5 text-sm text-white">{m.isPending ? <Spinner className="h-4 w-4" /> : 'Submit'}</button>
        </div>
        {ev.contact_phone && <p className="text-center text-xs text-muted">Or call <a className="text-accent" href={`tel:${ev.contact_phone}`}>{ev.contact_phone}</a></p>}
      </form>
    </Modal>
  )
}

const REPORT_REASONS = ['Misleading information', 'Fraud or scam', 'Offensive content', 'Event cancelled / not happening', 'Duplicate listing', 'Other']

function ReportModal({ ev, open, onClose }: { ev: Detail; open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const m = useMutation({
    mutationFn: () => api<{ detail: string }>(`/events/${ev.slug}/report`, { body: { reason, details } }),
    onSuccess: (r) => { toast(r.detail); onClose(); setReason(''); setDetails('') },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  return (
    <Modal open={open} onClose={onClose} title="Report this event">
      <div className="space-y-2 p-5">
        {REPORT_REASONS.map((r) => (
          <label key={r} className="flex items-center gap-3 rounded-md border border-line px-3 py-2 text-sm hover:bg-gray-50">
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} /> {r}
          </label>
        ))}
        <textarea className="input mt-2 min-h-20" placeholder="Anything else we should know? (optional)" value={details} onChange={(e) => setDetails(e.target.value)} />
        <button disabled={!reason || m.isPending} onClick={() => m.mutate()} className="btn-accent mt-2 w-full">Submit report</button>
      </div>
    </Modal>
  )
}

function ArtistModal({ artist, onClose }: { artist: Artist | null; onClose: () => void }) {
  return (
    <Modal open={!!artist} onClose={onClose} className="max-w-sm">
      {artist && (
        <div className="p-7 text-center">
          <Avatar src={artist.photo} name={artist.name} size={112} className="mx-auto" />
          <h3 className="mt-4 text-lg font-semibold">{artist.name}</h3>
          <p className="text-sm text-muted">{artist.role}</p>
          {artist.bio && <p className="mt-4 text-sm leading-relaxed text-gray-700">{artist.bio}</p>}
          {artist.instagram && <a href={artist.instagram} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm text-accent"><Instagram /> Instagram</a>}
        </div>
      )}
    </Modal>
  )
}

function InfoRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <div className="flex items-start gap-4 border-b border-gray-100 py-3 last:border-0"><span className="mt-0.5 text-gray-700">{icon}</span><div className="flex-1 text-[13px]">{children}</div></div>
}

export default function EventDetail() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const share = useShare()
  const { requireLogin } = useAuth()
  const { data: ev, isLoading, error, refetch } = useQuery({ queryKey: ['event', slug], queryFn: () => api<Detail>(`/events/${slug}`) })
  const { data: around } = useQuery({
    queryKey: ['events', 'around', slug, ev?.city],
    queryFn: () => api<Ev[]>(`/events${qs({ city: ev?.city, exclude: slug, limit: 8 })}`),
    enabled: !!ev,
  })
  const [expanded, setExpanded] = useState(false)
  const [showAllArtists, setShowAllArtists] = useState(false)
  const [modal, setModal] = useState<null | 'terms' | 'contact' | 'report' | 'seat'>(null)
  const [artist, setArtist] = useState<Artist | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const artistRow = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 160)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const interest = useMutation({
    mutationFn: () => api<{ is_interested: boolean; interest_count: number; interest_label: string }>(`/events/${slug}/interest`, { method: 'POST' }),
    onSuccess: (r) => {
      qc.setQueryData<Detail>(['event', slug], (old) => (old ? { ...old, ...r } : old))
      qc.invalidateQueries({ queryKey: ['wishlist'] })
      toast(r.is_interested ? 'Added to your wishlist' : 'Removed from your wishlist')
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const like = () => requireLogin(() => interest.mutate())

  if (isLoading) return <><Header /><PageLoader /></>
  if (error || !ev) return <><Header /><ErrorState message={(error as Error)?.message || 'Event not found'} onRetry={() => refetch()} /></>

  const first = ev.slots[0]
  const last = ev.slots[ev.slots.length - 1]
  // One seat map per date & time (older events have one for the whole event), priced from that date's tickets.
  const priceOf = (slotId: number | null) => Object.fromEntries(ev.ticket_types.filter((t) => !t.slot || t.slot === slotId)
    .map((t) => [t.name, String(Number(t.regular_price || t.price))]))
  const seatMaps: DatedSeatMap[] = ev.slots.filter((s) => isSeatPlan(s.seat_map_layout)).map((s) => ({
    key: s.id, label: `${dateShort(s.date)}, ${time12(s.start_time)}`, plan: s.seat_map_layout as SeatPlan, prices: priceOf(s.id),
  }))
  if (!seatMaps.length && isSeatPlan(ev.seat_map_layout)) {
    seatMaps.push({ key: 'event', label: first ? `${dateShort(first.date)}, ${time12(first.start_time)}` : 'Seat map', plan: ev.seat_map_layout, prices: priceOf(first?.id ?? null) })
  }
  // A single event may span several days (end_date); recurring events show first – last show date.
  const endDate = ev.schedule_type === 'single' ? (first?.end_date || first?.date) : last?.date
  const dateText = dateRangeYear(first?.date, endDate)
  const hashtags = ev.hashtags.slice(0, 3)
  const formatLabel = ev.event_format === 'virtual' ? 'Virtual Event' : 'Live Event'
  const terms = ev.terms_list?.length ? ev.terms_list : (ev.terms || '').split('\n').map((t) => t.replace(/^\d+\.\s*/, '')).filter(Boolean)
  const status = ev.badges.status
  const soldOut = ev.ticket_types.length > 0 && ev.ticket_types.every((t) => t.sold_out)
  const bookable = ev.status === 'live' && ev.ticket_types.length > 0 && !soldOut
  const priceText = ev.is_free ? 'Free' : ev.min_price ? <><span className="text-lg font-semibold">{inr(ev.min_price)}</span> <span className="text-[13px]">onwards</span></> : '—'
  const book = () => nav(`/book/${ev.slug}`)
  const artists = showAllArtists ? ev.artists : ev.artists.slice(0, 5)
  const longDesc = ev.description.length > 220

  const statusPill = status && (
    <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[10.5px] font-medium', status === 'going_fast' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600')}>
      <LightningChargeFill size={9} /> {status === 'going_fast' ? 'Selling Fast' : 'Sales end soon'}
    </span>
  )

  const compact = (
    <div className="mx-auto flex h-[52px] max-w-[1000px] items-center gap-3 px-6">
      <Link to="/" aria-label="Home" className="mr-2 text-gray-500 hover:text-ink"><ChevronLeft /></Link>
      <h2 className="truncate text-[17px] font-semibold">{ev.title}</h2>
      <button aria-label="Share" onClick={() => share(ev.title, `/event/${ev.slug}`)} className="grid h-8 w-8 place-items-center rounded-full bg-gray-100 text-gray-700"><Share size={13} /></button>
      <button onClick={book} disabled={!bookable} className="ml-auto hidden rounded-md bg-primary px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50 lg:block">{ev.is_free ? 'Register' : 'Book Tickets'}</button>
    </div>
  )

  return (
    <>
      <Header compactTitle={scrolled ? compact : undefined} />
      {/* mobile top bar */}
      <div className="sticky top-14 z-30 flex items-center gap-3 border-b border-line bg-white px-3 py-2 md:hidden">
        <button aria-label="Back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} className="p-1"><ChevronLeft /></button>
        <h1 className="line-clamp-2 flex-1 text-[15px] font-medium leading-snug">{ev.title}</h1>
        <button aria-label="Share" onClick={() => share(ev.title, `/event/${ev.slug}`)} className="p-1 text-gray-600"><Share size={16} /></button>
      </div>

      <div className="mx-auto max-w-[1000px] px-3 pb-28 md:px-6 md:pb-10">
        {ev.status !== 'live' && ev.status !== 'completed' && ev.status !== 'cancelled' && (
          <p className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
            <Eye className="shrink-0" /> Preview – this is how your event will look once it is approved and published.
          </p>
        )}
        <h1 className="hidden pb-5 pt-6 text-[26px] font-semibold leading-tight md:block">{ev.title}</h1>
        <div className="flex flex-col gap-8 md:flex-row">
          {/* main column */}
          <div className="min-w-0 flex-1">
            <img src={ev.banner} alt={ev.title} className="mt-3 aspect-[16/9] w-full rounded-lg object-cover md:mt-0" />
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {ev.tags.map((t) => <span key={t} className="rounded bg-[#2b3445] px-2 py-0.5 text-[11px] text-white">{t}</span>)}
              <div className="ml-auto hidden items-center gap-4 text-[12px] md:flex">
                <span className="flex items-center gap-2 text-gray-700"><HandThumbsUp className="text-[#2a3fd0]" size={13} /> {ev.interest_label}</span>
                <button aria-label={ev.is_interested ? 'Remove from wishlist' : 'Add to wishlist'} onClick={like} className="text-red-500">{ev.is_interested ? <HeartFill /> : <Heart />}</button>
                <button aria-label="Share" onClick={() => share(ev.title, `/event/${ev.slug}`)} className="text-gray-700"><Share size={13} /></button>
              </div>
            </div>
            {hashtags.length > 0 && <p className="mt-2 hidden gap-3 text-[11.5px] text-gray-600 md:flex">{hashtags.map((h) => <span key={h}>#{h}</span>)}</p>}

            {/* mobile interest */}
            <div className="mt-4 flex items-center justify-between gap-3 px-2 md:hidden">
              {ev.interest_count > 0 ? (
                <span className="flex items-center gap-2 text-[14px] text-gray-700"><span className="font-semibold text-green-600">↗ {ev.interest_count}</span> people interested</span>
              ) : (
                <span className="flex items-center gap-2 text-[14px]"><HandThumbsUp /> Be the first to show interest</span>
              )}
              <button onClick={like} className={clsx('rounded-md border px-3 py-1 text-[13px]', ev.is_interested ? 'border-accent bg-tint text-accent' : ev.interest_count > 0 ? 'border-accent text-accent' : 'border-gray-700')}>
                {ev.is_interested ? 'Interested ✓' : ev.interest_count > 0 ? 'Interested?' : "I'm Interested"}
              </button>
            </div>

            {/* mobile info list */}
            <div className="mt-4 px-2 md:hidden">
              <InfoRow icon={<Calendar4 />}>{dateText}{first && `, ${time12(first.start_time, true)}`}</InfoRow>
              <InfoRow icon={<ArrowRepeat />}>{duration(ev.duration_minutes)}</InfoRow>
              <InfoRow icon={<Broadcast />}>{formatLabel}</InfoRow>
              {ev.languages.length > 0 && <InfoRow icon={<Translate />}>{ev.languages.join(', ')}</InfoRow>}
              <InfoRow icon={<GeoAlt />}>
                <a href={ev.map_url} target="_blank" rel="noreferrer" className="flex items-center gap-2">{ev.venue_name}, {ev.city} <CursorFill className="text-[#2a3fd0]" /></a>
              </InfoRow>
              {ev.min_age > 0 && <InfoRow icon={<People />}>Age limit - {ev.min_age} yrs+</InfoRow>}
            </div>

            <section className="mt-6 hidden md:block">
              <h2 className="text-[18px] font-semibold">About This Event</h2>
              <p className={clsx('mt-3 max-w-[470px] whitespace-pre-line text-[13px] leading-relaxed text-gray-700', !expanded && 'line-clamp-2')}>{ev.description || 'Details coming soon.'}</p>
              {longDesc && <button onClick={() => setExpanded((x) => !x)} className="mt-1 text-[12.5px] font-medium text-[#1d4ed8]">{expanded ? 'Show Less' : 'Read More'}</button>}
            </section>

            {ev.artists.length > 0 && (
              <section className="mt-6 px-2 md:px-0">
                <div className="flex items-end justify-between">
                  <h2 className="text-[16px] font-medium md:text-[18px] md:font-semibold">Artists</h2>
                  {ev.artists.length > 5 && (
                    <button onClick={() => setShowAllArtists((s) => !s)} className="hidden items-center gap-1 text-[12px] font-medium text-[#3b46c4] md:flex">{showAllArtists ? 'Show less' : 'View All'} <ArrowRight /></button>
                  )}
                </div>
                <div className="relative">
                  <div ref={artistRow} className={clsx('scrollbar-none mt-3 flex gap-5 overflow-x-auto pb-2', showAllArtists && 'md:flex-wrap')}>
                    {artists.map((a) => (
                      <button key={a.id} onClick={() => setArtist(a)} className="w-[108px] shrink-0 text-center md:text-left">
                        <img src={a.photo} alt={a.name} className="h-[108px] w-[108px] rounded-full object-cover" />
                        <p className="mt-2 truncate text-[12.5px] font-medium text-gray-700">{a.name}</p>
                        <p className="text-[11px] text-gray-500">{a.role}</p>
                      </button>
                    ))}
                  </div>
                  {ev.artists.length > 4 && !showAllArtists && (
                    <button aria-label="More artists" onClick={() => artistRow.current?.scrollBy({ left: 260, behavior: 'smooth' })} className="absolute -right-4 top-10 hidden h-8 w-8 place-items-center rounded-full bg-white shadow md:grid"><ChevronRight size={12} /></button>
                  )}
                </div>
              </section>
            )}

            {/* mobile about */}
            <section className="mt-6 rounded-2xl bg-[#eef3fb] p-4 md:hidden">
              <h2 className="text-[16px] font-medium">About The Event</h2>
              <p className={clsx('mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-gray-700', !expanded && 'line-clamp-4')}>{ev.description || 'Details coming soon.'}</p>
              {longDesc && <button onClick={() => setExpanded((x) => !x)} className="mt-1 text-[13px] font-medium text-[#1d4ed8]">{expanded ? 'Show Less' : 'Read More'}</button>}
            </section>

            <button onClick={() => setModal('terms')} className="mt-6 flex w-full items-center justify-between rounded-lg border border-gray-300 px-4 py-3 text-[14px] md:mt-10 md:w-auto md:justify-start md:gap-2 md:border-0 md:p-0 md:text-[17px] md:font-medium">
              Terms &amp; Conditions <ChevronRight size={13} />
            </button>
            {(ev.seat_map || seatMaps.length > 0) && (
              <button onClick={() => setModal('seat')} className="mt-3 flex w-full items-center justify-between rounded-lg border border-gray-300 px-4 py-3 text-[14px] md:hidden">
                <span className="flex items-center gap-2"><Grid3x3Gap /> View Seat Map</span> <ChevronRight size={13} />
              </button>
            )}

            {hashtags.length > 0 && (
              <section className="mt-6 px-2 md:hidden">
                <h2 className="text-[16px] font-medium">Tags</h2>
                <div className="mt-2 flex flex-wrap gap-5 text-[13px] text-gray-600">{hashtags.map((h) => <span key={h}># {h}</span>)}</div>
              </section>
            )}
          </div>

          {/* side panel */}
          <aside className="w-full md:w-[245px] md:shrink-0">
            <div className="space-y-4 md:sticky md:top-[68px]">
              <div className="hidden rounded-xl border border-gray-100 bg-white px-6 py-3 shadow-card md:block">
                <InfoRow icon={<Calendar4 size={16} />}>
                  {dateText}
                  {first && <span className="block">{time12(first.start_time)}</span>}
                </InfoRow>
                <InfoRow icon={<Clock size={15} />}>{duration(ev.duration_minutes)} <span className="text-[10px] text-gray-400">Approx.</span></InfoRow>
                <InfoRow icon={<Broadcast size={15} />}>{formatLabel}</InfoRow>
                {ev.languages.length > 0 && <InfoRow icon={<Translate size={15} />}>{ev.languages.join(', ')}</InfoRow>}
                <InfoRow icon={<GeoAlt size={16} />}>
                  <p className="font-semibold">{ev.venue_name}</p>
                  <p className="font-semibold">{ev.city}</p>
                  {ev.map_url && <a href={ev.map_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#2a3fd0]">View on map <ArrowRight size={11} /></a>}
                </InfoRow>
                <InfoRow icon={<People size={15} />}>Age limit- <b>{ev.min_age ? `${ev.min_age} yrs+` : 'All ages'}</b></InfoRow>
                <div className="-mx-6 mt-1 border-t-2 border-dashed border-gray-200 px-6 pb-3 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span>{priceText}</span>
                    {statusPill}
                  </div>
                  <button onClick={book} disabled={!bookable} className="mt-4 flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#2a3fd0] text-[13px] font-medium text-white hover:bg-[#1f2fa8] disabled:bg-gray-300">
                    <ReceiptCutoff /> {soldOut ? 'Sold Out' : ev.status !== 'live' ? 'Bookings closed' : ev.is_free ? 'Register' : 'Book Tickets'}
                  </button>
                  {(ev.seat_map || seatMaps.length > 0) && (
                    <button onClick={() => setModal('seat')} className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-md border border-[#2a3fd0]/50 text-[12.5px] text-[#2a3fd0] hover:bg-tint">
                      <Grid3x3Gap /> View Seat Map
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-gray-100 bg-white px-5 py-5 shadow-card md:px-6">
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-[13px] font-semibold">Have a question?</p>
                    <p className="mt-1 text-[11px] leading-snug text-gray-500">Send your queries to the event organizer</p>
                  </div>
                  <Link to={`/organizers/${ev.organizer.slug}`}><Avatar src={ev.organizer.logo} name={ev.organizer.name} size={64} /></Link>
                </div>
                <button onClick={() => setModal('contact')} className="mt-4 flex h-9 w-full items-center justify-center gap-2 rounded-md border border-[#2a3fd0]/50 text-[12px] font-medium text-[#2a3fd0] hover:bg-tint">
                  <Telephone size={12} /> Contact Organizer <Send size={11} className="hidden md:block" />
                </button>
                <div className="mt-4 flex items-center justify-center gap-4">
                  {[
                    { href: ev.organizer.facebook, icon: Facebook, label: 'Facebook' },
                    { href: ev.organizer.twitter, icon: Twitter, label: 'Twitter' },
                    { href: ev.organizer.linkedin, icon: Linkedin, label: 'LinkedIn' },
                    { href: ev.organizer.instagram, icon: Instagram, label: 'Instagram' },
                  ].filter((s) => s.href).map((s) => (
                    <a key={s.label} href={s.href} target="_blank" rel="noreferrer" aria-label={s.label} className="grid h-8 w-8 place-items-center rounded-full bg-gray-50 text-[#2b3445] hover:bg-tint"><s.icon size={13} /></a>
                  ))}
                </div>
              </div>
              <button onClick={() => setModal('report')} className="ml-auto flex items-center gap-1.5 text-[11.5px] text-gray-700 hover:text-red-600">
                <FlagFill className="text-red-500" size={11} /> Report event
              </button>
            </div>
          </aside>
        </div>

        {around && around.length > 0 && (
          <section className="mt-12 md:mt-16">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-[17px] font-semibold">Events Around You</h2>
                <p className="mt-0.5 text-[11.5px] text-gray-600">Book your next experience now.</p>
              </div>
              <Link to="/events" className="flex items-center gap-2 text-[13px] font-medium text-[#3b46c4]">View All Events <ArrowRight /></Link>
            </div>
            <div className="scrollbar-none -mx-3 mt-5 flex snap-x gap-4 overflow-x-auto px-3 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-5 md:px-0">
              {around.slice(0, 4).map((e) => <EventCard key={e.id} ev={e} variant="compact" className="w-[70%] shrink-0 snap-center md:w-auto" />)}
            </div>
          </section>
        )}
      </div>

      {/* mobile sticky bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-line bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5 md:hidden">
        <div className="flex-1">
          <p className="text-[15px]">{ev.is_free ? 'Free' : ev.min_price ? `${inr(ev.min_price)} onwards` : ''}</p>
          {statusPill}
        </div>
        <button onClick={book} disabled={!bookable} className="h-11 w-[46%] rounded-md bg-[#2a3fd0] text-[14px] font-medium text-white disabled:bg-gray-300">
          {soldOut ? 'Sold Out' : ev.status !== 'live' ? 'Closed' : ev.is_free ? 'Register' : 'Book Tickets'}
        </button>
      </div>

      <Modal open={modal === 'terms'} onClose={() => setModal(null)} title="Terms & Conditions" className="max-w-xl">
        <ol className="list-decimal space-y-1.5 p-6 pl-10 text-[13px] leading-relaxed text-gray-700">
          {terms.map((t, i) => <li key={i}>{t}</li>)}
        </ol>
      </Modal>
      <Modal open={modal === 'seat'} onClose={() => setModal(null)} title="Seat Map" className="max-w-4xl">
        <div className="p-5">
          {seatMaps.length ? (
            <>
              <SeatMapDates maps={seatMaps} />
              <p className="mt-3 text-xs text-gray-500">
                {ev.seat_mode === 'select' ? 'Point at a seat to see its row, number and category.' : 'General entry – seats are not reserved. Point at a seat to see its row, number and category.'}
              </p>
            </>
          ) : ev.seat_map && <img src={ev.seat_map} alt="Seat map" className="w-full rounded-lg" />}
        </div>
      </Modal>
      <ContactModal ev={ev} open={modal === 'contact'} onClose={() => setModal(null)} />
      <ReportModal ev={ev} open={modal === 'report'} onClose={() => setModal(null)} />
      <ArtistModal artist={artist} onClose={() => setArtist(null)} />
    </>
  )
}
