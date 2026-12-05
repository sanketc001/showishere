import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash } from 'react-bootstrap-icons'
import { useNavigate } from 'react-router-dom'
import { ErrorState, PageLoader, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useToast } from '../../../lib/toast'
import { orgKeys, PageTitle, Toggle, useEventId, useOrgEvent } from '../shared'
import CancelEvent from './CancelEvent'

export default function EventSettings() {
  const id = useEventId()
  const { data: ev, isLoading, error, refetch } = useOrgEvent(id)
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const toggle = useMutation({
    mutationFn: () => api<{ is_paused: boolean }>(`/org/events/${id}/toggle-live`, { method: 'POST' }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: orgKeys.event(id) }); toast(r.is_paused ? 'Event paused – hidden from listings.' : 'Event is live again.') },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const del = useMutation({
    mutationFn: () => api(`/org/events/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: orgKeys.events }); toast('Draft deleted'); navigate('/organizer/events') },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  if (isLoading) return <PageLoader />
  if (error || !ev) return <ErrorState message={(error as Error)?.message || 'Event not found'} onRetry={refetch} />
  const publicUrl = `${window.location.origin}${import.meta.env.BASE_URL}event/${ev.slug}`
  return (
    <div className="max-w-3xl space-y-6">
      <PageTitle>Settings</PageTitle>
      <section className="rounded-lg border border-gray-200 bg-white p-5">
        <h3 className="font-semibold">Visibility</h3>
        {ev.status === 'live' ? (
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-sm text-gray-600">{ev.is_paused ? 'Your event is paused and hidden from listings and bookings.' : 'Your event is live and accepting bookings.'}</p>
            <Toggle checked={!ev.is_paused} onChange={() => toggle.mutate()} disabled={toggle.isPending} label="Event is live" />
          </div>
        ) : (
          <p className="mt-2 text-sm capitalize text-gray-600">Status: {ev.display_status.replace('_', ' ')}{ev.rejection_reason ? ` – ${ev.rejection_reason}` : ''}</p>
        )}
        {(ev.status === 'live' || ev.status === 'completed') && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-gray-50 p-3 text-xs">
            <span className="truncate text-gray-600">{publicUrl}</span>
            <button className="ml-auto font-medium text-accent hover:underline" onClick={() => navigator.clipboard.writeText(publicUrl).then(() => toast('Link copied'))}>Copy link</button>
          </div>
        )}
      </section>
      {ev.status === 'draft' ? (
        <section className="rounded-lg border border-red-200 bg-red-50/60 p-5">
          <h3 className="font-semibold text-red-700">Delete draft</h3>
          <p className="mt-1 text-sm text-gray-600">This permanently removes the draft and its tickets.</p>
          <button className="btn mt-4 bg-red-600 text-white hover:bg-red-700" disabled={del.isPending} onClick={() => confirm('Delete this draft permanently?') && del.mutate()}>
            {del.isPending ? <Spinner className="h-4 w-4" /> : <><Trash /> Delete draft</>}
          </button>
        </section>
      ) : (
        <CancelEvent ev={ev} />
      )}
    </div>
  )
}
