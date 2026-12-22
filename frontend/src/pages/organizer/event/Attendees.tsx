import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import { ArrowLeftRight, Download, Envelope, Funnel, Plus, PlusLg, Search, Trash, XLg } from 'react-bootstrap-icons'
import { ErrorState, Modal, PageLoader, Pagination, Spinner } from '../../../components/ui'
import { api, download, qs } from '../../../lib/api'
import { dateLong, inr, time12 } from '../../../lib/format'
import { useToast } from '../../../lib/toast'
import { FrozenNotice, Menu, TicketPill, useEventId, useOrgEvent, type EventMode } from '../shared'
import { isFreePackage, type AttendeeRow, type PageMeta } from '../types'

type Resp = {
  mode: EventMode; total: number; online: AttendeeRow[]; online_meta: PageMeta; form_labels: string[]
  offline: AttendeeRow[]; offline_count: number
  slots: { id: number; label: string }[]
  ticket_types: { id: number; name: string; price: string; available: number; slot: number | null }[]
}

const answerText = (r: AttendeeRow, label: string) => {
  const a = r.form_answers?.find((x) => x.label === label)?.answer
  return Array.isArray(a) ? a.join(', ') : a || '—'
}

const fmtDT = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

function OfflinePanel({ open, onClose, types, slots, eventId }: { open: boolean; onClose: () => void; types: Resp['ticket_types']; slots: Resp['slots']; eventId: number }) {
  const single = slots.length === 1
  const [slot, setSlot] = useState<number | ''>(single ? slots[0].id : '')
  const [tt, setTt] = useState<number | ''>('')
  const [qty, setQty] = useState(1)
  const slotTypes = types.filter((t) => t.slot === null || t.slot === slot)
  const qc = useQueryClient()
  const toast = useToast()
  const add = useMutation({
    mutationFn: () => api<{ detail: string }>(`/org/events/${eventId}/attendees/offline`, { body: { ticket_type: tt, qty, slot: slot || null } }),
    onSuccess: (r) => { toast(r.detail); qc.invalidateQueries({ queryKey: ['org', 'attendees', eventId] }); onClose(); setQty(1) },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  if (!open) return null
  return (
    <div className="animate-fade fixed inset-0 z-50 flex justify-end bg-black/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="animate-slide-up h-full w-full max-w-sm overflow-y-auto bg-white p-6 shadow-lift">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-semibold text-accent"><PlusLg /> Add Offline Ticket</h3>
          <button aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100"><XLg /></button>
        </div>
        <p className="mt-2 text-xs text-gray-500">Offline tickets (sold at the box office) carry the ticket category's regular price – never the early-bird price.</p>
        <label className="mt-6 block"><span className="label">Select Event Date</span>
          <select className="input disabled:bg-gray-50 disabled:text-gray-500" value={slot} disabled={single} onChange={(e) => { setSlot(e.target.value ? Number(e.target.value) : ''); setTt('') }}>
            {!single && <option value="">Choose Event Date</option>}
            {slots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="mt-4 block"><span className="label">Select Ticket Type</span>
          <select className="input" value={tt} disabled={!slot} onChange={(e) => { setTt(e.target.value ? Number(e.target.value) : ''); setQty(1) }}>
            <option value="">Choose ticket type</option>
            {slotTypes.map((t) => <option key={t.id} value={t.id}>{t.name} · {Number(t.price) ? inr(t.price) : 'Free'}</option>)}
          </select>
        </label>
        <div className="mt-4">
          <span className="label">Quantity</span>
          <div className="flex items-center justify-between rounded-md border border-line px-3 py-1.5">
            <span className="text-sm">{qty}</span>
            <span className="flex gap-3">
              <button className="px-2 text-lg text-gray-600" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Decrease">−</button>
              <button className="px-2 text-gray-600" onClick={() => setQty(Math.min(500, qty + 1))} aria-label="Increase"><Plus size={18} /></button>
            </span>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-gray-400">Offline tickets have their own quantity – they are not taken from the online tickets.</p>
        <button className="btn-accent mt-6 w-full" disabled={!tt || !slot || qty < 1 || qty > 500 || add.isPending} onClick={() => add.mutate()}>{add.isPending ? <Spinner className="h-4 w-4" /> : 'Add Ticket'}</button>
      </div>
    </div>
  )
}

export default function Attendees() {
  const id = useEventId()
  const { data: ev } = useOrgEvent(id)
  const toast = useToast()
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const [offline, setOffline] = useState(false)
  const [msg, setMsg] = useState<{ row: AttendeeRow; text: string } | null>(null)
  const [transfer, setTransfer] = useState<{ row: AttendeeRow; name: string; email: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const key = ['org', 'attendees', id]
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: [...key, q, type, sort, page],
    queryFn: () => api<Resp>(`/org/events/${id}/attendees${qs({ q, ticket_type: type, sort, page })}`),
    placeholderData: keepPreviousData,
  })
  const refresh = () => qc.invalidateQueries({ queryKey: key })

  const del = async (r: AttendeeRow) => {
    if (!confirm(`Delete offline ticket ${r.code}? It can no longer be used for check-in.`)) return
    try { await api(`/org/tickets/${r.code}`, { method: 'DELETE' }); toast('Offline ticket deleted'); refresh() } catch (e) { toast((e as Error).message, 'error') }
  }
  const dl = (r: AttendeeRow) => download(`/org/tickets/${r.code}/pdf`, `e-ticket-${r.code}.pdf`).catch((e) => toast(e.message, 'error'))
  const dlAll = () => download(`/org/events/${id}/offline-tickets.pdf`, `offline-e-tickets-${ev?.slug || id}.pdf`).catch((e) => toast(e.message, 'error'))
  const resendSelected = async () => {
    const codes = selected.length ? selected : []
    if (!codes.length) return toast('Select attendees to resend tickets to.', 'info')
    setBusy(true)
    try {
      await Promise.all(codes.map((c) => api(`/org/tickets/${c}/resend`, { method: 'POST' })))
      toast(`Tickets resent to ${codes.length} attendee${codes.length > 1 ? 's' : ''}`)
      setSelected([])
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  const sendMessage = async () => {
    if (!msg) return
    setBusy(true)
    try { await api(`/org/tickets/${msg.row.code}/message`, { body: { message: msg.text } }); toast('Message sent'); setMsg(null) } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  const doTransfer = async () => {
    if (!transfer) return
    setBusy(true)
    try {
      await api(`/org/tickets/${transfer.row.code}/transfer`, { body: { name: transfer.name, email: transfer.email } })
      toast('Ticket transferred and sent to the new attendee')
      setTransfer(null); refresh()
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState message={(error as Error)?.message || 'Could not load attendees'} onRetry={refetch} />
  const rows = data.online
  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.code))
  const slot = ev?.slots[0]
  const mode = data.mode
  const live = mode === 'live'
  const labels = data.form_labels || []
  // Free package: no resending tickets, no offline tickets.
  const freePkg = isFreePackage(ev)

  return (
    <div>
      <FrozenNotice mode={mode} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-2xl font-semibold text-gray-800">Attendees <span className="rounded-full bg-tint px-3 py-0.5 text-sm font-medium text-accent">{data.total}</span></h1>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2">
            <input className="w-52 text-xs outline-none" placeholder="Search by name, email or ticket ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
            <Search size={12} className="text-gray-400" />
          </label>
          <button className="btn-outline py-2 text-xs" disabled={mode === 'pending'} onClick={() => download(`/org/events/${id}/attendees/export`, `attendees-${ev?.slug || id}.xlsx`).catch((e) => toast(e.message, 'error'))}><Download /> Download List</button>
          <button className="btn-accent py-2 text-xs disabled:bg-gray-300" disabled={!live || freePkg} title={freePkg ? 'Not available on the Free package' : undefined} onClick={() => setOffline(true)}><PlusLg /> Add offline ticket</button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {freePkg ? (
          <p className="text-xs text-gray-500" data-testid="free-package-note">Free package: resending tickets and offline tickets are not included.</p>
        ) : (
          <button className="btn-accent py-2 text-sm disabled:bg-gray-300" disabled={busy || !live} onClick={resendSelected}>{busy ? <Spinner className="h-4 w-4" /> : <><Envelope /> Resend Ticket{selected.length ? ` (${selected.length})` : ''}</>}</button>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select className="rounded-md border border-gray-200 bg-white px-3 py-1.5" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }} aria-label="Ticket type filter">
            <option value="">Ticket Type</option>
            {data.ticket_types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select className="rounded-md border border-gray-200 bg-white px-3 py-1.5" value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')} aria-label="Sort">
            <option value="newest">Registration Time: newest</option><option value="oldest">Registration Time: oldest</option>
          </select>
          <Funnel className="text-accent" />
        </div>
      </div>
      <p className="mt-4 text-sm font-medium text-gray-700">Online Tickets <span className="ml-1 rounded-full bg-tint px-2 py-0.5 text-xs text-accent">{data.online_meta.total}</span></p>

      <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className={clsx('w-full min-w-[860px] text-left text-xs', isFetching && 'opacity-60')} style={{ minWidth: 860 + labels.length * 140 }}>
          <thead className="border-b border-gray-200 text-[11px] text-gray-600">
            <tr>
              <th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all" checked={allChecked} onChange={() => setSelected(allChecked ? [] : rows.map((r) => r.code))} /></th>
              {['Ticket ID', 'Name', 'Email', 'Ticket Name', 'Registration Time', ...labels, 'Actions'].map((h) => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className={clsx('border-b border-gray-100', r.status === 'cancelled' && 'text-gray-400 line-through')}>
                <td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${r.code}`} checked={selected.includes(r.code)} onChange={() => setSelected((s) => (s.includes(r.code) ? s.filter((x) => x !== r.code) : [...s, r.code]))} /></td>
                <td className="px-3 py-3 font-medium text-gray-700">{r.code}</td>
                <td className="px-3 py-3">{r.attendee_name || '—'}{r.status === 'used' && <span className="ml-2 rounded bg-green-50 px-1.5 py-0.5 text-[10px] text-green-600 no-underline">Checked in</span>}</td>
                <td className="px-3 py-3 text-gray-600">{r.attendee_email || '—'}</td>
                <td className="px-3 py-3"><TicketPill name={r.ticket_type} /></td>
                <td className="px-3 py-3 text-gray-500">{fmtDT(r.registered_at)}</td>
                {labels.map((l) => <td key={l} className="max-w-48 truncate px-3 py-3 text-gray-600" title={answerText(r, l)}>{answerText(r, l)}</td>)}
                <td className="px-3 py-3">
                  <div className="flex items-center gap-1">
                    <button aria-label="Download ticket" title="Download ticket" disabled={!live} className="rounded p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-40" onClick={() => dl(r)}><Download /></button>
                    {live && r.status !== 'cancelled' && (
                      <Menu items={[
                        { label: 'Send Message', icon: <Envelope />, onClick: () => setMsg({ row: r, text: '' }) },
                        { label: 'Transfer Ticket', icon: <ArrowLeftRight />, onClick: () => setTransfer({ row: r, name: '', email: '' }) },
                      ]} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7 + labels.length} className="py-12 text-center text-sm text-muted">No online attendees{q ? ' match your search' : ' yet'}.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
        <span>{rows.length ? `${(page - 1) * data.online_meta.size + 1}-${(page - 1) * data.online_meta.size + rows.length}` : 0} of {data.online_meta.total} Attendees</span>
        <Pagination page={data.online_meta.page} pages={data.online_meta.pages} onChange={setPage} />
      </div>

      {(data.offline_count > 0 || (live && !freePkg)) && (
        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-gray-700">Offline Tickets <span className="ml-1 rounded-full bg-tint px-2 py-0.5 text-xs text-accent">{data.offline_count}</span></p>
            <button className="btn-outline py-1.5 text-xs" disabled={!live || !data.offline_count} onClick={dlAll}><Download /> Download All E-Tickets</button>
          </div>
          <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-gray-200 text-[11px] text-gray-600"><tr>{['Ticket ID', 'Ticket Type', 'Price', 'Added On', 'Actions'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {data.offline.map((r) => (
                  <tr key={r.code} className="border-b border-gray-100">
                    <td className="px-4 py-3 font-medium">{r.code}</td>
                    <td className="px-4 py-3"><TicketPill name={r.ticket_type} /></td>
                    <td className="px-4 py-3" data-col="price">{Number(r.price) ? inr(r.price) : 'Free'}</td>
                    <td className="px-4 py-3 text-gray-500">{fmtDT(r.registered_at)}</td>
                    <td className="px-4 py-3">
                      <button aria-label="Download e-ticket" title="Download e-ticket" disabled={!live} className="rounded p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-40" onClick={() => dl(r)}><Download /></button>
                      {live && <button aria-label="Delete offline ticket" title="Delete offline ticket" className="rounded p-1.5 text-gray-600 hover:bg-red-50 hover:text-red-500" onClick={() => del(r)}><Trash /></button>}
                    </td>
                  </tr>
                ))}
                {!data.offline.length && <tr><td colSpan={5} className="py-8 text-center text-sm text-muted">No offline tickets yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {offline && <OfflinePanel open={offline} onClose={() => setOffline(false)} types={data.ticket_types} slots={data.slots} eventId={id} />}

      <Modal open={!!msg} onClose={() => setMsg(null)} title="Send Message" className="max-w-md">
        {msg && (
          <div className="space-y-4 p-5">
            <p className="text-xs text-gray-500">To: <b className="text-gray-700">{msg.row.attendee_name}</b> &lt;{msg.row.attendee_email || msg.row.buyer_email}&gt;</p>
            <textarea className="input min-h-32" maxLength={1000} placeholder="Write your message…" value={msg.text} onChange={(e) => setMsg({ ...msg, text: e.target.value })} />
            <button className="btn-accent w-full" disabled={!msg.text.trim() || busy} onClick={sendMessage}>{busy ? <Spinner className="h-4 w-4" /> : 'Send'}</button>
          </div>
        )}
      </Modal>

      <Modal open={!!transfer} onClose={() => setTransfer(null)} className="max-w-xl overflow-hidden" hideClose>
        {transfer && (
          <div>
            <div className="flex items-center justify-between bg-brand px-5 py-3 text-white">
              <span className="flex items-center gap-2 text-sm font-semibold"><ArrowLeftRight /> TRANSFER TICKET</span>
              <button aria-label="Close" onClick={() => setTransfer(null)}><XLg /></button>
            </div>
            <div className="p-6">
              <div className="relative rounded-md border-2 border-dashed border-brand/40 px-8 py-5">
                <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border-2 border-dashed border-brand/40 bg-white" />
                <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border-2 border-dashed border-brand/40 bg-white" />
                <p className="text-sm font-medium uppercase text-brand">{ev?.title}</p>
                <p className="mt-1 text-[11px] text-gray-500">{slot ? `${dateLong(slot.date)} @${time12(slot.start_time)}` : ''} | {ev?.city}, India</p>
                <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                  <div><p className="text-gray-500">Purchased by</p><p className="text-accent">{transfer.row.attendee_name}</p></div>
                  <div><p className="text-gray-500">Booking ID</p><p className="text-accent">{transfer.row.booking_id}</p></div>
                </div>
              </div>
              <p className="mt-5 text-xs font-medium text-gray-700">Transfer this ticket</p>
              <div className="mt-4 space-y-4 text-xs">
                <div className="flex gap-6"><span className="w-12 text-gray-500">From:</span><span>{transfer.row.attendee_name} @{transfer.row.attendee_email}</span></div>
                <div className="flex items-center gap-6"><span className="w-12 text-gray-500">To:</span><input className="input max-w-xs" placeholder="Name" value={transfer.name} onChange={(e) => setTransfer({ ...transfer, name: e.target.value })} /></div>
                <div className="flex flex-wrap items-center gap-6">
                  <span className="w-12 text-gray-500">Email:</span>
                  <input className="input max-w-xs" type="email" placeholder="Email" value={transfer.email} onChange={(e) => setTransfer({ ...transfer, email: e.target.value })} />
                  <button className="btn-brand ml-auto px-6" disabled={!transfer.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(transfer.email) || busy} onClick={doTransfer}>{busy ? <Spinner className="h-4 w-4" /> : 'TRANSFER'}</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
