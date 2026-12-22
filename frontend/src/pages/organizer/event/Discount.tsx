import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Clock, Files, PlusLg, Search, Trash } from 'react-bootstrap-icons'
import { ErrorState, PageLoader, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { inr, todayISO } from '../../../lib/format'
import { useToast } from '../../../lib/toast'
import { eventMode, FrozenNotice, Toggle, useEventId, useOrgEvent } from '../shared'
import { isFreePackage, type Discount } from '../types'

type Resp = { results: Discount[]; past_events: { id: number; title: string }[] }

function CouponArt() {
  return (
    <svg viewBox="0 0 220 220" className="mx-auto h-52 w-52" fill="none" stroke="#707070" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="110" cy="112" r="70" fill="#ececec" stroke="none" />
      <path d="M62 132 L126 38 a14 14 0 0 1 18 -4 l10 7 a16 16 0 0 0 22 22 l8 10 a14 14 0 0 1 -2 18 L98 186 a14 14 0 0 1 -18 2 l-10 -7 a16 16 0 0 0 -22 -22 l-6 -9 a14 14 0 0 1 2 -18z" />
      <path d="M92 74 l52 70" strokeDasharray="10 12" />
      <path d="M110 92 v40" />
      <circle cx="86" cy="113" r="9" fill="#fff" />
      <circle cx="134" cy="113" r="9" fill="#fff" />
      <path d="M40 40 l18 14 M60 28 l6 20 M30 64 l20 4 M166 168 l20 14 M170 150 l20 2 M150 178 l8 18" />
    </svg>
  )
}

const toIso = (date: string, time: string) => (date ? new Date(`${date}T${time || '00:00'}`).toISOString() : null)
const codeFrom = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)

export default function DiscountPage() {
  const id = useEventId()
  const { data: ev } = useOrgEvent(id)
  const key = ['org', 'discounts', id]
  const { data, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: () => api<Resp>(`/org/events/${id}/discounts`) })
  const qc = useQueryClient()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [codeTouched, setCodeTouched] = useState(false)
  const [percent, setPercent] = useState('')
  const [amount, setAmount] = useState('')
  const [fromD, setFromD] = useState(todayISO())
  const [fromT, setFromT] = useState('09:00')
  const [tillD, setTillD] = useState(ev?.slots[0]?.date || todayISO(7))
  const [tillT, setTillT] = useState('22:00')
  const [types, setTypes] = useState<number[]>([])
  const [loyalty, setLoyalty] = useState<number | null>(null)
  const [maxUses, setMaxUses] = useState('')
  const [perUser, setPerUser] = useState('')

  const reset = () => { setName(''); setCode(''); setCodeTouched(false); setPercent(''); setAmount(''); setTypes([]); setLoyalty(null); setMaxUses(''); setPerUser(''); setShowForm(false) }
  const create = useMutation({
    mutationFn: () => api<Resp>(`/org/events/${id}/discounts`, {
      body: {
        name: name.trim(), code: code || codeFrom(name), percent: percent ? Number(percent) : null, amount: amount ? Number(amount) : null,
        valid_from: toIso(fromD, fromT), valid_till: toIso(tillD, tillT), ticket_types: types, loyalty_event: loyalty, max_uses: Number(maxUses || 0), max_per_user: Number(perUser || 0),
      },
    }),
    onSuccess: (r) => { qc.setQueryData(key, r); toast('Discount created'); reset() },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const patch = useMutation({
    mutationFn: ({ d, body }: { d: Discount; body: Partial<Discount> }) => api(`/org/discounts/${d.id}`, { method: 'PATCH', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const remove = async (d: Discount) => {
    if (!confirm(`Delete discount ${d.code}?`)) return
    try { await api(`/org/discounts/${d.id}`, { method: 'DELETE' }); toast('Discount deleted'); qc.invalidateQueries({ queryKey: key }) } catch (e) { toast((e as Error).message, 'error') }
  }
  const list = useMemo(() => (data?.results || []).filter((d) => `${d.name} ${d.code}`.toLowerCase().includes(q.toLowerCase())), [data, q])

  const mode = ev ? eventMode(ev) : 'live'
  if (mode === 'closed') return <div className="max-w-5xl"><h1 className="mb-6 text-2xl font-semibold text-gray-700">Discount</h1><FrozenNotice mode={mode} /></div>
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState message={(error as Error)?.message || 'Could not load discounts'} onRetry={refetch} />
  // Free package: the Discount tab is frozen.
  const freePkg = isFreePackage(ev)
  const locked = mode === 'pending' || freePkg
  const tickets = ev?.ticket_types || []
  const valueOk = (!!percent !== !!amount) && (!percent || (Number(percent) > 0 && Number(percent) <= 100)) && (!amount || Number(amount) > 0)
  const rangeOk = !fromD || !tillD || toIso(tillD, tillT)! > toIso(fromD, fromT)!
  const valid = name.trim().length > 1 && valueOk && rangeOk && (!tickets.length || true)
  const formVisible = !locked && (showForm || data.results.length === 0)

  return (
    <div className="max-w-5xl">
      <FrozenNotice mode={mode} />
      {freePkg && <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800" data-testid="free-package-note">Discounts are not available on the Free package.</p>}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-700">Discount</h1>
        <div className="flex flex-wrap gap-3">
          <label className="flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2">
            <Search className="text-gray-500" size={13} />
            <input className="w-40 text-sm outline-none" placeholder="Search Discounts" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button className="btn-accent" disabled={locked} onClick={() => setShowForm(true)}><PlusLg /> Add Discount</button>
        </div>
      </div>

      {data.results.length === 0 && (
        <div className="py-4 text-center">
          <CouponArt />
          <p className="mt-4 text-lg text-indigo-800">No discounts created.</p>
        </div>
      )}

      {list.length > 0 && (
        <div className="mb-8 grid gap-4 md:grid-cols-2">
          {list.map((d) => (
            <div key={d.id} className="relative overflow-hidden rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{d.name}</p>
                  <button
                    className="mt-1 inline-flex items-center gap-1.5 rounded border border-dashed border-accent/60 bg-tint px-2 py-0.5 font-mono text-xs font-semibold text-accent"
                    onClick={() => navigator.clipboard.writeText(d.code).then(() => toast('Code copied'))}
                    title="Copy code"
                  >{d.code} <Files size={10} /></button>
                </div>
                <span className="text-2xl font-semibold text-accent">{d.percent ? `${Number(d.percent)}%` : inr(d.amount)}<span className="ml-1 text-xs font-normal text-gray-500">off</span></span>
              </div>
              <div className="mt-4 space-y-1 text-xs text-gray-500">
                <p className="flex items-center gap-1.5"><Clock size={11} /> {d.valid_from ? new Date(d.valid_from).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Now'} → {d.valid_till ? new Date(d.valid_till).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'No expiry'}</p>
                <p>Tickets: {d.ticket_type_names.length ? d.ticket_type_names.join(', ') : 'All tickets'}</p>
                {d.loyalty_event_title && <p>Loyalty: attendees of {d.loyalty_event_title}</p>}
                <p>Used {d.uses} times · {d.max_uses ? `${d.max_uses} coupons` : 'Unlimited coupons'}{d.max_per_user ? ` · max ${d.max_per_user} per buyer` : ''}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                {d.state === 'expired' || d.state === 'used_up' ? (
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-500">{d.state === 'expired' ? 'Expired' : 'All coupons used'} – deactivated</span>
                ) : (
                  <span className="flex items-center gap-2 text-xs text-gray-600"><Toggle checked={d.is_active} disabled={locked} onChange={(v) => patch.mutate({ d, body: { is_active: v } })} label="Active" /> {d.is_active ? 'Active' : 'Inactive'}</span>
                )}
                {!locked && <button aria-label="Delete discount" className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-500" onClick={() => remove(d)}><Trash /></button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {formVisible && (
        <div className="mx-auto max-w-xl space-y-5 rounded-xl border border-gray-100 bg-white p-6">
          <label className="block"><span className="mb-2 block text-xs font-semibold text-gray-700">Discount Name</span>
            <input className="input" placeholder="Enter discount name" value={name} onChange={(e) => { setName(e.target.value); if (!codeTouched) setCode(codeFrom(e.target.value)) }} />
          </label>
          <label className="block"><span className="mb-2 block text-xs font-semibold text-gray-700">Coupon Code</span>
            <input className="input font-mono uppercase" placeholder="AUTO" value={code} onChange={(e) => { setCode(codeFrom(e.target.value)); setCodeTouched(true) }} />
          </label>
          <div>
            <span className="mb-2 block text-xs font-semibold text-gray-700">Discount Amount (Calculated per ticket)</span>
            <div className="flex items-center gap-4">
              <div className="flex flex-1 items-center rounded-md border border-line px-3"><input className="w-full py-2.5 text-sm outline-none" inputMode="decimal" placeholder="Enter discount %" value={percent} disabled={!!amount} onChange={(e) => setPercent(e.target.value.replace(/[^\d.]/g, ''))} /><span className="text-xs text-purple-600">%</span></div>
              <span className="text-xs text-purple-700">OR</span>
              <input className="input flex-1" inputMode="decimal" placeholder="Enter discount amount" value={amount} disabled={!!percent} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
            </div>
            {percent && Number(percent) > 100 && <p className="mt-1 text-xs text-red-500">Percentage can't exceed 100.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><span className="mb-2 block text-xs font-semibold text-gray-700">Discount can be Availed from</span>
              <div className="flex gap-2"><input type="date" className="input" value={fromD} onChange={(e) => setFromD(e.target.value)} /><input type="time" className="input w-32" value={fromT} onChange={(e) => setFromT(e.target.value)} /></div>
            </div>
            <div><span className="mb-2 block text-xs font-semibold text-gray-700">Discount can be Availed till</span>
              <div className="flex gap-2"><input type="date" className="input" value={tillD} onChange={(e) => setTillD(e.target.value)} /><input type="time" className="input w-32" value={tillT} onChange={(e) => setTillT(e.target.value)} /></div>
            </div>
            {!rangeOk && <p className="col-span-full text-xs text-red-500">'Availed till' must be after 'Availed from'.</p>}
          </div>
          <div>
            <span className="mb-2 block text-xs font-semibold text-gray-700">Select Tickets <span className="font-normal text-gray-400">(none selected = all tickets)</span></span>
            {tickets.length === 0 ? <p className="text-xs text-red-500">No tickets to apply discounts. Please create an available ticket first</p> : (
              <div className="flex flex-wrap gap-2">
                {tickets.map((t) => (
                  <label key={t.id} className={`chip cursor-pointer ${types.includes(t.id) ? 'chip-active' : ''}`}>
                    <input type="checkbox" className="mr-1.5" checked={types.includes(t.id)} onChange={() => setTypes((x) => (x.includes(t.id) ? x.filter((i) => i !== t.id) : [...x, t.id]))} />{t.name}
                  </label>
                ))}
              </div>
            )}
          </div>
          <div>
            <span className="mb-2 block text-xs font-semibold text-gray-700">Select past event to apply loyalty discount</span>
            {data.past_events.length === 0 ? <p className="text-xs text-gray-400">No past events with bookings yet.</p> : data.past_events.map((p) => (
              <label key={p.id} className="flex items-center gap-3 py-1 text-xs text-purple-700">
                <input type="checkbox" className="h-4 w-4" checked={loyalty === p.id} onChange={() => setLoyalty(loyalty === p.id ? null : p.id)} />{p.title}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-6">
            <label className="block"><span className="mb-2 block text-xs font-semibold text-gray-700">Maximum uses <span className="font-normal text-gray-400">(optional, per buyer)</span></span>
              <input className="input w-40" inputMode="numeric" placeholder="Unlimited" value={perUser} onChange={(e) => setPerUser(e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className="block"><span className="mb-2 block text-xs font-semibold text-gray-700">No of coupons</span>
              <input className="input w-40" inputMode="numeric" placeholder="coupons to be alloted" value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ''))} />
            </label>
          </div>
          <p className="-mt-2 text-[11px] text-gray-400">The coupon deactivates on whichever comes first: all coupons used or the “availed till” date &amp; time.</p>
          <div className="flex justify-center gap-3 pt-2">
            {data.results.length > 0 && <button className="btn-ghost border border-gray-200 px-8" onClick={reset}>Cancel</button>}
            <button className="btn-accent px-12 py-2.5 text-base" disabled={!valid || create.isPending} onClick={() => create.mutate()}>{create.isPending ? <Spinner className="h-4 w-4" /> : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
