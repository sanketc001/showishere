import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { tokens } from '../../lib/api'
import Activity from './Activity'
import StaffHome from './StaffHome'
import LiveCount from './LiveCount'
import Scan from './Scan'
import StaffLogin from './StaffLogin'

function RequireStaff({ children }: { children: ReactNode }) {
  if (!tokens.staff) return <Navigate to="/checkin" replace />
  return <>{children}</>
}

export default function CheckinApp() {
  return (
    <Routes>
      <Route index element={<StaffLogin />} />
      <Route path="home" element={<RequireStaff><StaffHome /></RequireStaff>} />
      <Route path="scan" element={<RequireStaff><Scan /></RequireStaff>} />
      <Route path="live" element={<RequireStaff><LiveCount /></RequireStaff>} />
      <Route path="activity" element={<RequireStaff><Activity /></RequireStaff>} />
      <Route path="*" element={<Navigate to="/checkin" replace />} />
    </Routes>
  )
}
