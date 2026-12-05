import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import { PencilFill } from 'react-bootstrap-icons'
import { ErrorState, PageLoader, Spinner } from '../../../components/ui'
import { useToast } from '../../../lib/toast'
import { orgKeys, Tabs, useEventId, useOrgEvent } from '../shared'
import type { OrgEvent } from '../types'
import { StepArtists, StepContact, StepDetails, StepFeatures, StepVenue, type FooterArgs, type StepProps } from '../wizard/steps'
import CancelEvent from './CancelEvent'

type Tab = 'basics' | 'artists' | 'venue' | 'features' | 'contact' | 'setting'
const TABS: { value: Tab; label: string }[] = [
  { value: 'basics', label: 'Basics' }, { value: 'artists', label: 'Artists & Tags' }, { value: 'venue', label: 'Date & Location' },
  { value: 'features', label: 'Features' }, { value: 'contact', label: 'Contact' }, { value: 'setting', label: 'Setting' },
]
const STEP: Record<Exclude<Tab, 'setting'>, (p: StepProps) => React.ReactElement> = {
  basics: StepDetails, artists: StepArtists, venue: StepVenue, features: StepFeatures, contact: StepContact,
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
  if (isLoading) return <PageLoader />
  if (error || !ev) return <ErrorState message={(error as Error)?.message || 'Event not found'} onRetry={refetch} />
  const locked = ev.status === 'cancelled' || ev.status === 'completed'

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
          try { await save(); toast('Changes saved'); setEditing(false) } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
        }}
      >{busy ? <Spinner className="h-4 w-4" /> : 'Save changes'}</button>
    </div>
  ) : null

  const C = tab !== 'setting' ? STEP[tab] : null
  return (
    <div>
      <Tabs value={tab} onChange={(v) => { setTab(v); setEditing(false) }} tabs={TABS} />
      <div className="mt-6">
        {C ? (
          <div className="relative max-w-4xl rounded-xl border border-gray-200 bg-white p-5 md:p-8">
            {!editing && !locked && (
              <button onClick={() => setEditing(true)} className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-tint" aria-label="Edit section">
                <PencilFill size={12} /> Edit
              </button>
            )}
            {editing && <p className="mb-4 rounded-md bg-tint px-3 py-2 text-xs text-accent">Editing – changes to a live event are visible immediately.</p>}
            <div className={clsx(!editing && '[&_input]:bg-gray-50 [&_select]:bg-gray-50 [&_textarea]:bg-gray-50')}>
              <C key={`${tab}-${version}`} ev={ev} onSaved={onSaved} footer={footer} editing={editing} />
            </div>
          </div>
        ) : (
          <CancelEvent ev={ev} />
        )}
      </div>
    </div>
  )
}
