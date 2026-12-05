import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { Bank, CreditCard2Front, Phone, ShieldLockFill, Wallet2 } from 'react-bootstrap-icons'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ErrorState, Logo, PageLoader, Spinner } from '../../components/ui'
import { api } from '../../lib/api'
import { dateLong, inr2, time12 } from '../../lib/format'
import { useToast } from '../../lib/toast'
import type { Order } from '../../lib/types'

const METHODS = [
  { key: 'UPI', label: 'UPI', icon: Phone },
  { key: 'CARD', label: 'Credit / Debit Card', icon: CreditCard2Front },
  { key: 'NETBANKING', label: 'Netbanking', icon: Bank },
  { key: 'WALLET', label: 'Wallets', icon: Wallet2 },
] as const
const BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'Punjab National Bank']
const WALLETS = ['Paytm', 'PhonePe', 'Amazon Pay', 'Mobikwik']

export default function Payment() {
  const { bookingId = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const { data: order, isLoading, error } = useQuery({ queryKey: ['order', bookingId], queryFn: () => api<Order>(`/orders/${bookingId}`) })
  const [method, setMethod] = useState<(typeof METHODS)[number]['key']>('UPI')
  const [upi, setUpi] = useState('')
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' })
  const [bank, setBank] = useState(BANKS[0])
  const [wallet, setWallet] = useState(WALLETS[0])
  const [left, setLeft] = useState(15 * 60)

  useEffect(() => {
    if (!order) return
    const deadline = new Date(order.created_at).getTime() + 15 * 60_000
    const tick = () => setLeft(Math.max(0, Math.floor((deadline - Date.now()) / 1000)))
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [order])

  const pay = useMutation({
    mutationFn: () => api<Order>(`/orders/${bookingId}/pay`, { body: { method, upi_id: upi, card_number: card.number } }),
    onSuccess: (o) => { qc.setQueryData(['order', o.booking_id], o); qc.invalidateQueries({ queryKey: ['orders'] }); nav(`/booking/${o.booking_id}`, { replace: true }) },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const cancel = useMutation({
    mutationFn: () => api<Order>(`/orders/${bookingId}/cancel`, { method: 'POST' }),
    onSuccess: (o) => { toast('Payment cancelled. Your seats have been released.', 'info'); nav(`/event/${o.event.slug}`, { replace: true }) },
  })

  if (isLoading) return <PageLoader label="Opening secure checkout…" />
  if (error || !order) return <ErrorState message={(error as Error)?.message || 'Order not found'} />
  if (order.status === 'paid') return <Navigate to={`/booking/${order.booking_id}`} replace />
  if (order.status !== 'pending' || left === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page px-6 text-center">
        <p className="text-lg font-medium">This payment session has expired.</p>
        <button onClick={() => nav(`/book/${order.event.slug}`)} className="btn-primary">Book again</button>
      </div>
    )
  }

  const canPay = method === 'UPI' ? /^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upi) : method === 'CARD' ? card.number.replace(/\D/g, '').length >= 12 && /^\d{2}\/\d{2}$/.test(card.expiry) && card.cvv.length >= 3 && card.name.trim().length > 1 : true
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')

  return (
    <div className="min-h-screen bg-[#eef2f8]">
      <header className="bg-brand text-white">
        <div className="mx-auto flex h-14 max-w-[960px] items-center justify-between px-4">
          <Logo invert size="sm" />
          <span className="flex items-center gap-2 text-xs"><ShieldLockFill /> Secure Checkout</span>
        </div>
      </header>
      <div className="mx-auto grid max-w-[960px] gap-5 px-4 py-6 md:grid-cols-[1fr_320px]">
        <div className="overflow-hidden rounded-xl bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h1 className="font-semibold">Choose a payment method</h1>
            <span className={clsx('rounded-full px-3 py-1 text-xs font-medium', left < 120 ? 'bg-red-50 text-red-600' : 'bg-orange-50 text-orange-600')}>Session ends in {mm}:{ss}</span>
          </div>
          <div className="md:flex">
            <nav className="flex overflow-x-auto border-b border-line md:w-52 md:flex-col md:border-b-0 md:border-r">
              {METHODS.map((m) => (
                <button key={m.key} onClick={() => setMethod(m.key)} className={clsx('flex shrink-0 items-center gap-3 px-5 py-4 text-left text-sm', method === m.key ? 'bg-tint font-medium text-accent md:border-l-4 md:border-accent' : 'text-gray-700 hover:bg-gray-50')}>
                  <m.icon /> {m.label}
                </button>
              ))}
            </nav>
            <form className="flex-1 space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); if (canPay) pay.mutate() }}>
              {method === 'UPI' && (
                <>
                  <label className="block"><span className="label">UPI ID</span><input autoFocus className="input" placeholder="yourname@bank" value={upi} onChange={(e) => setUpi(e.target.value.trim())} /></label>
                  <p className="text-xs text-muted">A collect request will be sent to your UPI app. Approve it to complete the booking.</p>
                </>
              )}
              {method === 'CARD' && (
                <>
                  <label className="block"><span className="label">Card number</span><input inputMode="numeric" className="input" placeholder="1234 5678 9012 3456" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value.replace(/[^\d]/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim() })} /></label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block"><span className="label">Expiry (MM/YY)</span><input className="input" placeholder="08/29" value={card.expiry} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setCard({ ...card, expiry: v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v }) }} /></label>
                    <label className="block"><span className="label">CVV</span><input type="password" inputMode="numeric" className="input" placeholder="•••" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></label>
                  </div>
                  <label className="block"><span className="label">Name on card</span><input className="input" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} /></label>
                </>
              )}
              {method === 'NETBANKING' && (
                <div className="grid grid-cols-2 gap-2">
                  {BANKS.map((b) => (
                    <button type="button" key={b} onClick={() => setBank(b)} className={clsx('rounded-md border px-3 py-3 text-left text-xs', bank === b ? 'border-accent bg-tint text-accent' : 'border-line')}>{b}</button>
                  ))}
                </div>
              )}
              {method === 'WALLET' && (
                <div className="grid grid-cols-2 gap-2">
                  {WALLETS.map((w) => (
                    <button type="button" key={w} onClick={() => setWallet(w)} className={clsx('rounded-md border px-3 py-3 text-left text-xs', wallet === w ? 'border-accent bg-tint text-accent' : 'border-line')}>{w}</button>
                  ))}
                </div>
              )}
              <button disabled={!canPay || pay.isPending} className="btn-accent h-11 w-full text-base">
                {pay.isPending ? <Spinner className="h-5 w-5" /> : `Pay ${inr2(order.total)}`}
              </button>
              <button type="button" onClick={() => cancel.mutate()} className="w-full text-center text-xs text-muted hover:text-red-600">Cancel payment</button>
            </form>
          </div>
        </div>
        <aside className="h-fit rounded-xl bg-white p-5 shadow-card">
          <p className="text-xs uppercase tracking-wide text-muted">Booking #{order.booking_id}</p>
          <h2 className="mt-1 font-semibold">{order.event.title}</h2>
          <p className="text-xs text-gray-600">{order.event.venue_name}{order.slot && ` | ${dateLong(order.slot.date)} | ${time12(order.slot.start_time)}`}</p>
          <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between"><span>{order.tickets.length} Ticket(s)</span><span>{inr2(order.subtotal)}</span></div>
            {Number(order.discount_amount) > 0 && <div className="flex justify-between text-green-700"><span>Discount</span><span>− {inr2(order.discount_amount)}</span></div>}
            <div className="flex justify-between"><span>Convenience fee + GST</span><span>{inr2(Number(order.convenience_fee) + Number(order.gst))}</span></div>
            <div className="flex justify-between border-t border-line pt-2 font-semibold"><span>Total</span><span>{inr2(order.total)}</span></div>
          </div>
        </aside>
      </div>
    </div>
  )
}
