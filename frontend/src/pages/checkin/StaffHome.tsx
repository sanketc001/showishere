import { useQueryClient } from '@tanstack/react-query'
import { ArrowClockwise, BoxArrowRight, Calendar3, CheckCircleFill, CheckLg, Clock, GeoAlt, LockFill, People } from 'react-bootstrap-icons'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorState, PageLoader } from '../../components/ui'
import { tokens } from '../../lib/api'
import { dayShort, parseDate, time12 } from '../../lib/format'
import { Letter, PhoneFrame, TabBar, timeOf, useMe } from './shared'

function longDate(d: string) {
  const x = parseDate(d)
  return `${x.getDate()} ${x.toLocaleString('en-US', { month: 'short' })} ${x.getFullYear()} (${dayShort(d)})`
}

export default function StaffHome() {
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useMe()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const logout = () => {
    tokens.setStaff(null)
    qc.removeQueries({ queryKey: ['checkin'] })
    navigate('/checkin', { replace: true })
  }

  return (
    <PhoneFrame>
      <header className="sticky top-0 z-20 bg-brand text-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex h-20 items-center gap-3 px-4">
          <span className="relative">
            <Letter name={data?.staff.name || 'S'} size={44} />
            <span className="absolute -right-0.5 bottom-0 h-3.5 w-3.5 rounded-full border-2 border-brand bg-green-500" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-medium">Hello, {data?.staff.name || '…'}</p>
            <p className="text-xs text-white/70">Staff · {data?.staff.gate}</p>
          </div>
          <button aria-label="Log out" onClick={logout} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10">
            <BoxArrowRight size={20} />
          </button>
        </div>
      </header>

      <main className="flex-1 space-y-4 bg-gray-50 p-4">
        {isLoading ? <PageLoader /> : error ? <ErrorState message={(error as Error).message} onRetry={() => refetch()} /> : data && (
          <>
            <section className="flex gap-4 rounded-2xl border border-gray-100 bg-white p-3 shadow-card">
              {data.event.thumbnail
                ? <img src={data.event.thumbnail} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover" />
                : <div className="h-24 w-24 shrink-0 rounded-xl bg-tint" />}
              <div className="min-w-0 space-y-1.5 py-1">
                <h2 className="line-clamp-2 text-lg font-semibold leading-tight">{data.event.title}</h2>
                {data.event.date && <p className="flex items-center gap-2 text-xs text-gray-600"><Calendar3 className="shrink-0" /> {longDate(data.event.date)}</p>}
                {data.event.time && <p className="flex items-center gap-2 text-xs text-gray-600"><Clock className="shrink-0" /> {time12(data.event.time)}</p>}
                <p className="flex items-center gap-2 text-xs text-gray-600"><GeoAlt className="shrink-0" /> <span className="truncate">{data.event.venue}</span></p>
              </div>
            </section>

            <section className="rounded-2xl bg-tint p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-brand"><LockFill size={11} /> YOUR ACCESS</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.access.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-brand shadow-sm">
                    <span className="grid h-4 w-4 place-items-center rounded-full bg-accent text-white"><CheckLg size={10} /></span>
                    {a}
                  </span>
                ))}
              </div>
            </section>

            <section className="flex items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-indigo-600"><People size={20} /></span>
              <div className="flex-1">
                <p className="font-semibold text-indigo-700">{data.synced} tickets synced</p>
                <p className="flex items-center gap-1 text-xs text-gray-500">
                  <CheckCircleFill className="text-green-500" size={11} />
                  Updated {Date.now() - dataUpdatedAt < 60_000 ? 'just now' : `at ${timeOf(new Date(dataUpdatedAt).toISOString())}`}
                </p>
              </div>
              <button aria-label="Sync tickets" onClick={() => refetch()} className="grid h-11 w-11 place-items-center rounded-full text-gray-500 hover:bg-white">
                <ArrowClockwise size={18} className={isFetching ? 'animate-spin' : ''} />
              </button>
            </section>

            <Link to="/checkin/scan" className="flex items-center gap-4 rounded-2xl border border-green-200 bg-green-50 p-5 transition hover:bg-green-100">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-green-600 text-white shadow-md"><CheckLg size={28} /></span>
              <div>
                <p className="text-lg font-semibold text-green-700">Scanner Ready</p>
                <p className="text-sm text-green-700/70">Ready to scan tickets</p>
              </div>
            </Link>
          </>
        )}
      </main>
      <TabBar />
    </PhoneFrame>
  )
}
