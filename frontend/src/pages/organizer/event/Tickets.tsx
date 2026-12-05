import { useMutation, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import { ChevronDown, ChevronUp, PencilFill, PlusLg, Search, XLg } from 'react-bootstrap-icons'
import { ErrorState, PageLoader } from '../../../components/ui'
import { api } from '../../../lib/api'
import { dateShort, parseDate, time12 } from '../../../lib/format'
import { useToast } from '../../../lib/toast'
import { orgKeys, useEventId, useOrgEvent } from '../shared'
import type { OrgTicketType } from '../types'
import { TicketTypeModal } from '../wizard/steps'

const d = (s: string | null) => (s ? parseDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—')

export default function Tickets() {
  const id = useEventId()
  const { data: ev, isLoading, error, refetch } = useOrgEvent(id)
  const [q, setQ] = useState('')
  const [collapsed, setCollapsed] = useState<number[]>([])
  const [modal, setModal] = useState<{ open: boolean; tt: OrgTicketType | null }>({ open: false, tt: null })
  const qc = useQueryClient()
  const toast = useToast()
  const reload = () => qc.invalidateQueries({ queryKey: orgKeys.event(id) })
  const pause = useMutation({
    mutationFn: ({ tt, paused }: { tt: OrgTicketType; paused: boolean }) => api(`/org/ticket-types/${tt.id}`, { method: 'PATCH', body: { is_paused: paused } }),
    onSuccess: (_, v) => { toast(v.paused ? `${v.tt.name} paused – hidden from buyers` : `${v.tt.name} is available again`); reload() },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const remove = async (tt: OrgTicketType) => {
    if (!confirm(`Delete ticket “${tt.name}”?`)) return
    try { await api(`/org/ticket-types/${tt.id}`, { method: 'DELETE' }); toast('Ticket deleted'); reload() } catch (e) { toast((e as Error).message, 'error') }
  }
  if (isLoading) return <PageLoader />
  if (error || !ev) return <ErrorState message={(error as Error)?.message || 'Event not found'} onRetry={refetch} />
  const types = ev.ticket_types.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()))
  const groups = ev.slots.length ? ev.slots : [{ id: 0, date: '', start_time: '', end_time: null }]
  const locked = ev.status === 'cancelled' || ev.status === 'completed'
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-700">Tickets</h1>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2">
            <Search className="text-gray-500" size={13} />
            <input className="w-40 text-sm outline-none" placeholder="Search Tickets" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {!locked && <button className="btn-accent" onClick={() => setModal({ open: true, tt: null })}><PlusLg /> Add ticket</button>}
        </div>
      </div>
      <p className="mb-4 text-xs text-gray-500">Ticket inventory applies to every date of the event. <b>Pause</b> hides a ticket from buyers without deleting it.</p>
      <div className="space-y-4">
        {groups.map((g) => {
          const open = !collapsed.includes(g.id)
          return (
            <section key={g.id} className="rounded-xl border border-gray-200 bg-white">
              <button className="flex w-full items-center justify-between rounded-t-xl bg-gray-50/70 px-5 py-3.5 text-left text-xs font-semibold text-gray-800" onClick={() => setCollapsed((c) => (open ? [...c, g.id] : c.filter((x) => x !== g.id)))}>
                {g.date ? `${dateShort(g.date)} - ${time12(g.start_time)}${g.end_time ? ` to ${time12(g.end_time)}` : ''}` : 'All dates'}
                {open ? <ChevronUp /> : <ChevronDown />}
              </button>
              {open && (
                <div className="overflow-x-auto px-3 pb-3">
                  <table className="w-full min-w-[980px] text-left text-sm">
                    <thead className="text-xs text-gray-600">
                      <tr>{['Name', 'Price', 'Qty', 'Available', 'Start', 'End', 'EB Price', 'Qty', 'Start', 'End', ''].map((h, i) => <th key={i} className="px-3 py-3 font-medium">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {types.map((t) => (
                        <tr key={t.id} className={clsx('border-t border-gray-100', t.is_paused && 'text-gray-400')}>
                          <td className="px-3 py-4 font-medium">{t.name}{t.seats_label && <span className="block text-[10px] font-normal text-gray-400">{t.seats_label}</span>}</td>
                          <td className="px-3 py-4">{Number(t.price)}</td>
                          <td className="px-3 py-4">{t.quantity}</td>
                          <td className="px-3 py-4">{t.available}</td>
                          <td className="px-3 py-4">{d(t.sale_start)}</td>
                          <td className="px-3 py-4">{d(t.sale_end)}</td>
                          <td className="px-3 py-4">{t.eb_price ? Number(t.eb_price) : '—'}</td>
                          <td className="px-3 py-4">{t.eb_quantity || '—'}</td>
                          <td className="px-3 py-4">{d(t.eb_start)}</td>
                          <td className="px-3 py-4">{d(t.eb_end)}</td>
                          <td className="px-3 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                disabled={locked || pause.isPending}
                                onClick={() => t.is_paused && pause.mutate({ tt: t, paused: false })}
                                className={clsx('rounded-md px-3 py-1.5 text-xs font-medium', !t.is_paused ? 'bg-accent text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50')}
                              >Available</button>
                              <button
                                disabled={locked || pause.isPending}
                                onClick={() => !t.is_paused && pause.mutate({ tt: t, paused: true })}
                                className={clsx('rounded-md px-3 py-1.5 text-xs font-medium', t.is_paused ? 'bg-gray-700 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50')}
                              >Pause</button>
                              {!locked && <button aria-label="Edit ticket" className="p-1.5 text-brand hover:text-accent" onClick={() => setModal({ open: true, tt: t })}><PencilFill size={13} /></button>}
                              {!locked && <button aria-label="Delete ticket" className="p-1.5 text-gray-400 hover:text-red-500" onClick={() => remove(t)}><XLg size={12} /></button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!types.length && <tr><td colSpan={11} className="py-8 text-center text-xs text-gray-400">No tickets found.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )
        })}
      </div>
      <TicketTypeModal open={modal.open} initial={modal.tt} eventId={id} isFree={ev.is_free} onClose={() => setModal({ open: false, tt: null })} onSaved={reload} />
    </div>
  )
}
