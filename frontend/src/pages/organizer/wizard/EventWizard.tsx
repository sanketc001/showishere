import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { CheckLg, ChevronLeft } from 'react-bootstrap-icons'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState, PageLoader, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useToast } from '../../../lib/toast'
import { KycNotice, orgKeys, useOrgEvent, useOrgProfile } from '../shared'
import type { OrgEvent } from '../types'
import { StepArtists, StepContact, StepDetails, StepFeatures, StepTickets, StepTitle, StepVenue, type FooterArgs, type StepProps } from './steps'

const STEPS: { key: string; label: string; title: string; sub: string; C: (p: StepProps) => React.ReactElement }[] = [
  { key: 'details', label: 'Event Details', title: 'Event Details', sub: 'Tell us what makes your event special.', C: StepDetails },
  { key: 'artists', label: 'Artist & Content', title: 'Artist & Content', sub: 'Who is performing and how should people find it?', C: StepArtists },
  { key: 'venue', label: 'Date & Venue', title: 'Date & Venue', sub: 'When and where is it happening?', C: StepVenue },
  { key: 'tickets', label: 'Seat Map & Ticket', title: 'Seat Map & Ticket', sub: 'Set up your seat map and ticket categories.', C: StepTickets },
  { key: 'features', label: 'Event Features', title: 'Event Features', sub: 'Help attendees plan their visit.', C: StepFeatures },
  { key: 'contact', label: 'Event Contact', title: 'Event Contact', sub: 'Who should attendees reach out to?', C: StepContact },
]

export default function EventWizard() {
  const { id } = useParams()
  const eventId = id ? Number(id) : undefined
  const { data: loaded, isLoading, error } = useOrgEvent(eventId)
  const { data: profile } = useOrgProfile()
  const [ev, setEv] = useState<OrgEvent | null>(null)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState<'' | 'draft' | 'next'>('')
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()

  useEffect(() => {
    if (loaded && !ev) {
      setEv(loaded)
      setStep(Math.min(5, Math.max(0, (loaded.wizard_step || 1) - 1)))
    }
  }, [loaded, ev])

  if (eventId && isLoading) return <PageLoader />
  if (eventId && error) return <ErrorState message={(error as Error).message} />
  if (ev && !['draft', 'rejected'].includes(ev.status)) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="font-medium">This event has already been submitted.</p>
        <p className="mt-1 text-sm text-muted">Use the event dashboard to edit details.</p>
        <Link to={`/organizer/events/${ev.id}/details`} className="btn-accent mt-4">Open event details</Link>
      </div>
    )
  }

  const onSaved = (e: OrgEvent) => {
    setEv(e)
    qc.setQueryData(orgKeys.event(e.id), e)
    qc.invalidateQueries({ queryKey: orgKeys.events })
    if (!eventId) window.history.replaceState(null, '', `${import.meta.env.BASE_URL}organizer/events/${e.id}/edit`)
  }

  const bumpStep = async (e: OrgEvent, s: number) => {
    if ((e.wizard_step || 1) < s) {
      try { onSaved(await api<OrgEvent>(`/org/events/${e.id}`, { method: 'PATCH', body: { wizard_step: s } })) } catch { /* non-blocking */ }
    }
  }

  const footer = ({ valid, save }: FooterArgs) => {
    const last = step === STEPS.length - 1
    const run = async (kind: 'draft' | 'next') => {
      setBusy(kind)
      try {
        const saved = await save()
        if (kind === 'draft') {
          await bumpStep(saved, step + 1)
          toast('Saved as draft')
          navigate('/organizer/events')
        } else if (last) {
          const sub = await api<OrgEvent>(`/org/events/${saved.id}/submit`, { method: 'POST' })
          qc.setQueryData(orgKeys.event(sub.id), sub)
          qc.invalidateQueries({ queryKey: orgKeys.events })
          toast('Event submitted for approval')
          navigate('/organizer/events')
        } else {
          await bumpStep(saved, step + 2)
          setStep(step + 1)
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
      } catch (e) {
        toast((e as Error).message, 'error')
      } finally { setBusy('') }
    }
    return (
      <div className="mt-10 flex flex-wrap items-center justify-center gap-3 border-t border-gray-100 pt-6">
        <button className="btn-ghost border border-gray-200" disabled={step === 0 || !!busy} onClick={() => setStep(step - 1)}>Back</button>
        <button className="btn-outline" disabled={!!busy || (!ev && !valid)} onClick={() => run('draft')}>{busy === 'draft' ? <Spinner className="h-4 w-4" /> : 'Save as Draft'}</button>
        <button className={clsx('btn min-w-36', valid ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-gray-300 text-white')} disabled={!valid || !!busy} onClick={() => run('next')}>
          {busy === 'next' ? <Spinner className="h-4 w-4" /> : last ? 'Submit' : STEPS[step + 1].label}
        </button>
      </div>
    )
  }

  const S = STEPS[step]
  const maxReach = ev ? Math.max(1, ev.wizard_step || 1) : 1
  return (
    <div>
      <Link to="/organizer/events" className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-ink"><ChevronLeft size={12} /> My events</Link>
      <div className="scrollbar-none mb-6 flex gap-2 overflow-x-auto border-b border-gray-200 pb-3">
        {STEPS.map((s, i) => {
          const reachable = !!ev && i < Math.max(maxReach, step + 1)
          const done = i < step
          return (
            <button
              key={s.key}
              disabled={!reachable || !!busy}
              onClick={() => setStep(i)}
              className={clsx('flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-xs transition', i === step ? 'border-l-4 border-accent bg-tint font-semibold text-accent' : done ? 'text-gray-600' : 'text-gray-400')}
            >
              <span className={clsx('grid h-5 w-5 place-items-center rounded-full text-[10px] font-semibold', i === step ? 'bg-accent text-white' : done ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400')}>
                {done ? <CheckLg size={10} /> : String(i + 1).padStart(2, '0')}
              </span>
              {s.label}
            </button>
          )
        })}
      </div>
      <div className="card mx-auto max-w-4xl p-5 md:p-10">
        <StepTitle title={S.title} sub={S.sub} />
        {step === STEPS.length - 1 && profile && profile.kyc_status !== 'approved' && <div className="mb-6"><KycNotice status={profile.kyc_status} /></div>}
        <S.C key={`${S.key}-${ev?.id ?? 'new'}`} ev={ev} onSaved={onSaved} footer={footer} />
      </div>
    </div>
  )
}
