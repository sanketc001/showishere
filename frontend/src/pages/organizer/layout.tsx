import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  BoxArrowRight, Bell, Calendar4, CalendarEvent, ChevronDown, ClockHistory, FileEarmarkBarGraph, GearFill, GeoAlt,
  GraphUpArrow, Heart, House, List, Person, QrCodeScan, Ticket, TicketPerforated, Wallet, XLg,
  Download, FileText, Percent,
} from 'react-bootstrap-icons'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar, Logo } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { dateShort } from '../../lib/format'
import { eventMode, KycNotice, timeAgo, useEventId, useOrgEvent, useOrgProfile } from './shared'

type Notification = { id: number; title: string; body: string; link: string; is_read: boolean; created_at: string }

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { user, reload } = useAuth()
  const { data = [] } = useQuery({ queryKey: ['notifications'], queryFn: () => api<Notification[]>('/auth/notifications'), refetchInterval: 60_000 })
  const unread = data.filter((n) => !n.is_read).length || user?.unread_notifications || 0
  const markRead = useMutation({
    mutationFn: () => api('/auth/notifications', { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['notifications'] }); reload() },
  })
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-gray-700 hover:bg-gray-100" aria-label="Notifications">
        <Bell size={18} />
        <span className="text-sm">{unread}</span>
        <ChevronDown size={10} className="text-gray-400" />
      </button>
      {open && (
        <div className="animate-fade absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lift">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && <button className="text-xs text-accent hover:underline" onClick={() => markRead.mutate()}>Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {data.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">You're all caught up.</p>}
            {data.map((n) => (
              <button
                key={n.id}
                onClick={() => { setOpen(false); if (n.link?.startsWith('/organizer')) navigate(n.link) }}
                className={clsx('block w-full border-b border-gray-50 px-4 py-3 text-left hover:bg-gray-50', !n.is_read && 'bg-tint/60')}
              >
                <p className="text-sm font-medium text-ink">{n.title}</p>
                {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{n.body}</p>}
                <p className="mt-1 text-[11px] text-gray-400">{timeAgo(n.created_at)}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { user, signOut } = useAuth()
  const { data: profile } = useOrgProfile()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  const name = profile?.name || user?.organizer?.name || user?.display_name || 'Organizer'
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-gray-100">
        <Avatar src={profile?.logo || user?.avatar} name={name} size={34} />
        <span className="hidden max-w-40 truncate text-[17px] text-gray-800 sm:block">{name}</span>
      </button>
      {open && (
        <div className="animate-fade absolute right-0 z-40 mt-2 w-48 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lift">
          <Link to="/organizer/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-gray-50"><Person /> Profile</Link>
          <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-gray-50"><House /> Visit website</Link>
          <button onClick={() => { signOut(); navigate('/organizer/login') }} className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-gray-50"><BoxArrowRight /> Sign out</button>
        </div>
      )}
    </div>
  )
}

function Rail({ onNavigate }: { onNavigate?: () => void }) {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const link = (to: string, icon: ReactNode, label: string, end = false) => (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      title={label}
      aria-label={label}
      className={({ isActive }) => clsx('relative grid h-11 w-full place-items-center text-white/90 transition hover:text-white', isActive && 'before:absolute before:left-0 before:top-1 before:h-9 before:w-1 before:rounded-r before:bg-white')}
    >
      {icon}
    </NavLink>
  )
  return (
    <div className="flex w-[52px] shrink-0 flex-col items-center bg-sidebar py-4">
      {link('/organizer', <House size={22} />, 'Dashboard', true)}
      <div className="mt-[18vh] flex w-full flex-col gap-3">
        {link('/organizer/my-tickets', <TicketPerforated size={20} />, 'My tickets')}
        {link('/organizer/favorites', <Heart size={19} />, 'My favorites')}
        {link('/organizer/profile', <Person size={21} />, 'Profile')}
      </div>
      <button
        onClick={() => { signOut(); navigate('/organizer/login') }}
        className="mt-auto grid h-11 w-full place-items-center text-white/90 hover:text-white"
        aria-label="Sign out"
        title="Sign out"
      >
        <BoxArrowRight size={22} />
      </button>
    </div>
  )
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t) }, [])
  return now
}

function NavItem({ to, icon, label, end, onNavigate, disabled }: { to: string; icon?: ReactNode; label: string; end?: boolean; onNavigate?: () => void; disabled?: boolean }) {
  if (disabled) {
    return (
      <span title="Not available for this event" aria-disabled="true" className="flex cursor-not-allowed items-center gap-4 rounded-md border-l-[3px] border-transparent px-5 py-3 text-[15px] text-gray-300">
        {icon && <span className="w-5 text-current">{icon}</span>}
        {label}
      </span>
    )
  }
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) => clsx(
        'flex items-center gap-4 rounded-md px-5 py-3 text-[15px] transition',
        isActive ? 'border-l-[3px] border-accent bg-tint font-medium text-accent' : 'border-l-[3px] border-transparent text-gray-700 hover:bg-gray-50',
      )}
    >
      {icon && <span className="w-5 text-current">{icon}</span>}
      {label}
    </NavLink>
  )
}

function MainSide({ onNavigate }: { onNavigate?: () => void }) {
  const now = useNow()
  return (
    <div className="flex h-full flex-col px-3 py-6">
      <div className="px-4">
        <h2 className="text-2xl font-medium text-gray-900">Dashboard</h2>
        <div className="mt-3 flex gap-3 text-xs text-gray-500">
          <Calendar4 className="mt-0.5" />
          <div>
            <p>{now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
            <p>{now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}</p>
          </div>
        </div>
      </div>
      <nav className="mt-8 flex flex-col gap-1.5">
        <NavItem to="/organizer" end icon={<GraphUpArrow size={18} />} label="Overview" onNavigate={onNavigate} />
        <NavItem to="/organizer/events" icon={<Calendar4 size={18} />} label="My Events" onNavigate={onNavigate} />
        <NavItem to="/organizer/paycheque" icon={<Wallet size={18} />} label="Paycheque" onNavigate={onNavigate} />
        <NavItem to="/organizer/report" icon={<FileEarmarkBarGraph size={18} />} label="Report" onNavigate={onNavigate} />
      </nav>
    </div>
  )
}

function splitTitle(title: string) {
  const parts = title.split(' ')
  if (parts.length < 3) return [title, '']
  const tailCount = parts.length > 4 ? 2 : 1
  return [parts.slice(0, -tailCount).join(' '), parts.slice(-tailCount).join(' ')]
}

function EventSide({ onNavigate }: { onNavigate?: () => void }) {
  const id = useEventId()
  const { data: ev } = useOrgEvent(id)
  const closed = eventMode(ev) === 'closed'
  const [head, tail] = splitTitle(ev?.title || '')
  const pct = ev && ev.capacity ? Math.round((ev.sold * 100) / ev.capacity) : 0
  const base = `/organizer/events/${id}`
  return (
    <div className="flex h-full flex-col px-3 py-6">
      <div className="px-4">
        <Link to="/organizer/events" onClick={onNavigate} className="mb-3 inline-block text-xs text-gray-400 hover:text-accent">← All events</Link>
        <h2 className="text-xl font-semibold leading-snug text-gray-900">
          {head} {tail && <span className="text-accent">{tail}</span>}
        </h2>
        {ev && (
          <div className="mt-4 space-y-2 text-[11px] text-gray-500">
            <p className="flex gap-2"><GeoAlt className="mt-0.5 shrink-0" /> {[ev.venue_name, ev.city].filter(Boolean).join(', ') || 'Venue TBA'}</p>
            {ev.start && (
              <p className="flex gap-2"><CalendarEvent className="mt-0.5 shrink-0" />
                <span>{dateShort(ev.start.date)}{ev.start.last_date !== ev.start.date ? ` – ${dateShort(ev.start.last_date)}` : ''}<br />{ev.start.time?.slice(0, 5)}{ev.start.end_time ? ` to ${ev.start.end_time.slice(0, 5)}` : ''}</span>
              </p>
            )}
          </div>
        )}
        <div className="mt-6">
          <p className="text-lg font-semibold">{pct}%</p>
          <div className="mt-2 h-1.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, pct)}%` }} /></div>
          <p className="mt-1 text-[11px] text-gray-400">{ev ? `${ev.sold} of ${ev.capacity} tickets sold` : ''}</p>
        </div>
      </div>
      <nav className="mt-6 flex flex-col gap-1">
        <NavItem to={base} end icon={<GraphUpArrow size={16} />} label="Overview" onNavigate={onNavigate} />
        <NavItem to={`${base}/attendees`} icon={<Download size={16} />} label="Export list" onNavigate={onNavigate} />
        <NavItem to={`${base}/details`} icon={<FileText size={16} />} label="Event Details" onNavigate={onNavigate} />
        <NavItem to={`${base}/tickets`} icon={<Ticket size={16} />} label="Tickets" onNavigate={onNavigate} />
        <NavItem to={`${base}/discount`} icon={<Percent size={16} />} label="Discount" onNavigate={onNavigate} disabled={closed} />
        <NavItem to={`${base}/checkin`} icon={<QrCodeScan size={16} />} label="Check In" onNavigate={onNavigate} disabled={closed} />
        <NavItem to={`${base}/settings`} icon={<GearFill size={16} />} label="Settings" onNavigate={onNavigate} />
      </nav>
      {ev && (
        <div className="mt-auto flex items-center gap-1.5 border-t border-gray-100 px-4 pt-5 text-sm text-gray-700">
          {ev.display_status === 'live'
            ? <><span className="h-2 w-2 rounded-full bg-green-500" /> Event is Live</>
            : <span className="text-xs capitalize text-gray-500"><ClockHistory className="mr-1 inline" /> Status: {ev.display_status.replace('_', ' ')}</span>}
        </div>
      )}
    </div>
  )
}

const HeaderSlotContext = createContext<HTMLElement | null>(null)

/** Renders its children in the centre of the fixed portal header (desktop), e.g. wizard step tabs. */
export function PortalHeaderCenter({ children }: { children: ReactNode }) {
  const el = useContext(HeaderSlotContext)
  return el ? createPortal(children, el) : null
}

export function PortalShell({ variant }: { variant: 'main' | 'event' }) {
  const [drawer, setDrawer] = useState(false)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const mainRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const { data: profile } = useOrgProfile()
  useEffect(() => { setDrawer(false); mainRef.current?.scrollTo(0, 0) }, [pathname])
  const Side = variant === 'event' ? EventSide : MainSide
  return (
    <HeaderSlotContext.Provider value={slot}>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-white">
        <header className="z-30 flex h-[62px] shrink-0 items-center justify-between gap-3 border-b border-gray-200 bg-white px-3 md:px-5">
          <div className="flex shrink-0 items-center gap-2">
            <button className="rounded-md p-2 text-gray-700 hover:bg-gray-100 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
              <List size={22} />
            </button>
            <Link to="/organizer" className="flex items-center" aria-label="Dashboard"><Logo /></Link>
          </div>
          <div ref={setSlot} className="hidden min-w-0 flex-1 justify-center overflow-x-auto lg:flex" />
          <div className="flex shrink-0 items-center gap-2 md:gap-4">
            <NotificationBell />
            <span className="hidden h-7 w-px bg-gray-200 sm:block" />
            <UserMenu />
          </div>
        </header>
        <div className="flex min-h-0 flex-1">
          <aside className="hidden shrink-0 lg:flex">
            <Rail />
            <div className="w-[230px] overflow-y-auto border-r border-gray-100 bg-white"><Side /></div>
          </aside>
          {drawer && (
            <div className="animate-fade fixed inset-0 z-50 flex bg-black/40 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
              <div className="animate-slide-up flex h-full">
                <Rail onNavigate={() => setDrawer(false)} />
                <div className="relative w-[250px] overflow-y-auto bg-white">
                  <button className="absolute right-2 top-2 rounded-full p-2 text-gray-500 hover:bg-gray-100" onClick={() => setDrawer(false)} aria-label="Close menu"><XLg /></button>
                  <Side onNavigate={() => setDrawer(false)} />
                </div>
              </div>
            </div>
          )}
          <main ref={mainRef} className="min-w-0 flex-1 overflow-y-auto bg-[#fbfcfe]">
            <div className="mx-auto w-full max-w-[1280px] px-4 py-6 md:px-8">
              {profile && profile.kyc_status !== 'approved' && <div className="mb-5"><KycNotice status={profile.kyc_status} /></div>}
              {profile?.kyc_status === 'approved' && profile.kyc_expired && <div className="mb-5"><KycNotice status="expired" /></div>}
              <Outlet />
            </div>
          </main>
        </div>
        <footer className="shrink-0 border-t border-gray-200 bg-white px-6 py-3 text-right text-xs text-gray-700">ShowIsHere © 2026 — All rights reserved</footer>
      </div>
    </HeaderSlotContext.Provider>
  )
}
