import clsx from 'clsx'
import { useState } from 'react'
import { CheckLg, Dash } from 'react-bootstrap-icons'
import { Modal, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { inr, inr2 } from '../../../lib/format'
import { useToast } from '../../../lib/toast'
import { FREE_PACKAGE_LIMIT, type OrgEvent, type PackageFee } from '../types'

export type PackageKind = 'free' | 'premium'

const FREE_ITEMS = [
  `${FREE_PACKAGE_LIMIT} online registrations limit`, 'General Seating booking', 'Email registration confirmation',
  'Free email ticket delivery', 'Download attendee list', 'Basic check-in facility', '1 check-in staff account',
]
const PREMIUM_ITEMS = [
  'Unlimited Online Registrations', 'Email Registration Confirmation', 'Free Email Ticket Delivery',
  'Free Email Ticket Cancellation Alert', 'Resend Ticket Facility', 'Choose-Your-Seat Booking', 'Ticket Quantity Editor',
  'Complete Check-in Management', 'Unlimited Check-in Staff Accounts', 'Download Attendee List',
]
const COMPARE: [string, string | boolean, string | boolean][] = [
  ['Online registrations', String(FREE_PACKAGE_LIMIT), 'Unlimited'],
  ['Booking type', 'General seating', 'Choose your seat'],
  ['Registration confirmation email', true, true],
  ['Email ticket delivery', true, true],
  ['Email cancellation alert', false, true],
  ['Resend ticket', false, true],
  ['Attendee list download', true, true],
  ['Check-in management', 'Basic', 'Complete'],
  ['Check-in staff accounts', '1', 'Unlimited'],
  ['Ticket Quantity Editor', false, true],
]

function Cell({ v }: { v: string | boolean }) {
  if (v === true) return <CheckLg className="mx-auto text-green-600" aria-label="Included" />
  if (v === false) return <Dash className="mx-auto text-gray-400" aria-label="Not included" />
  return <>{v}</>
}

/**
 * A free event needs a package. The dialog can't be closed: the organizer picks one and proceeds
 * (unticking "free event" is the way back).
 */
export function PackageChooser({ open, initial, premiumFee, onProceed }: {
  open: boolean; initial: PackageKind | ''; premiumFee: string; onProceed: (p: PackageKind) => void
}) {
  const [pick, setPick] = useState<PackageKind | ''>(initial)
  const card = (kind: PackageKind, title: string, price: string, sub: string, items: string[]) => (
    <label data-testid={`package-${kind}`} className={clsx('relative flex cursor-pointer flex-col rounded-xl border p-4 transition',
      pick === kind ? 'border-accent ring-2 ring-accent/30' : kind === 'premium' ? 'border-amber-400' : 'border-gray-200')}>
      <span className="flex items-start justify-between gap-2">
        <span className="text-base font-semibold">{title}</span>
        {kind === 'premium' && <span className="ml-auto rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-700">Popular</span>}
        <input type="radio" name="package" className="mt-1" checked={pick === kind} onChange={() => setPick(kind)} aria-label={title} />
      </span>
      <span className={clsx('mt-1 text-xl font-bold', kind === 'free' ? 'text-green-700' : 'text-amber-600')}>{price}{kind === 'premium' && <span className="text-xs font-normal text-gray-500"> / event</span>}</span>
      <span className="text-[11px] text-gray-500">{sub}</span>
      <ul className="mt-3 list-disc space-y-1 border-t border-gray-100 pl-5 pt-3 text-xs text-gray-700">
        {items.map((i) => <li key={i}>{i}</li>)}
      </ul>
    </label>
  )
  return (
    <Modal open={open} onClose={() => {}} hideClose title="Choose a package for your free event" className="max-w-3xl">
      <div className="space-y-5 p-5" data-testid="package-chooser">
        <div className="grid gap-4 sm:grid-cols-2">
          {card('free', 'Free Package', '₹0', 'For organizers who want to create free events', FREE_ITEMS)}
          {card('premium', 'Premium Package', inr(premiumFee), 'For organizers who want more visibility and professional event management', PREMIUM_ITEMS)}
        </div>
        <PackageComparison premiumFee={premiumFee} />
        <p className="text-[11px] text-gray-500">The Premium package is paid ({inr(premiumFee)} + 18% GST) when you submit the event for approval.</p>
        <button className="btn-accent w-full" disabled={!pick} onClick={() => pick && onProceed(pick)}>Proceed</button>
      </div>
    </Modal>
  )
}

export function PackageComparison({ premiumFee }: { premiumFee: string }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-gray-50 p-3">
      <h4 className="mb-2 text-sm font-semibold">Package comparison</h4>
      <table className="w-full min-w-[420px] text-left text-xs" data-testid="package-comparison">
        <thead><tr className="border-b border-gray-200 text-gray-800"><th className="py-2 font-semibold">Facilities</th><th className="py-2 text-center font-semibold">Free ₹0</th><th className="py-2 text-center font-semibold">Premium {inr(premiumFee)}</th></tr></thead>
        <tbody>
          {COMPARE.map(([k, f, p]) => (
            <tr key={k} className="border-b border-gray-100 last:border-0"><td className="py-1.5">{k}</td><td className="py-1.5 text-center"><Cell v={f} /></td><td className="py-1.5 text-center"><Cell v={p} /></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** ₹500 + 18% GST: CGST 9% + SGST 9% for a West Bengal billing state, IGST 18% for any other. */
export function FeeBreakdown({ fee }: { fee: PackageFee }) {
  const intra = fee.gst_type === 'CGST + SGST'
  const rows: [string, string][] = [['Taxable Amount', fee.taxable], ...(intra
    ? [['CGST (9%)', fee.cgst], ['SGST (9%)', fee.sgst]] as [string, string][]
    : [['IGST (18%)', fee.igst]] as [string, string][])]
  return (
    <div className="rounded-lg border border-gray-200 p-4 text-sm" data-testid="package-fee">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold">Premium package</span>
        <span className="rounded bg-tint px-2 py-0.5 text-[11px] font-semibold text-accent">{fee.gst_type}</span>
      </div>
      <p className="mb-2 text-[11px] text-gray-500">Billing state: {fee.state || 'not set'}{intra ? ' – GST as CGST + SGST' : ' – GST as IGST'}</p>
      <table className="w-full">
        <tbody>
          {rows.map(([k, v]) => <tr key={k}><td className="py-1 text-gray-600">{k}</td><td className="py-1 text-right">{inr2(v)}</td></tr>)}
          <tr className="border-t border-gray-200 font-semibold"><td className="pt-2">Total Payable</td><td className="pt-2 text-right" data-testid="package-total">{inr2(fee.total)}</td></tr>
        </tbody>
      </table>
    </div>
  )
}

const METHODS = [['UPI', 'UPI'], ['CARD', 'Credit / Debit Card'], ['NETBANKING', 'Netbanking'], ['WALLET', 'Wallet']] as const

/** "Submit for approval" on a Premium free event: pay the package fee first, then the event is submitted. */
export function PackagePayment({ open, ev, onClose, onPaid }: {
  open: boolean; ev: OrgEvent; onClose: () => void; onPaid: (ev: OrgEvent) => void
}) {
  const [method, setMethod] = useState<(typeof METHODS)[number][0]>('UPI')
  const [upi, setUpi] = useState('')
  const [card, setCard] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const ok = method === 'UPI' ? /^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upi) : method === 'CARD' ? card.replace(/\D/g, '').length >= 12 : true
  const pay = async () => {
    setBusy(true)
    try {
      const r = await api<OrgEvent>(`/org/events/${ev.id}/package-payment`, { body: { method, upi_id: upi, card_number: card } })
      toast('Premium package paid')
      onPaid(r)
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="Pay for the Premium package" className="max-w-md">
      <div className="space-y-4 p-5">
        <FeeBreakdown fee={ev.package_fee} />
        <div>
          <span className="label">Payment method</span>
          <div className="grid grid-cols-2 gap-2">
            {METHODS.map(([v, l]) => (
              <button key={v} type="button" onClick={() => setMethod(v)} className={clsx('rounded-md border px-3 py-2 text-xs', method === v ? 'border-accent bg-tint font-medium text-accent' : 'border-gray-200')}>{l}</button>
            ))}
          </div>
        </div>
        {method === 'UPI' && <label className="block"><span className="label">UPI ID</span><input className="input" placeholder="name@bank" value={upi} onChange={(e) => setUpi(e.target.value.trim())} /></label>}
        {method === 'CARD' && <label className="block"><span className="label">Card number</span><input className="input" inputMode="numeric" value={card} onChange={(e) => setCard(e.target.value.replace(/[^\d ]/g, ''))} /></label>}
        <button className="btn-accent w-full" disabled={!ok || busy} onClick={pay}>{busy ? <Spinner className="h-4 w-4" /> : `Pay ${inr(ev.package_fee.total)} & submit`}</button>
      </div>
    </Modal>
  )
}
