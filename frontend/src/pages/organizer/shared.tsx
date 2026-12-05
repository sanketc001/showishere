import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ExclamationCircle, ThreeDotsVertical } from 'react-bootstrap-icons'
import { useParams } from 'react-router-dom'
import { api } from '../../lib/api'
import type { OrgEvent, OrgProfile } from './types'

export const orgKeys = {
  profile: ['org', 'profile'] as const,
  event: (id: number | string) => ['org', 'event', String(id)] as const,
  events: ['org', 'events'] as const,
}

export function useOrgProfile() {
  return useQuery({ queryKey: orgKeys.profile, queryFn: () => api<OrgProfile>('/org/profile') })
}

export function useEventId() {
  const { id } = useParams()
  return Number(id)
}

export function useOrgEvent(id?: number) {
  return useQuery({
    queryKey: orgKeys.event(id ?? 0),
    queryFn: () => api<OrgEvent>(`/org/events/${id}`),
    enabled: !!id,
  })
}

export function Panel({ children, className = '', title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={clsx('rounded-xl border border-gray-200 bg-white', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
          {title && <h3 className="text-[15px] font-semibold text-ink">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange, className = '' }: { tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={clsx('scrollbar-none flex gap-6 overflow-x-auto border-b border-gray-200', className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={clsx('-mb-px whitespace-nowrap border-b-2 px-1 pb-2.5 pt-1 text-sm transition', value === t.value ? 'border-accent font-semibold text-accent' : 'border-transparent text-gray-500 hover:text-ink')}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx('relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50', checked ? 'bg-accent' : 'bg-gray-300')}
    >
      <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
    </button>
  )
}

export function Menu({ items, className = '' }: { items: { label: ReactNode; icon?: ReactNode; onClick: () => void; danger?: boolean }[]; className?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])
  return (
    <div ref={ref} className={clsx('relative', className)} onClick={(e) => e.stopPropagation()}>
      <button aria-label="More actions" onClick={() => setOpen((o) => !o)} className="grid h-8 w-8 place-items-center rounded-full text-gray-500 hover:bg-gray-100">
        <ThreeDotsVertical />
      </button>
      {open && (
        <div className="animate-fade absolute right-0 z-30 mt-1 min-w-44 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lift">
          {items.map((it, i) => (
            <button
              key={i}
              onClick={() => { setOpen(false); it.onClick() }}
              className={clsx('flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm hover:bg-gray-50', it.danger ? 'text-red-600' : 'text-gray-700')}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function KycNotice({ status }: { status?: string }) {
  if (status !== 'pending' && status !== 'rejected' && status !== 'not_submitted') return null
  const text = status === 'pending'
    ? 'Your KYC verification is in progress. Events go live once KYC and the event are approved.'
    : status === 'rejected'
      ? 'Your KYC was rejected. Please review your details on the profile page and submit again.'
      : 'Complete your KYC to publish events and receive payouts.'
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
      <ExclamationCircle className="shrink-0" /> {text}
    </div>
  )
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold text-gray-800">{children}</h1>
      {action}
    </div>
  )
}

export function TicketPill({ name }: { name: string }) {
  const n = name.toLowerCase()
  const cls = n.includes('vip') || n.includes('royal') ? 'bg-purple-50 text-purple-600'
    : n.includes('gold') || n.includes('premium') ? 'bg-amber-50 text-amber-600'
      : n.includes('diamond') || n.includes('platinum') ? 'bg-indigo-50 text-indigo-600'
        : 'bg-blue-50 text-blue-600'
  return <span className={clsx('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', cls)}>{name}</span>
}

export function timeAgo(iso?: string | null) {
  if (!iso) return ''
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`
  const d = Math.round(h / 24)
  return `${d} day${d > 1 ? 's' : ''} ago`
}

export function fileToPreview(f: File | null | undefined) {
  return f ? URL.createObjectURL(f) : ''
}

export const CHART_COLORS = ['#1a5ee8', '#7cb342', '#a033c9', '#c7b52b', '#22b8a6', '#f59e0b', '#ef4444', '#94a3b8']
