import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { PageLoader } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import Dashboard from './Dashboard'
import { Favorites, MyTickets } from './BuyerPages'
import Attendees from './event/Attendees'
import CheckIn from './event/CheckIn'
import EventDetails from './event/Details'
import DiscountPage from './event/Discount'
import EventOverview from './event/Overview'
import EventSettings from './event/Settings'
import Tickets from './event/Tickets'
import Kyc from './Kyc'
import { PortalShell } from './layout'
import OrgLogin from './Login'
import MyEvents from './MyEvents'
import Paycheque from './Paycheque'
import Profile from './Profile'
import Report from './Report'
import EventWizard from './wizard/EventWizard'

/** A new wizard for every navigation, so "Create new event" from inside the wizard starts empty. */
function FreshWizard() {
  return <EventWizard key={useLocation().key} />
}

function RequireOrganizer() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="min-h-screen"><PageLoader /></div>
  if (!user || !user.organizer) return <Navigate to="/organizer/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

export default function OrganizerApp() {
  return (
    <Routes>
      <Route path="login" element={<OrgLogin />} />
      <Route element={<RequireOrganizer />}>
        <Route path="kyc" element={<Kyc />} />
        <Route element={<PortalShell variant="main" />}>
          <Route index element={<Dashboard />} />
          <Route path="events" element={<MyEvents />} />
          <Route path="events/new" element={<FreshWizard />} />
          <Route path="events/:id/edit" element={<FreshWizard />} />
          <Route path="paycheque" element={<Paycheque />} />
          <Route path="report" element={<Report />} />
          <Route path="profile" element={<Profile />} />
          <Route path="my-tickets" element={<MyTickets />} />
          <Route path="favorites" element={<Favorites />} />
        </Route>
        <Route path="events/:id" element={<PortalShell variant="event" />}>
          <Route index element={<EventOverview />} />
          <Route path="attendees" element={<Attendees />} />
          <Route path="details" element={<EventDetails />} />
          <Route path="tickets" element={<Tickets />} />
          <Route path="discount" element={<DiscountPage />} />
          <Route path="checkin" element={<CheckIn />} />
          <Route path="settings" element={<EventSettings />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/organizer" replace />} />
    </Routes>
  )
}
