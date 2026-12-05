import { useState } from 'react'
import { EnvelopeCheck } from 'react-bootstrap-icons'
import { Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useToast } from '../lib/toast'

export default function ResendTickets() {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const toast = useToast()
  return (
    <div className="bg-page px-4 py-12 md:py-20">
      <div className="mx-auto max-w-md rounded-2xl bg-white p-7 shadow-card">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-tint text-accent"><EnvelopeCheck size={22} /></span>
        <h1 className="mt-4 text-xl font-semibold">Resend Tickets</h1>
        <p className="mt-1 text-sm text-muted">Lost your M-Ticket? Enter the email you booked with, or your booking ID, and we&apos;ll send your tickets again.</p>
        {done ? (
          <p className="mt-6 rounded-lg bg-green-50 p-4 text-sm text-green-800">{done}</p>
        ) : (
          <form
            className="mt-6 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              try { setDone((await api<{ detail: string }>('/resend-tickets', { body: { value } })).detail) } catch (err) { toast((err as Error).message, 'error') } finally { setBusy(false) }
            }}
          >
            <input required className="input" placeholder="Email address or Booking ID" value={value} onChange={(e) => setValue(e.target.value)} />
            <button disabled={busy || !value.trim()} className="btn-accent w-full">{busy ? <Spinner className="h-4 w-4" /> : 'Resend my tickets'}</button>
          </form>
        )}
      </div>
    </div>
  )
}
