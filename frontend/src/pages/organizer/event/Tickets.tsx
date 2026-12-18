import { useMutation, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import { ChevronDown, ChevronUp, PencilFill, PlusLg, Search, XLg } from 'react-bootstrap-icons'
import { ErrorState, PageLoader } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useToast } from '../../../lib/toast'
import { eventMode, FrozenNotice, orgKeys, useEventId, useOrgEvent } from '../shared'
import type { OrgSlot, OrgTicketType } from '../types'
import { fmtDT, groupTickets, slotLabel, TicketTypeModal } from '../wizard/steps'

export default function Tickets() {
  const id = useEventId()
  const { data: ev, isLoading, error, refetch } = useOrgEvent(id)
  const [q, setQ] = useState('')
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [modal, setModal] = useState<{ open: boolean; tt: OrgTicketType | null; slot: OrgSlot | null }>({ open: false, tt: null, slot: null })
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
  const mode = eventMode(ev)
  const editable = mode === 'draft' || mode === 'live'
  const live = mode === 'live'
  const match = (t: OrgTicketType) => t.name.toLowerCase().includes(q.toLowerCase())
  const groups = groupTickets(ev)
  return (
    <div>
      <FrozenNotice mode={mode} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-700">Tickets</h1>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2">
            <Search className="text-gray-500" size={13} />
            <input className="w-40 text-sm outline-none" placeholder="Search Tickets" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {editable && ev.slots.length > 0 && <button className="btn-accent" onClick={() => setModal({ open: true, tt: null, slot: ev.slots.length === 1 ? ev.slots[0] : null })}><PlusLg /> Add ticket</button>}
        </div>
      </div>
      <p className="mb-4 text-xs text-gray-500">
        Each table lists the tickets sold for that date & time. <b>Pause</b> hides a ticket from buyers without deleting it.
        {' '}While an early-bird offer runs, its quantity is taken out of the ticket's quantity; unsold early-bird tickets go back to it when the offer ends.
        {live && ' For a live event the ticket name and price are fixed; you can change the quantity or add an early-bird offer. Offline tickets have their own quantity.'}
      </p>
      <div className="space-y-4">
        {groups.map((g) => {
          const key = String(g.slot?.id ?? 'all')
          const open = !collapsed.includes(key)
          const types = g.types.filter(match)
          return (
            <section key={key} className="rounded-xl border border-gray-200 bg-white">
              <button className="flex w-full items-center justify-between rounded-t-xl bg-gray-50/70 px-5 py-3.5 text-left text-xs font-semibold text-gray-800" onClick={() => setCollapsed((c) => (open ? [...c, key] : c.filter((x) => x !== key)))}>
                {g.slot ? slotLabel(g.slot) : 'All dates'}
                {open ? <ChevronUp /> : <ChevronDown />}
              </button>
              {open && (
                <div className="overflow-x-auto px-3 pb-3">
                  <table className="w-full min-w-[1000px] text-left text-sm">
                    <thead className="text-xs text-gray-600">
                      <tr>{['Name', 'Price', 'Qty', 'Available', 'Start', 'End', 'EB Price', 'Qty', 'Start', 'End', ''].map((h, i) => <th key={i} className="px-3 py-3 font-medium">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {types.map((t) => (
                        <tr key={t.id} className={clsx('border-t border-gray-100', t.is_paused && 'text-gray-400')}>
                          <td className="px-3 py-4 font-medium">{t.name}</td>
                          <td className="px-3 py-4">{Number(t.price)}</td>
                          <td className="px-3 py-4" data-col="qty">
                            {t.inventory?.regular_quantity ?? t.quantity}
                            {!!t.inventory?.eb_returned && <span className="block text-[10px] text-green-700">incl. {t.inventory.eb_returned} unsold EB</span>}
                          </td>
                          <td className="px-3 py-4" data-col="available">{t.inventory?.regular_available ?? t.available}</td>
                          <td className="px-3 py-4 text-xs">{fmtDT(t.sale_start)}</td>
                          <td className="px-3 py-4 text-xs">{fmtDT(t.sale_end)}</td>
                          <td className="px-3 py-4">{t.eb_price ? Number(t.eb_price) : '—'}</td>
                          <td className="px-3 py-4" data-col="eb-qty">
                            {t.eb_price ? t.eb_quantity : '—'}
                            {t.eb_price && t.inventory && <span className="block text-[10px] text-gray-500">{t.inventory.eb_active ? `${t.inventory.eb_available} left` : 'ended'}</span>}
                          </td>
                          <td className="px-3 py-4 text-xs">{fmtDT(t.eb_start)}</td>
                          <td className="px-3 py-4 text-xs">{fmtDT(t.eb_end)}</td>
                          <td className="px-3 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                disabled={!editable || pause.isPending}
                                onClick={() => t.is_paused && pause.mutate({ tt: t, paused: false })}
                                className={clsx('rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-60', !t.is_paused ? 'bg-accent text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50')}
                              >Available</button>
                              <button
                                disabled={!editable || pause.isPending}
                                onClick={() => !t.is_paused && pause.mutate({ tt: t, paused: true })}
                                className={clsx('rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-60', t.is_paused ? 'bg-gray-700 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50')}
                              >Pause</button>
                              {editable && <button aria-label="Edit ticket" className="p-1.5 text-brand hover:text-accent" onClick={() => setModal({ open: true, tt: t, slot: g.slot })}><PencilFill size={13} /></button>}
                              {mode === 'draft' && <button aria-label="Delete ticket" className="p-1.5 text-gray-400 hover:text-red-500" onClick={() => remove(t)}><XLg size={12} /></button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!types.length && <tr><td colSpan={11} className="py-8 text-center text-xs text-gray-400">No tickets found.</td></tr>}
                    </tbody>
                  </table>
                  {editable && g.slot && (
                    <button className="mt-2 inline-flex items-center gap-1 px-3 text-xs font-medium text-accent" onClick={() => setModal({ open: true, tt: null, slot: g.slot })}><PlusLg size={10} /> Add ticket for this date</button>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>
      <TicketTypeModal open={modal.open} initial={modal.tt} slot={modal.slot} slots={ev.slots} eventId={id} isFree={ev.is_free} live={live}
        onClose={() => setModal({ open: false, tt: null, slot: null })} onSaved={reload} />
    </div>
  )
}
