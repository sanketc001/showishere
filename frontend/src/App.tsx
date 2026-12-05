import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { PageLoader } from './components/ui'
import SiteLayout from './components/layout/SiteLayout'
import LoginModal from './components/LoginModal'
import CityModal from './components/CityModal'
import BootScreen from './components/BootScreen'
import Home from './pages/Home'

const Listing = lazy(() => import('./pages/Listing'))
const EventDetail = lazy(() => import('./pages/EventDetail'))
const OrganizerPage = lazy(() => import('./pages/OrganizerPage'))
const Account = lazy(() => import('./pages/Account'))
const ResendTickets = lazy(() => import('./pages/ResendTickets'))
const Coupons = lazy(() => import('./pages/Coupons'))
const InfoPage = lazy(() => import('./pages/InfoPage'))
const NotFound = lazy(() => import('./pages/NotFound'))
const SelectTickets = lazy(() => import('./pages/booking/SelectTickets'))
const Details = lazy(() => import('./pages/booking/Details'))
const Payment = lazy(() => import('./pages/booking/Payment'))
const Confirmation = lazy(() => import('./pages/booking/Confirmation'))
const OrganizerApp = lazy(() => import('./pages/organizer/OrganizerApp'))
const CheckinApp = lazy(() => import('./pages/checkin/CheckinApp'))
const AdminShell = lazy(() => import('./pages/AdminShell'))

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
