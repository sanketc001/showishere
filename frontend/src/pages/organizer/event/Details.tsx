import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { ClockHistory, PencilFill } from 'react-bootstrap-icons'
import { Link } from 'react-router-dom'
import { ErrorState, PageLoader, Spinner } from '../../../components/ui'
import { useToast } from '../../../lib/toast'
import { eventMode, FrozenNotice, orgKeys, Tabs, useEventId, useOrgEvent } from '../shared'
import type { OrgEvent } from '../types'
import { StepArtists, StepContact, StepDetails, StepFeatures, StepVenue, type FooterArgs, type StepProps } from '../wizard/steps'

type Tab = 'basics' | 'artists' | 'venue' | 'features' | 'contact'
const TABS: { value: Tab; label: string }[] = [
  { value: 'basics', label: 'Basics' }, { value: 'artists', label: 'Artists & Tags' }, { value: 'venue', label: 'Date & Location' },
  { value: 'features', label: 'Features' }, { value: 'contact', label: 'Contact' },
]
const STEP: Record<Tab, (p: StepProps) => React.ReactElement> = {
  basics: StepDetails, artists: StepArtists, venue: StepVenue, features: StepFeatures, contact: StepContact,
}
const FIELD_NAMES: Record<string, string> = {
  title: 'Title', description: 'Description', artists: 'Artists', banner: 'Banner', thumbnail: 'Thumbnail', min_age: 'Minimum age',
  guide_answers: 'Event guide', contact_name: 'Contact name', contact_email: 'Contact email', contact_phone: 'Contact mobile',
}

/** Live event with queued (not yet approved) edits shown in place of the published values. */
function withPending(ev: OrgEvent): OrgEvent {
  const p = ev.pending_preview || {}
  return {
    ...ev,
    ...(p.title !== undefined ? { title: p.title } : {}),
    ...(p.description !== undefined ? { description: p.description } : {}),
    ...(p.min_age !== undefined ? { min_age: p.min_age } : {}),
    ...(p.guide_answers !== undefined ? { guide_answers: p.guide_answers } : {}),
    ...(p.contact_name !== undefined ? { contact_name: p.contact_name } : {}),
    ...(p.contact_email !== undefined ? { contact_email: p.contact_email } : {}),
    ...(p.contact_phone !== undefined ? { contact_phone: p.contact_phone } : {}),
    ...(p.banner ? { banner: p.banner } : {}),
    ...(p.thumbnail ? { thumbnail_image: p.thumbnail } : {}),
    ...(p.artists ? { artists: p.artists } : {}),
  }
}

export default function EventDetails({ initialTab = 'basics' }: { initialTab?: Tab }) {
  const id = useEventId()
  const { data: ev, isLoading, error, refetch } = useOrgEvent(id)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const toast = useToast()
  const qc = useQueryClient()
  const mode = eventMode(ev)
  const shown = useMemo(() => (ev && mode === 'live' ? withPending(ev) : ev), [ev, mode])
  if (isLoading) return <PageLoader />
  if (error || !ev || !shown) return <ErrorState message={(error as Error)?.message || 'Event not found'} onRetry={refetch} />
  const live = mode === 'live'
  const canEdit = (mode === 'draft' || live) && !(live && tab === 'venue')
  const pendingKeys = Object.keys(ev.pending_changes || {})

  const onSaved = (e: OrgEvent) => {
    qc.setQueryData(orgKeys.event(e.id), e)
    qc.invalidateQueries({ queryKey: orgKeys.events })
  }
  const footer = ({ valid, save }: FooterArgs) => editing ? (
    <div className="mt-8 flex justify-end gap-3 border-t border-gray-100 pt-5">
      <button className="btn-ghost border border-gray-200" disabled={busy} onClick={() => { setEditing(false); setVersion((v) => v + 1) }}>Cancel</button>
      <button
        className="btn-accent min-w-32"
        disabled={!valid || busy}
        onClick={async () => {
          setBusy(true)
          try {
            await save()
            toast(live ? 'Changes sent for approval – they appear on the live event once approved.' : 'Changes saved')
            setEditing(false)
            setVersion((v) => v + 1)
          } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
        }}
      >{busy ? <Spinner className="h-4 w-4" /> : live ? 'Send for approval' : 'Save changes'}</button>
    </div>
  ) : null

  const C = STEP[tab]
  return (
    <div>
      <FrozenNotice mode={mode} />
      {live && pendingKeys.length > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          <ClockHistory className="mt-0.5 shrink-0" />
          <span>Changes awaiting admin approval: <b>{pendingKeys.map((k) => FIELD_NAMES[k] || k).join(', ')}</b>. They appear on your live event once approved.</span>
        </div>
      )}
      {mode === 'draft' && (
        <p className="mb-4 text-xs text-gray-500">This event is a draft. <Link to={`/organizer/events/${ev.id}/edit`} className="font-medium text-accent hover:underline">Continue in the event wizard →</Link></p>
      )}
      <Tabs value={tab} onChange={(v) => { setTab(v); setEditing(false) }} tabs={TABS} />
      <div className="mt-6">
        <div className="relative max-w-4xl rounded-xl border border-gray-200 bg-white p-5 md:p-8">
          {!editing && canEdit && (
            <button onClick={() => setEditing(true)} className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-tint" aria-label="Edit section">
              <PencilFill size={12} /> Edit
            </button>
          )}
          {live && tab === 'venue' && <p className="mb-4 rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">Date & location can't be changed once the event is live.</p>}
          {editing && live && (
            <p className="mb-4 rounded-md bg-tint px-3 py-2 text-xs text-accent">
              Live event: only the title, description, artists, banner, minimum age, event guide and contact details can be changed. Changes go live after admin approval.
            </p>
          )}
          <div className={clsx(!editing && '[&_input]:bg-gray-50 [&_select]:bg-gray-50 [&_textarea]:bg-gray-50')}>
            <C key={`${tab}-${version}-${ev.changes_submitted_at || ''}`} ev={shown} onSaved={onSaved} footer={footer} editing={editing} live={live} />
          </div>
        </div>
      </div>
    </div>
  )
}
