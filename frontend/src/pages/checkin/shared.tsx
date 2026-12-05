import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useCallback, type ReactNode } from 'react'
import { BarChartLine, ChevronLeft, CardChecklist, QrCodeScan } from 'react-bootstrap-icons'
import { NavLink, useNavigate } from 'react-router-dom'
import { api, ApiError, tokens } from '../../lib/api'

export type StaffMe = {
  staff: { id: number; name: string; gate: string }
  event: { title: string; thumbnail: string; date: string | null; time: string | null; venue: string }
  access: string[]
  synced: number
  synced_at: string
}

export type TicketInfo = {
  code: string
  name: string
  ticket_type: string
  mode: string
  event: string
  date: string | null
  time: string | null
  count: number
  status: string
  checked_in_at: string | null
  gate: string | null
}

export type VerifyResult = { result: 'valid' | 'success' | 'already' | 'invalid' | 'wrong_gate'; ticket: TicketInfo | null }

/** Staff API call that bounces back to the login screen when the session expires. */
export function useStaffApi() {
  const navigate = useNavigate()
  return useCallback(
    async <T,>(path: string, body?: unknown): Promise<T> => {
      try {
        return await api<T>(path, { staff: true, body })
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          tokens.setStaff(null)
          navigate('/checkin', { replace: true, state: { msg: e.message } })
        }
        throw e
      }
    },
    [navigate],
  )
}

export function useMe() {
  const call = useStaffApi()
  return useQuery({ queryKey: ['checkin', 'me'], queryFn: () => call<StaffMe>('/checkin/me'), staleTime: 60_000 })
}

export function StaffHeader({ back, onBack, title, right }: { back?: string | number; onBack?: () => void; title?: ReactNode; right?: ReactNode }) {
  const navigate = useNavigate()
  const { data } = useMe()
  return (
    <header className="sticky top-0 z-20 bg-brand text-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="flex h-16 items-center gap-2 px-3">
        {(back !== undefined || onBack) && (
          <button
            aria-label="Back"
            onClick={() => (onBack ? onBack() : typeof back === 'number' ? navigate(back) : navigate(back ?? '/checkin/home'))}
            className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"
          >
            <ChevronLeft size={20} />
          </button>
        )}
        <div className={clsx('min-w-0 flex-1 truncate text-lg font-medium', back === undefined && !onBack && 'pl-2')}>
          {title ?? (data ? `${data.staff.gate} · ${data.staff.name}` : 'Check-In')}
        </div>
        {right ?? <LiveDot />}
      </div>
    </header>
  )
}

export function LiveDot() {
  return (
    <span className="mr-2 flex items-center gap-2 text-base text-green-300">
      <span className="relative flex h-3.5 w-3.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />
        <span className="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-white/80 bg-green-500" />
      </span>
      Live
    </span>
  )
}

const tabs = [
  { to: '/checkin/scan', label: 'Scan', icon: QrCodeScan },
  { to: '/checkin/live', label: 'Live count', icon: BarChartLine },
  { to: '/checkin/activity', label: 'Activity', icon: CardChecklist },
]

export function TabBar() {
  return (
    <nav
      className="sticky bottom-0 z-20 grid grid-cols-3 border-t border-gray-200 bg-white"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            clsx('flex min-h-[60px] flex-col items-center justify-center gap-1 text-[13px]', isActive ? 'text-accent' : 'text-gray-700')
          }
        >
          <Icon size={20} />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

const AVATAR_COLORS = ['bg-blue-100 text-blue-700', 'bg-violet-100 text-violet-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700']

export function Letter({ name, size = 44 }: { name: string; size?: number }) {
  const ch = (name || 'G').trim()[0]?.toUpperCase() || 'G'
  const color = AVATAR_COLORS[ch.charCodeAt(0) % AVATAR_COLORS.length]
  return (
    <span style={{ width: size, height: size, fontSize: size * 0.45 }} className={clsx('inline-flex shrink-0 items-center justify-center rounded-full font-medium', color)}>
      {ch}
    </span>
  )
}

export function timeOf(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

/** Phone-width column: full bleed on mobile, framed card on larger screens. */
export function PhoneFrame({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <div className={dark ? 'min-h-dvh bg-brand md:bg-slate-200 md:py-8' : 'min-h-dvh bg-gray-50 md:bg-slate-200 md:py-8'}>
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-white md:min-h-[calc(100dvh-4rem)] md:rounded-[28px] md:shadow-2xl">
        {children}
      </div>
    </div>
  )
}

