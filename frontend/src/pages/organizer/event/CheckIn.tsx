import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import {
  ArrowUpRight, Calendar3, CheckLg, ChevronRight, Clock, Download, Files, GeoAlt, InfoCircleFill, LockFill, PencilSquare,
  People, Person, PlusLg, Trash,
} from 'react-bootstrap-icons'
import { Link } from 'react-router-dom'
import { ErrorState, Modal, PageLoader, Spinner, IndiaFlag } from '../../../components/ui'
import { api } from '../../../lib/api'
import { asset, clockTime, dateLong, time12 } from '../../../lib/format'
import { useToast } from '../../../lib/toast'
import { eventMode, FrozenNotice, Tabs, TicketPill, useEventId, useOrgEvent } from '../shared'
import { isFreePackage, type Gate, type OrgEvent, type Staff } from '../types'

type Tab = 'gates' | 'staff' | 'overview'
type Overview = {
  stats: {
    total: number; checked_in: number; percent: number; last_hour: number; remaining: number; online: number; offline: number
    gates: { id: number; name: string; assigned: number; checked_in: number; percent: number; staff: number; active: number; online?: boolean }[]
  }
  live: { time: string; name: string; phone: string; gate: string; staff: string; ticket_type: string; mode: string }[]
  staff: Staff[]
  synced_at: string
}

function TypeChecks({ ev, value, onChange }: { ev: OrgEvent; value: number[]; onChange: (v: number[]) => void }) {
  if (!ev.ticket_types.length) return <p className="text-xs text-red-500">Create ticket types first.</p>
  return (
    <div className="space-y-2">
      {ev.ticket_types.map((t) => (
        <label key={t.id} className="flex items-center gap-3 text-sm text-gray-700">
          <input type="checkbox" className="h-4 w-4 accent-accent" checked={value.includes(t.id)} onChange={() => onChange(value.includes(t.id) ? value.filter((x) => x !== t.id) : [...value, t.id])} />
          {t.name}
        </label>
      ))}
    </div>
  )
}

function GatesTab({ ev, onNext }: { ev: OrgEvent; onNext: () => void }) {
  const key = ['org', 'gates', ev.id]
  const { data: gates = [], isLoading } = useQuery({ queryKey: key, queryFn: () => api<Gate[]>(`/org/events/${ev.id}/gates`) })
  const [name, setName] = useState(`Gate ${1}`)
  const [types, setTypes] = useState<number[]>([])
  const [editing, setEditing] = useState<Gate | null>(null)
  const qc = useQueryClient()
  const toast = useToast()
  const save = useMutation({
    mutationFn: () => editing
      ? api(`/org/gates/${editing.id}`, { method: 'PATCH', body: { name, ticket_types: types } })
      : api(`/org/events/${ev.id}/gates`, { body: { name, ticket_types: types } }),
    onSuccess: () => {
      toast(editing ? 'Gate updated' : 'Gate added')
      qc.invalidateQueries({ queryKey: key })
      setEditing(null); setTypes([]); setName(`Gate ${gates.length + (editing ? 1 : 2)}`)
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const freePkg = isFreePackage(ev)
  const remove = async (g: Gate) => {
    if (!confirm(`Delete ${g.name}?`)) return
    try { await api(`/org/gates/${g.id}`, { method: 'DELETE' }); qc.invalidateQueries({ queryKey: key }); toast('Gate deleted') } catch (e) { toast((e as Error).message, 'error') }
  }
  return (
    <div>
      <h2 className="text-[15px] font-semibold">Create Gates for Check-in</h2>
      <p className="mt-1 text-xs text-gray-500">Add gates and assign ticket types to each gate for smooth check-in.</p>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="rounded-md border border-gray-200 bg-white p-4">
          {freePkg && <p className="mb-3 rounded-md bg-tint px-3 py-2 text-[11px] text-accent" data-testid="free-package-note">Free package: 1 gate ("Gate 1") – its name is fixed.</p>}
          <label className="block"><span className="mb-1.5 block text-xs font-semibold">Gate Name</span><input className="input disabled:bg-gray-100" disabled={freePkg} value={freePkg ? 'Gate 1' : name} onChange={(e) => setName(e.target.value)} /></label>
          <p className="mb-2 mt-4 text-xs font-semibold">Assign Ticket(s)</p>
          <div className="rounded-md bg-tint p-3"><TypeChecks ev={ev} value={types} onChange={setTypes} /></div>
          <div className="mt-4 flex justify-end gap-2">
            {editing && <button className="btn-ghost" onClick={() => { setEditing(null); setTypes([]) }}>Cancel</button>}
            <button className="btn-accent" disabled={!name.trim() || !types.length || save.isPending || (freePkg && !editing && gates.length > 0)} onClick={() => save.mutate()}>{save.isPending ? <Spinner className="h-4 w-4" /> : editing ? 'Save Gate' : <><PlusLg /> Add Gate</>}</button>
          </div>
        </div>
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-brand">Configured Gates</h3><span className="rounded-md bg-tint px-2 py-1 text-[11px] text-accent">{gates.length} Gates Created</span></div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] text-xs">
              <thead className="bg-tint/70 text-gray-600"><tr><th className="px-3 py-2.5 text-left font-medium">Gate Name</th><th className="px-3 py-2.5 text-left font-medium">Assigned Ticket Types</th><th className="px-3 py-2.5 text-right font-medium">Actions</th></tr></thead>
              <tbody>
                {isLoading && <tr><td colSpan={3} className="py-6 text-center"><Spinner className="h-4 w-4 text-accent" /></td></tr>}
                {gates.map((g, i) => (
                  <tr key={g.id} className="border-b border-gray-100">
                    <td className="px-3 py-3"><span className="flex items-center gap-3 font-medium"><span className="grid h-7 w-7 place-items-center rounded-full bg-blue-100 text-xs text-accent">{i + 1}</span>{g.name}</span></td>
                    <td className="px-3 py-3"><span className="flex flex-wrap gap-1">{g.ticket_type_names.map((n) => <TicketPill key={n} name={n} />)}</span></td>
                    <td className="px-3 py-3 text-right">
                      <button aria-label="Edit gate" className="p-1.5 text-gray-500 hover:text-accent" onClick={() => { setEditing(g); setName(g.name); setTypes(g.ticket_types) }}><PencilSquare /></button>
                      <button aria-label="Delete gate" className="p-1.5 text-gray-500 hover:text-red-500" onClick={() => remove(g)}><Trash /></button>
                    </td>
                  </tr>
                ))}
                {!isLoading && !gates.length && <tr><td colSpan={3} className="py-8 text-center text-gray-400">No gates yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="mt-5 flex justify-end"><button className="btn-accent" disabled={!gates.length} onClick={onNext}><CheckLg /> Save & Continue</button></div>
    </div>
  )
}

type StaffForm = { name: string; phone: string; gate: number | ''; ticket_types: number[]; valid_date: string; login_time: string; logout_time: string }

function StaffTab({ ev, onNext }: { ev: OrgEvent; onNext: () => void }) {
  const key = ['org', 'staff', ev.id]
  const { data: staff = [] } = useQuery({ queryKey: key, queryFn: () => api<Staff[]>(`/org/events/${ev.id}/staff`) })
  const { data: gates = [] } = useQuery({ queryKey: ['org', 'gates', ev.id], queryFn: () => api<Gate[]>(`/org/events/${ev.id}/gates`) })
  const empty: StaffForm = { name: '', phone: '', gate: '', ticket_types: [], valid_date: ev.slots[0]?.date || '', login_time: '09:00', logout_time: '23:00' }
  const [f, setF] = useState<StaffForm>(empty)
  const [editing, setEditing] = useState<Staff | null>(null)
  const qc = useQueryClient()
  const toast = useToast()
  const set = <K extends keyof StaffForm>(k: K, v: StaffForm[K]) => setF((x) => ({ ...x, [k]: v }))
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, gate: f.gate || null, valid_date: f.valid_date || null, login_time: f.login_time || null, logout_time: f.logout_time || null }
      return editing ? api(`/org/staff/${editing.id}`, { method: 'PATCH', body }) : api(`/org/events/${ev.id}/staff`, { body })
    },
    onSuccess: () => { toast(editing ? 'Staff updated' : 'Staff added – login code generated'); qc.invalidateQueries({ queryKey: key }); setF(empty); setEditing(null) },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const remove = async (s: Staff) => {
    if (!confirm(`Remove ${s.name}? Their login code will stop working.`)) return
    try { await api(`/org/staff/${s.id}`, { method: 'DELETE' }); qc.invalidateQueries({ queryKey: key }); toast('Staff removed') } catch (e) { toast((e as Error).message, 'error') }
  }
  const pickGate = (g: number | '') => {
    const gate = gates.find((x) => x.id === g)
    setF((x) => ({ ...x, gate: g, ticket_types: gate ? gate.ticket_types : x.ticket_types }))
  }
  return (
    <div>
      <h2 className="text-xl font-semibold">Assign Staff for Check-in</h2>
      <p className="mt-1 text-xs text-gray-500">Add staff members, assign their gate and ticket categories, and issue secure login codes.</p>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.5fr]">
        <div>
          <div className="rounded-md border border-gray-200 bg-white p-4">
            <h3 className="font-semibold">{editing ? 'Edit Check-in Staff' : 'Add Check-in Staff'}</h3>
            {isFreePackage(ev) && <p className="mt-2 rounded-md bg-tint px-3 py-2 text-[11px] text-accent" data-testid="free-package-note">Free package: 1 check-in staff account.</p>}
            <label className="mt-4 block"><span className="mb-1.5 block text-xs font-semibold">Staff Name</span>
              <div className="flex items-center gap-2 rounded-md border border-line px-3 focus-within:border-accent"><Person className="text-gray-500" /><input className="w-full py-2 text-xs outline-none" placeholder="Enter staff name" value={f.name} onChange={(e) => set('name', e.target.value)} /></div>
            </label>
            <label className="mt-3 block"><span className="mb-1.5 block text-xs font-semibold">Mobile Number</span>
              <div className="flex items-center rounded-md border border-line focus-within:border-accent">
                <span className="flex items-center gap-1.5 border-r border-line px-3 py-2 text-xs"><IndiaFlag /> +91</span>
                <input className="w-full px-3 py-2 text-xs outline-none" inputMode="numeric" placeholder="Enter mobile number" value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} />
              </div>
            </label>
            <label className="mt-3 block"><span className="mb-1.5 block text-xs font-semibold">Gate</span>
              <select className="input text-xs" value={f.gate} onChange={(e) => pickGate(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Select gate</option>
                {gates.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
            <p className="mb-2 mt-3 text-xs font-semibold">Assigned Ticket Types</p>
            <TypeChecks ev={ev} value={f.ticket_types} onChange={(v) => set('ticket_types', v)} />
            <p className="mb-2 mt-4 text-sm">Code validity</p>
            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <label><span className="mb-1 block font-semibold">Event Date</span><input type="date" className="input px-2 py-1.5 text-[11px]" value={f.valid_date} onChange={(e) => set('valid_date', e.target.value)} /></label>
              <label><span className="mb-1 block font-semibold">Login Time</span><input type="time" className="input px-2 py-1.5 text-[11px]" value={f.login_time} onChange={(e) => set('login_time', e.target.value)} /></label>
              <label><span className="mb-1 block font-semibold">Logout Time</span><input type="time" className="input px-2 py-1.5 text-[11px]" value={f.logout_time} onChange={(e) => set('logout_time', e.target.value)} /></label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              {editing && <button className="btn-ghost" onClick={() => { setEditing(null); setF(empty) }}>Cancel</button>}
              <button className="btn-accent" disabled={!f.name.trim() || f.phone.length !== 10 || save.isPending || (isFreePackage(ev) && !editing && staff.length > 0)} onClick={() => save.mutate()}>{save.isPending ? <Spinner className="h-4 w-4" /> : editing ? 'Save Staff' : <><PlusLg /> Add Staff</>}</button>
            </div>
          </div>
          <div className="mt-4 flex gap-3 rounded-md border border-blue-100 bg-tint p-3 text-xs text-accent">
            <InfoCircleFill className="mt-0.5 shrink-0" size={14} />A unique login code will be generated automatically and should be shared with the staff member for the check-in app.
          </div>
        </div>
        <div className="flex flex-col rounded-md border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Assigned Staff</h3><span className="flex items-center gap-1 rounded-md bg-tint px-2 py-1 text-[11px] text-accent"><People /> {staff.length} Staff Added</span></div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-xs">
              <thead className="bg-tint/70 text-gray-700"><tr>{['Staff', 'Mobile', 'Login Code', 'Gate', 'Ticket Types', 'Actions'].map((h) => <th key={h} className="px-3 py-2.5 text-left font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id} className="border-b border-gray-100">
                    <td className="px-3 py-3"><span className="flex items-center gap-2 font-semibold"><span className="grid h-8 w-8 place-items-center rounded-full bg-gray-200 text-gray-700">{s.name[0]?.toUpperCase()}</span>{s.name}</span></td>
                    <td className="whitespace-nowrap px-3 py-3">+91 {s.phone.slice(0, 4)} ••••</td>
                    <td className="px-3 py-3">
                      <button className="flex items-center gap-2 rounded-md border border-gray-300 px-2 py-1 font-mono" onClick={() => navigator.clipboard.writeText(s.login_code).then(() => toast('Login code copied'))} title="Copy code">{s.login_code} <Files /></button>
                    </td>
                    <td className="px-3 py-3">{s.gate_name || 'All'}</td>
                    <td className="px-3 py-3"><span className="flex flex-wrap gap-1">{s.ticket_type_names.length ? s.ticket_type_names.map((n) => <TicketPill key={n} name={n} />) : <span className="text-gray-400">Gate default</span>}</span></td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <button aria-label="Edit staff" className="p-1.5 text-gray-600 hover:text-accent" onClick={() => { setEditing(s); setF({ name: s.name, phone: s.phone, gate: s.gate ?? '', ticket_types: s.ticket_types, valid_date: s.valid_date || '', login_time: (s.login_time || '').slice(0, 5), logout_time: (s.logout_time || '').slice(0, 5) }) }}><PencilSquare /></button>
                      <button aria-label="Delete staff" className="p-1.5 text-gray-600 hover:text-red-500" onClick={() => remove(s)}><Trash /></button>
                    </td>
                  </tr>
                ))}
                {!staff.length && <tr><td colSpan={6} className="py-8 text-center text-gray-400">No staff assigned yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500">
            <span className="flex items-center gap-2"><LockFill /> Codes are unique to each staff member.</span>
            <Link to="/checkin" target="_blank" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">Open staff check-in app <ArrowUpRight /></Link>
          </div>
        </div>
      </div>
      <div className="mt-5 flex justify-end"><button className="btn-accent" onClick={onNext}><CheckLg /> Save & Continue</button></div>
    </div>
  )
}

function OverviewTab({ ev }: { ev: OrgEvent }) {
  const { data, isLoading } = useQuery({ queryKey: ['org', 'checkin', ev.id], queryFn: () => api<Overview>(`/org/events/${ev.id}/checkin`), refetchInterval: 15_000 })
  const [staffOpen, setStaffOpen] = useState<Staff | null>(null)
  if (isLoading || !data) return <PageLoader />
  const s = data.stats
  const tile = (label: string, value: number, sub?: string, active = false) => (
    <div className={clsx('rounded-lg border p-3', active ? 'border-blue-200 bg-tint' : 'border-gray-200 bg-white')}>
      <p className="text-[10px] text-gray-500">{label}</p>
      <p className={clsx('mt-1 text-2xl', active ? 'text-accent' : 'text-gray-900')}>{value.toLocaleString('en-IN')}</p>
      {sub && <p className={clsx('text-[10px]', active ? 'text-green-600' : 'text-gray-400')}>{sub}</p>}
    </div>
  )
  const exportCsv = () => {
    const rows = [['Time', 'Name', 'Phone', 'Gate', 'Staff', 'Ticket Type', 'Mode'], ...data.live.map((l) => [clockTime(l.time), l.name, l.phone, l.gate, l.staff, l.ticket_type, l.mode])]
    const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `checkins-${ev.slug}.csv`
    a.click()
  }
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-5">
        <section className="rounded-xl border border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-4"><h3 className="font-semibold">Right now</h3><button aria-label="Download check-ins" onClick={exportCsv} className="rounded p-1.5 hover:bg-gray-100"><Download /></button></div>
          <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-5">
            {tile('Checked in', s.checked_in, `↗ ${s.percent}% of ${s.total.toLocaleString('en-IN')}`, true)}
            {tile('In the last hour', s.last_hour, 'Peak arrival')}
            {tile('No-shows', s.remaining, 'Still expected')}
            {tile('Online attendee', s.online)}
            {tile('Offline attendee', s.offline)}
          </div>
          <div className="space-y-3 px-4 pb-5">
            {s.gates.length === 0 && <p className="text-xs text-gray-400">Set up gates to see per-gate progress.</p>}
            {s.gates.map((g) => (
              <div key={g.id} className="grid grid-cols-[60px_1fr_40px] items-center gap-3 text-[11px] text-gray-600">
                <span>{g.name}</span>
                <div className="h-1.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-700 to-blue-500" style={{ width: `${g.percent}%` }} /></div>
                <span className="text-right">{g.percent}%</span>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-xl border border-gray-300 bg-white p-5">
          <h3 className="text-lg">Live Attendee</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-gray-50 text-[10px] text-gray-700"><tr>{['Time', 'Name', 'Phone', 'Gate', 'Staff', 'Ticket Type', 'Mode'].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {data.live.map((l, i) => (
                  <tr key={i} className="border-b border-gray-100 text-center text-xs">
                    <td className="px-3 py-3">{clockTime(l.time)}</td>
                    <td className="px-3 py-3">{l.name}</td>
                    <td className="px-3 py-3">{l.phone}</td>
                    <td className="px-3 py-3">{l.gate}</td>
                    <td className="px-3 py-3">{l.staff}</td>
                    <td className="px-3 py-3"><TicketPill name={l.ticket_type} /></td>
                    <td className={clsx('px-3 py-3', l.mode === 'online' ? 'text-green-600' : 'text-red-500')}>{l.mode}</td>
                  </tr>
                ))}
                {!data.live.length && <tr><td colSpan={7} className="py-8 text-center text-xs text-gray-400">No check-ins yet. They'll appear here live.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <div className="space-y-5">
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="text-lg">Entry Points</h3>
          <div className="mt-3 flex justify-between rounded-md bg-tint px-3 py-2 text-[10px]"><span className="flex items-center gap-1 text-accent"><People /> {s.total.toLocaleString('en-IN')} attendees synced</span><span className="text-gray-400">Updated {clockTime(data.synced_at)}</span></div>
          <div className="mt-2 divide-y divide-gray-100">
            {s.gates.map((g) => {
              const live = g.online ?? g.active > 0
              return (
                <div key={g.id} className="flex items-center gap-3 py-3">
                  <span className={clsx('h-2.5 w-2.5 rounded-full', live ? 'bg-green-500' : 'bg-gray-400')} />
                  <div className="flex-1"><p className="text-xs font-semibold">{g.name}</p><p className="text-[10px] text-gray-500">{g.staff} Staff{g.staff !== 1 ? 's' : ''} &nbsp;{g.active} Active</p></div>
                  <span className={clsx('text-[10px] font-medium', live ? 'text-green-600' : 'text-gray-500')}>{live ? 'Online' : 'Offline'}</span>
                </div>
              )
            })}
            {!s.gates.length && <p className="py-4 text-center text-xs text-gray-400">No gates configured.</p>}
          </div>
        </section>
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="text-base">Live Staffs</h3>
          <div className="mt-3 space-y-2">
            {data.staff.map((st) => (
              <button key={st.id} onClick={() => setStaffOpen(st)} className={clsx('flex w-full items-center gap-3 rounded-md px-4 py-2.5 text-left', st.is_online ? 'bg-green-50' : 'bg-gray-100 text-gray-500')}>
                <span className={clsx('h-2.5 w-2.5 rounded-full', st.is_online ? 'bg-green-500' : 'bg-gray-400')} />
                <div className="flex-1"><p className="text-xs">{st.name}</p><p className="text-[10px] font-semibold">{st.gate_name || 'All gates'}</p></div>
                <span className={clsx('flex items-center gap-1 text-[10px]', st.is_online ? 'text-green-600' : 'text-gray-500')}>{st.is_online ? 'Online' : 'Offline'} <ChevronRight size={8} /></span>
              </button>
            ))}
            {!data.staff.length && <p className="py-3 text-center text-xs text-gray-400">No staff assigned.</p>}
          </div>
        </section>
      </div>
      <Modal open={!!staffOpen} onClose={() => setStaffOpen(null)} title={staffOpen?.name} className="max-w-sm">
        {staffOpen && (
          <div className="space-y-2 p-5 text-sm">
            <p><span className="text-gray-500">Mobile:</span> +91 {staffOpen.phone}</p>
            <p><span className="text-gray-500">Gate:</span> {staffOpen.gate_name || 'All gates'}</p>
            <p><span className="text-gray-500">Login code:</span> <span className="font-mono">{staffOpen.login_code}</span></p>
            <p><span className="text-gray-500">Access:</span> {staffOpen.ticket_type_names.join(', ') || 'Gate default'}</p>
            <p><span className="text-gray-500">Last seen:</span> {staffOpen.last_seen ? new Date(staffOpen.last_seen).toLocaleString('en-IN') : 'Never'}</p>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default function CheckIn() {
  const id = useEventId()
  const { data: ev, isLoading, error, refetch } = useOrgEvent(id)
  const [tab, setTab] = useState<Tab>('gates')
  if (isLoading) return <PageLoader />
  if (error || !ev) return <ErrorState message={(error as Error)?.message || 'Event not found'} onRetry={refetch} />
  const slot = ev.slots[0]
  const mode = eventMode(ev)
  if (mode === 'closed') return <div><h1 className="mb-4 text-2xl font-semibold text-gray-800">Check In</h1><FrozenNotice mode={mode} /></div>
  const locked = mode === 'pending'
  return (
    <div>
      <FrozenNotice mode={mode} />
      <div className="flex flex-wrap items-center gap-5">
        <img src={ev.thumbnail || ev.banner || asset('brand/logo.png')} alt="" className="h-16 w-24 rounded-md object-cover" />
        <div>
          <span className="rounded bg-tint px-2 py-0.5 text-[9px] font-bold text-accent">EVENT</span>
          <h1 className="mt-1 text-xl font-semibold text-brand">{ev.title}</h1>
          <div className="mt-1 flex flex-wrap gap-x-8 gap-y-1 text-[11px] text-brand">
            {slot && <span className="flex items-center gap-1.5"><Calendar3 /> {dateLong(slot.date)}</span>}
            {slot && <span className="flex items-center gap-1.5"><Clock /> {time12(slot.start_time)}</span>}
            <span className="flex items-center gap-1.5"><GeoAlt /> {[ev.venue_name, ev.city].filter(Boolean).join(', ')}</span>
            <span className="flex items-center gap-1.5"><People /> {ev.sold.toLocaleString('en-IN')} Attendees</span>
          </div>
        </div>
      </div>
      <Tabs className="mt-6" value={tab} onChange={setTab} tabs={[{ value: 'gates', label: 'Set up gates' }, { value: 'staff', label: 'Assign staff' }, { value: 'overview', label: 'Overview' }]} />
      <div className="mt-6">
        <fieldset disabled={locked} className={clsx('min-w-0', locked && 'opacity-70')}>
          {tab === 'gates' && <GatesTab ev={ev} onNext={() => setTab('staff')} />}
          {tab === 'staff' && <StaffTab ev={ev} onNext={() => setTab('overview')} />}
        </fieldset>
        {tab === 'overview' && <OverviewTab ev={ev} />}
      </div>
    </div>
  )
}
