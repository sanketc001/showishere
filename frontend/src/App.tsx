import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { PageLoader } from './components/ui'
import SiteLayout from './components/layout/SiteLayout'
import LoginModal from './components/LoginModal'
import CityModal from './components/CityModal'
import BootScreen from './components/BootScreen'
import Home from './pages/Home'

const RELOADED = 'sih_chunk_reload'

/**
 * lazy() that survives a page chunk failing to load: retries twice (flaky network or CDN),
 * then reloads once, which also picks up a newer deployment whose chunks have new names.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const mod = await load()
        sessionStorage.removeItem(RELOADED)
        return mod
      } catch (err) {
        if (attempt < 2) { await new Promise((r) => setTimeout(r, 1000 * (attempt + 1))); continue }
        if (!sessionStorage.getItem(RELOADED)) {
          sessionStorage.setItem(RELOADED, '1')
          window.location.reload()
          return new Promise<never>(() => {})
        }
        throw err
      }
    }
  })
}

const Listing = lazyPage(() => import('./pages/Listing'))
const EventDetail = lazyPage(() => import('./pages/EventDetail'))
const OrganizerPage = lazyPage(() => import('./pages/OrganizerPage'))
const Account = lazyPage(() => import('./pages/Account'))
const ResendTickets = lazyPage(() => import('./pages/ResendTickets'))
const Coupons = lazyPage(() => import('./pages/Coupons'))
const InfoPage = lazyPage(() => import('./pages/InfoPage'))
const NotFound = lazyPage(() => import('./pages/NotFound'))
const SelectTickets = lazyPage(() => import('./pages/booking/SelectTickets'))
const SelectSeats = lazyPage(() => import('./pages/booking/SelectSeats'))
const Details = lazyPage(() => import('./pages/booking/Details'))
const Payment = lazyPage(() => import('./pages/booking/Payment'))
const Confirmation = lazyPage(() => import('./pages/booking/Confirmation'))
const OrganizerApp = lazyPage(() => import('./pages/organizer/OrganizerApp'))
const CheckinApp = lazyPage(() => import('./pages/checkin/CheckinApp'))
const AdminShell = lazyPage(() => import('./pages/AdminShell'))

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route index element={<Home />} />
            <Route path="events" element={<Listing section="events" />} />
            <Route path="dramas" element={<Listing section="dramas" />} />
            <Route path="sports" element={<Listing section="sports" />} />
            <Route path="activities" element={<Listing section="activities" />} />
            <Route path="search" element={<Listing />} />
            <Route path="event/:slug" element={<EventDetail />} />
            <Route path="organizers/:slug" element={<OrganizerPage />} />
            <Route path="account/*" element={<Account />} />
            <Route path="resend-tickets" element={<ResendTickets />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="page/:slug" element={<InfoPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="book/:slug" element={<SelectTickets />} />
          <Route path="book/:slug/seats" element={<SelectSeats />} />
          <Route path="book/:slug/details" element={<Details />} />
          <Route path="pay/:bookingId" element={<Payment />} />
          <Route path="booking/:bookingId" element={<Confirmation />} />
          <Route path="organizer/*" element={<OrganizerApp />} />
          <Route path="checkin/*" element={<CheckinApp />} />
          <Route path="admin/*" element={<AdminShell />} />
        </Routes>
      </Suspense>
      <LoginModal />
      <CityModal />
      <BootScreen />
    </>
  )
}
