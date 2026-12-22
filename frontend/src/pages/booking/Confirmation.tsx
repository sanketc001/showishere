import { useQuery } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { CheckCircleFill, ChevronLeft, ChevronRight, Download } from 'react-bootstrap-icons'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState, PageLoader, Spinner } from '../../components/ui'
import { api, download } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { dateLong, inr2, time12 } from '../../lib/format'
import { useToast } from '../../lib/toast'
import type { Order } from '../../lib/types'

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[130px_1fr] gap-3 py-1 text-[13.5px]"><span className="text-gray-800">{k}</span><span className="break-words">{v || '—'}</span></div>
}

export default function Confirmation() {
  const { bookingId = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { user } = useAuth()
  const { data: order, isLoading, error } = useQuery({ queryKey: ['order', bookingId], queryFn: () => api<Order>(`/orders/${bookingId}`), refetchOnMount: 'always' })
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)

  if (isLoading) return <PageLoader />
  if (error || !order) return <ErrorState message={(error as Error)?.message || 'Booking not found'} />
  const t = order.tickets[i]
  const dl = async () => {
    setBusy(true)
    try { await download(`/orders/${order.booking_id}/ticket.pdf`, `ticket-${order.booking_id}.pdf`) } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  const address = [user?.address, user?.city].filter(Boolean).join(', ')

  return (
    <div className="min-h-screen bg-[#f6f9fe]">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-[720px] items-center px-3">
          <button aria-label="Back" onClick={() => nav('/account/orders')} className="p-2"><ChevronLeft /></button>
          <h1 className="flex-1 pr-10 text-center text-[16px]">E- Receipt</h1>
        </div>
      </header>
      <div className="mx-auto max-w-[560px] space-y-3 px-4 pb-10 pt-4">
        {order.status === 'paid' && (
          <div className="flex items-center gap-3 rounded-2xl bg-green-50 px-5 py-4 text-green-800">
            <CheckCircleFill size={26} className="animate-pop shrink-0 text-green-600" />
            <div>
              <p className="font-semibold">{order.event.is_free ? 'Registration confirmed!' : 'Booking confirmed!'}</p>
              <p className="text-xs">Your M-Ticket has been sent to {order.buyer_email}.</p>
            </div>
          </div>
        )}
        <div className="rounded-2xl bg-[#eef4fc] px-6 py-5">
          <Row k="Name" v={order.buyer_name} />
          <Row k="Phone" v={order.buyer_phone} />
          <Row k="Email" v={order.buyer_email} />
          <Row k="Address" v={address} />
        </div>
        <div className="rounded-2xl bg-[#eef4fc] px-6 py-5">
          <Row k="Event" v={<Link to={`/event/${order.event.slug}`} className="hover:text-accent">{order.event.title}, {order.event.venue_name}</Link>} />
          {order.slot && <Row k="Date & Time" v={`${dateLong(order.slot.date)} | ${time12(order.slot.start_time)}`} />}
          <Row k="Booking ID" v={order.booking_id} />
          <Row k="Ticket Type" v={Array.from(new Set(order.tickets.map((x) => x.ticket_type))).join(', ')} />
          {order.tickets.some((x) => x.seat) && <Row k="Seats" v={order.tickets.map((x) => x.seat).filter(Boolean).join(', ')} />}
          <Row k="Booking Date & Time" v={new Date(order.paid_at || order.created_at).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).replace(',', ';')} />
          <Row k="Payment Methods" v={order.payment_method === 'FREE' ? 'Free registration' : order.payment_method} />
          <Row k="Amount Paid" v={inr2(order.total)} />
        </div>
        {t && (
          <div className="rounded-2xl bg-[#eef4fc] px-6 py-6 text-center">
            <div className="flex items-center justify-center gap-4">
              {order.tickets.length > 1 && <button aria-label="Previous ticket" disabled={i === 0} onClick={() => setI(i - 1)} className="rounded-full p-2 disabled:opacity-30"><ChevronLeft /></button>}
              <div className="rounded-lg bg-white p-3"><QRCodeSVG value={t.code} size={168} /></div>
              {order.tickets.length > 1 && <button aria-label="Next ticket" disabled={i === order.tickets.length - 1} onClick={() => setI(i + 1)} className="rounded-full p-2 disabled:opacity-30"><ChevronRight /></button>}
            </div>
            <p className="mt-3 text-[16px] tracking-wide">{t.code}</p>
            <p className="text-xs text-muted">{t.attendee_name} · {t.ticket_type}{t.seat ? ` · Seat ${t.seat}` : ''}{order.tickets.length > 1 && ` · Ticket ${i + 1} of ${order.tickets.length}`}</p>
          </div>
        )}
        <div className="flex flex-col items-center gap-3 pt-6">
          <button onClick={dl} disabled={busy || order.status !== 'paid'} className="flex h-12 w-full max-w-[290px] items-center justify-center gap-2 rounded-lg bg-[#0d5be1] text-[16px] text-white hover:bg-[#0a4bbb] disabled:opacity-50">
            {busy ? <Spinner className="h-5 w-5" /> : <><Download /> Download Ticket</>}
          </button>
          <Link to="/account/orders" className="text-sm text-accent">View all my orders</Link>
        </div>
      </div>
    </div>
  )
}
