import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash } from 'react-bootstrap-icons'
import { useNavigate } from 'react-router-dom'
import { ErrorState, PageLoader, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useToast } from '../../../lib/toast'
import { eventMode, FrozenNotice, orgKeys, PageTitle, useEventId, useOrgEvent } from '../shared'
import CancelEvent from './CancelEvent'

const STATUS_TEXT: Record<string, string> = {
  live: 'Your event is live and accepting bookings.',
  pending: 'Your event is awaiting admin approval.',
  completed: 'This event has ended.',
  cancelled: 'This event has been cancelled.',
  draft: 'This event is a draft and is not visible to buyers.',
  rejected: 'This event was not approved. Edit it and submit again.',
}

export default function EventSettings() {
  const id = useEventId()
  const { data: ev, isLoading, error, refetch } = useOrgEvent(id)
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const del = useMutation({
    mutationFn: () => api(`/org/events/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: orgKeys.events }); toast('Draft deleted'); navigate('/organizer/events') },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  if (isLoading) return <PageLoader />
  if (error || !ev) return <ErrorState message={(error as Error)?.message || 'Event not found'} onRetry={refetch} />
  const mode = eventMode(ev)
  const publicUrl = `${window.location.origin}${import.meta.env.BASE_URL}event/${ev.slug}`
  return (
    <div className="max-w-3xl space-y-6">
      <PageTitle>Settings</PageTitle>
      <FrozenNotice mode={mode} />
      <section className="rounded-lg border border-gray-200 bg-white p-5">
        <h3 className="font-semibold">Visibility</h3>
        <p className="mt-2 text-sm text-gray-600">
          {STATUS_TEXT[ev.display_status] || STATUS_TEXT.draft}
          {ev.status === 'rejected' && ev.rejection_reason ? ` Reason: ${ev.rejection_reason}` : ''}
        </p>
        {(ev.status === 'live' || ev.status === 'completed') && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-gray-50 p-3 text-xs">
            <span className="min-w-0 truncate text-gray-600">{publicUrl}</span>
            <button className="ml-auto font-medium text-accent hover:underline" onClick={() => navigator.clipboard.writeText(publicUrl).then(() => toast('Link copied'))}>Copy link</button>
          </div>
        )}
      </section>
      {ev.status === 'draft' && (
        <section className="rounded-lg border border-red-200 bg-red-50/60 p-5">
          <h3 className="font-semibold text-red-700">Delete draft</h3>
          <p className="mt-1 text-sm text-gray-600">This permanently removes the draft and its tickets.</p>
          <button className="btn mt-4 bg-red-600 text-white hover:bg-red-700" disabled={del.isPending} onClick={() => confirm('Delete this draft permanently?') && del.mutate()}>
            {del.isPending ? <Spinner className="h-4 w-4" /> : <><Trash /> Delete draft</>}
          </button>
        </section>
      )}
      {(mode === 'live' || ev.status === 'cancelled') && <CancelEvent ev={ev} />}
    </div>
  )
}
