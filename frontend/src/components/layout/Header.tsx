import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { BoxArrowRight, ChevronDown, ChevronRight, Heart, Person, PersonCircle, Search, Ticket } from 'react-bootstrap-icons'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { useCity } from '../../lib/city'
import { Avatar, Logo } from '../ui'

export const NAV = [
  { to: '/events', label: 'Events' },
  { to: '/dramas', label: 'Dramas' },
  { to: '/sports', label: 'Sports' },
  { to: '/activities', label: 'Activities' },
]

export function SearchBox({ className = '', autoFocus = false, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const loc = useLocation()
  const params = new URLSearchParams(loc.search)
  const [q, setQ] = useState(params.get('q') || '')
  const nav = useNavigate()
  return (
    <form
      role="search"
      className={clsx('flex items-center gap-2 rounded-md border border-gray-200 bg-white px-3', className)}
      onSubmit={(e) => {
        e.preventDefault()
        nav(`/search?q=${encodeURIComponent(q.trim())}`)
        onDone?.()
      }}
    >
      <Search className="shrink-0 text-gray-500" size={14} />
      <input
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search for  Events, Plays, Sports and Activities"
        aria-label="Search events"
        className="h-9 w-full bg-transparent text-[13px] placeholder:text-gray-400"
      />
    </form>
  )
}

function UserMenu() {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  if (!user) return null
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm hover:bg-gray-50">
        <Avatar src={user.avatar} name={user.full_name || 'Guest'} size={30} />
        <span className="hidden max-w-[120px] truncate lg:inline">Hi, {user.full_name?.split(' ')[0] || 'Guest'}</span>
      </button>
      {open && (
        <div className="animate-fade absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-lg border border-line bg-white py-1 text-sm shadow-lift">
          <div className="border-b border-line px-4 py-2.5">
            <p className="truncate font-medium">{user.display_name}</p>
            <p className="truncate text-xs text-muted">{user.email || user.phone}</p>
          </div>
          {[
            { to: '/account', label: 'Profile', icon: Person },
            { to: '/account/orders', label: 'Your Orders', icon: Ticket },
            { to: '/account/wishlist', label: 'Your Wishlist', icon: Heart },
          ].map((i) => (
            <Link key={i.to} to={i.to} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2 hover:bg-gray-50">
              <i.icon size={14} className="text-muted" /> {i.label}
            </Link>
          ))}
          {user.organizer && (
            <Link to="/organizer" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2 hover:bg-gray-50">
              <PersonCircle size={14} className="text-muted" /> Organizer dashboard
            </Link>
          )}
          <button onClick={() => { signOut(); setOpen(false); nav('/') }} className="flex w-full items-center gap-3 border-t border-line px-4 py-2 text-left text-red-600 hover:bg-red-50">
            <BoxArrowRight size={14} /> Sign Out
          </button>
        </div>
      )}
    </div>
  )
}

export default function Header({ compactTitle }: { compactTitle?: React.ReactNode }) {
  const { user, requireLogin } = useAuth()
  const { city, openPicker } = useCity()
  const [mobileSearch, setMobileSearch] = useState(false)

  return (
    <header className="sticky top-0 z-40 bg-white">
      {/* Desktop */}
      <div className={clsx('hidden border-b border-line md:block', compactTitle && 'md:hidden')}>
        <div className="flex h-[60px] items-center gap-6 px-5 lg:px-6">
          <Link to="/" aria-label="ShowIsHere home"><Logo /></Link>
          <SearchBox className="mx-auto w-full max-w-[400px]" />
          <button onClick={openPicker} className="flex items-center gap-2 text-[13px] text-ink hover:text-accent">
            {city?.name || 'Select city'} <ChevronDown size={10} className="text-gray-400" />
          </button>
          {user ? <UserMenu /> : (
            <button onClick={() => requireLogin()} className="rounded bg-brand px-4 py-1.5 text-xs font-medium text-white hover:bg-brand-dark">Sign in</button>
          )}
        </div>
        <nav className="border-t border-line bg-[#f7f8fa]">
          <div className="mx-auto flex h-9 max-w-[1000px] items-center justify-between px-4 text-[12.5px]">
            <div className="flex items-center gap-5">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} className={({ isActive }) => clsx('hover:text-accent', isActive ? 'font-medium text-accent' : 'text-ink')}>{n.label}</NavLink>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <Link to="/organizer" className="hover:text-accent">Create Events</Link>
              <Link to="/coupons" className="hover:text-accent">Coupon</Link>
              <Link to="/resend-tickets" className="hover:text-accent">Resend Tickets</Link>
            </div>
          </div>
        </nav>
      </div>
      {compactTitle && <div className="hidden border-b border-line shadow-sm md:block">{compactTitle}</div>}

      {/* Mobile */}
      <div className="border-b border-line md:hidden">
        <div className="flex h-14 items-center gap-3 px-4">
          <Link to="/" className="text-[22px] font-medium tracking-tight text-brand">showishere</Link>
          <button onClick={openPicker} className="flex items-center gap-0.5 text-xs text-ink">
            {city?.name || 'City'} <ChevronRight size={10} />
          </button>
          <button aria-label="Search" onClick={() => setMobileSearch((s) => !s)} className="ml-auto p-1.5 text-gray-600">
            <Search size={20} />
          </button>
        </div>
        {mobileSearch && <div className="px-4 pb-3"><SearchBox autoFocus onDone={() => setMobileSearch(false)} /></div>}
      </div>
    </header>
  )
}
