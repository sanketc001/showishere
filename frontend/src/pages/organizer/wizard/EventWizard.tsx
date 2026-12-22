import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { CheckLg } from 'react-bootstrap-icons'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState, Modal, PageLoader, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useToast } from '../../../lib/toast'
import { PortalHeaderCenter } from '../layout'
import { KycNotice, orgKeys, useOrgEvent, useOrgProfile } from '../shared'
import type { OrgEvent } from '../types'
import { FeeBreakdown, PackagePayment } from './Packages'
import {
  EventPreview, StepArtists, StepContact, StepDetails, StepFeatures, StepTickets, StepTitle, StepVenue, type FooterArgs, type StepProps,
} from './steps'

const STEPS: { key: string; label: string; title: string; sub: string; C: (p: StepProps) => React.ReactElement }[] = [
  { key: 'details', label: 'Event Details', title: 'Event Details', sub: 'Tell us what makes your event special.', C: StepDetails },
  { key: 'artists', label: 'Artist & Content', title: 'Artist & Content', sub: 'Who is performing and how should people find it?', C: StepArtists },
  { key: 'venue', label: 'Date & Venue', title: 'Date & Venue', sub: 'When and where is it happening?', C: StepVenue },
  { key: 'tickets', label: 'Seat Map & Ticket', title: 'Seat Map & Ticket', sub: 'Set up your seat map and ticket categories.', C: StepTickets },
  { key: 'features', label: 'Event Features', title: 'Event Features', sub: 'Help attendees plan their visit.', C: StepFeatures },
  { key: 'contact', label: 'Event Contact', title: 'Event Contact', sub: 'Who should attendees reach out to?', C: StepContact },
]

const scrollTop = () => document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })

/** Progress only: the tabs are locked, the organizer moves with the Back / next-step buttons. */
function StepTabs({ step, className = '', activeOnly = false }: { step: number; className?: string; activeOnly?: boolean }) {
  return (
    <nav className={clsx('scrollbar-none flex items-center gap-1 overflow-x-auto', activeOnly && 'justify-center', className)} aria-label="Event steps">
      {STEPS.map((s, i) => {
        const done = i < step
        // On phones only the current step is shown, so the bar never overflows the screen.
        if (activeOnly && i !== step) return null
        return (
          <button
            key={s.key}
            type="button"
            disabled
            aria-current={i === step ? 'step' : undefined}
            title="Use the Back and next-step buttons to move between steps"
            className={clsx(
              'flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition disabled:cursor-default',
              i === step ? 'font-semibold text-accent' : done ? 'text-gray-600' : 'text-gray-400',
            )}
          >
            <span className={clsx('grid h-5 w-5 place-items-center rounded-full text-[10px] font-semibold', i === step ? 'bg-accent text-white' : 'bg-gray-100 text-gray-400')}>
              {done ? <CheckLg size={10} /> : String(i + 1).padStart(2, '0')}
            </span>
            {s.label}
          </button>
        )
      })}
    </nav>
  )
}

export default function EventWizard() {
  const { id } = useParams()
  const eventId = id ? Number(id) : undefined
  const { data: loaded, isLoading, error } = useOrgEvent(eventId)
  const { data: profile } = useOrgProfile()
  const [ev, setEv] = useState<OrgEvent | null>(null)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState<'' | 'draft' | 'next' | 'submit'>('')
  const [preview, setPreview] = useState(false)
  const [paying, setPaying] = useState(false)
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
        <p className="mt-1 text-sm text-muted">Use the event dashboard to view or edit details.</p>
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

  const goTo = (i: number) => { setStep(i); scrollTop() }
  const last = step === STEPS.length - 1

  // Premium free event: "Submit for approval" first opens the package payment (₹500 + 18% GST).
  const unpaid = (e: OrgEvent | null) => !!e && e.is_free && e.package === 'premium' && !e.package_payment?.paid_at
  const needsPayment = unpaid(ev)
  const submit = async (target: OrgEvent | null = ev) => {
    if (!target) return
    if (unpaid(target)) { setPaying(true); return }
    setBusy('submit')
    try {
      const sub = await api<OrgEvent>(`/org/events/${target.id}/submit`, { method: 'POST' })
      qc.setQueryData(orgKeys.event(sub.id), sub)
      qc.invalidateQueries({ queryKey: orgKeys.events })
      setPreview(false)
      toast('Event submitted for approval')
      navigate('/organizer/events')
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy('') }
  }

  const footer = ({ valid, save }: FooterArgs) => {
    const run = async (kind: 'draft' | 'next') => {
      setBusy(kind)
      try {
        const saved = await save()
        if (kind === 'draft') {
          // Save as Draft stays on this tab; only the next-step button moves on.
          await bumpStep(saved, step + 1)
          toast('Saved as draft')
        } else if (last) {
          setPreview(true)
        } else {
          await bumpStep(saved, step + 2)
          goTo(step + 1)
        }
      } catch (e) {
        toast((e as Error).message, 'error')
      } finally { setBusy('') }
    }
    return (
      <div className="sticky bottom-0 z-10 -mx-5 mt-10 flex flex-wrap items-center justify-center gap-3 border-t border-gray-100 bg-white/95 px-5 py-4 backdrop-blur md:-mx-10">
        <button className="btn-ghost border border-gray-200" disabled={step === 0 || !!busy} onClick={() => goTo(step - 1)}>Back</button>
        <button className="btn-outline" disabled={!!busy || (!ev && !valid)} onClick={() => run('draft')}>{busy === 'draft' ? <Spinner className="h-4 w-4" /> : 'Save as Draft'}</button>
        <button className={clsx('btn min-w-36', valid ? 'bg-accent text-white hover:bg-accent-dark' : 'bg-gray-300 text-white')} disabled={!valid || !!busy} onClick={() => run('next')}>
          {busy === 'next' ? <Spinner className="h-4 w-4" /> : last ? 'Submit' : STEPS[step + 1].label}
        </button>
      </div>
    )
  }

  const S = STEPS[step]
  return (
    <div>
      <PortalHeaderCenter><StepTabs step={step} /></PortalHeaderCenter>
      <StepTabs step={step} activeOnly className="mb-5 border-b border-gray-200 pb-3 lg:hidden" />
      <div className="card mx-auto max-w-4xl px-5 pt-5 md:px-10 md:pt-10">
        <StepTitle title={S.title} sub={S.sub} />
        {last && profile && profile.kyc_status !== 'approved' && <div className="mb-6"><KycNotice status={profile.kyc_status} /></div>}
        <S.C key={`${S.key}-${ev?.id ?? 'new'}`} ev={ev} onSaved={onSaved} footer={footer} />
      </div>
      <Modal open={preview} onClose={() => !busy && setPreview(false)} title="Preview your event" className="max-w-3xl">
        <div className="p-5 md:p-7">
          <p className="mb-5 rounded-md bg-tint px-3 py-2 text-xs text-accent">Check everything once more. After you submit, the event is locked until our team approves it.</p>
          {ev && <EventPreview ev={ev} />}
          {ev && needsPayment && <div className="mt-5"><FeeBreakdown fee={ev.package_fee} /><p className="mt-2 text-[11px] text-gray-500">Submitting opens the payment for the Premium package.</p></div>}
          <div className="sticky bottom-0 -mx-5 flex justify-end gap-3 border-t border-gray-100 bg-white px-5 py-4 md:-mx-7">
            <button className="btn-ghost border border-gray-200" disabled={!!busy} onClick={() => setPreview(false)}>Edit</button>
            <button className="btn-accent min-w-36" disabled={!!busy} onClick={() => submit()}>{busy === 'submit' ? <Spinner className="h-4 w-4" /> : 'Submit for approval'}</button>
          </div>
        </div>
      </Modal>
      {ev && (
        <PackagePayment open={paying} ev={ev} onClose={() => setPaying(false)}
          onPaid={(paid) => { onSaved(paid); setPaying(false); submit(paid) }} />
      )}
    </div>
  )
}
