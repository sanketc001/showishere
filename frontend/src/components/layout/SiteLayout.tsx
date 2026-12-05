import clsx from 'clsx'
import { Envelope, Mic, PersonCircle } from 'react-bootstrap-icons'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { asset } from '../../lib/format'
import Footer from './Footer'
import Header from './Header'

export function MobileTabBar() {
  const { user, requireLogin } = useAuth()
  const nav = useNavigate()
  const item = 'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]'
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Primary">
      <NavLink to="/" end className={({ isActive }) => clsx(item, isActive ? 'text-brand' : 'text-gray-500')}>
        {({ isActive }) => (<><img src={asset('brand/logo.png')} alt="" className={clsx('h-5', !isActive && 'opacity-60 grayscale')} />Home</>)}
      </NavLink>
      <NavLink to="/events" className={({ isActive }) => clsx(item, isActive ? 'text-brand' : 'text-gray-500')}><Mic size={18} />Events</NavLink>
      <NavLink to="/resend-tickets" className={({ isActive }) => clsx(item, isActive ? 'text-brand' : 'text-gray-500')}><Envelope size={18} />Resend tickets</NavLink>
      <button
        onClick={() => (user ? nav('/account') : requireLogin(() => nav('/account')))}
        className={clsx(item, 'text-gray-500')}
      >
        <PersonCircle size={18} />Profile
      </button>
    </nav>
  )
}

export default function SiteLayout() {
  const { pathname } = useLocation()
  const isDetail = pathname.startsWith('/event/')
  const isAccount = pathname.startsWith('/account')
  return (
    <div className="flex min-h-screen flex-col">
      {!isDetail && <Header />}
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer showPartner={!isDetail && !isAccount} />
      {!isDetail && <MobileTabBar />}
    </div>
  )
}
