import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CloudArrowUp, GeoAlt, PencilFill, Plus, PlusLg, Search, Trash, XLg } from 'react-bootstrap-icons'
import { Avatar, Modal, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useMeta } from '../../../lib/city'
import { asset, duration as fmtDuration, inr } from '../../../lib/format'
import { useToast } from '../../../lib/toast'
import type { Artist } from '../../../lib/types'
import type { OrgEvent, OrgTicketType } from '../types'

export type FooterArgs = { valid: boolean; save: () => Promise<OrgEvent>; dirty?: boolean }
export type StepProps = {
  ev: OrgEvent | null
  onSaved: (ev: OrgEvent) => void
  footer: (a: FooterArgs) => ReactNode
  editing?: boolean
}

export function StepTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6 text-center">
      <h2 className="text-2xl font-semibold text-gray-900">{title}</h2>
      {sub && <p className="mt-1 text-xs text-gray-500">{sub}</p>}
    </div>
  )
}

function toForm(obj: Record<string, unknown>) {
  const fd = new FormData()
  Object.entries(obj).forEach(([k, v]) => {
    if (v === undefined) return
    if (v instanceof File) fd.append(k, v)
    else if (v === null) fd.append(k, '')
    else if (Array.isArray(v)) fd.append(k, JSON.stringify(v))
    else fd.append(k, String(v))
  })
  return fd
}

export async function saveEvent(ev: OrgEvent | null, data: Record<string, unknown>): Promise<OrgEvent> {
  const hasFile = Object.values(data).some((v) => v instanceof File)
  const body = hasFile ? toForm(data) : data
  if (!ev) return api<OrgEvent>('/org/events', { method: 'POST', body })
  return api<OrgEvent>(`/org/events/${ev.id}`, { method: 'PATCH', body })
}

export function ImageDrop({ label, value, onFile, aspect = 'aspect-video', required }: { label: string; value: string; onFile: (f: File) => void; aspect?: string; required?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const pick = (f?: File | null) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return toast('Please choose an image file.', 'error')
    if (f.size > 8 * 1024 * 1024) return toast('Image must be under 8 MB.', 'error')
    onFile(f)
  }
  return (
    <div>
      <span className="label">{label} {required && <span className="text-red-500">*</span>}</span>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]) }}
        className={clsx('group relative flex w-full items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 text-gray-400 transition hover:border-accent disabled:cursor-default', aspect)}
      >
        {value ? (
          <>
            <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute bottom-2 right-2 rounded-full bg-white/90 p-2 text-accent shadow group-disabled:hidden"><PencilFill size={12} /></span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-1 px-3 text-xs"><CloudArrowUp size={26} /> Drag & drop or click to upload<span className="text-[10px]">JPG or PNG, up to 8 MB</span></span>
        )}
      </button>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

/* ---------------- Step 1: Event details ---------------- */
export function StepDetails({ ev, onSaved, footer, editing = true }: StepProps) {
  const { data: meta } = useMeta()
  const [title, setTitle] = useState(ev?.title || '')
  const [category, setCategory] = useState<number | null>(ev?.category_id ?? null)
  const [sub, setSub] = useState<number | null>(ev?.subcategory_id ?? null)
  const [type, setType] = useState(ev?.event_type || '')
  const [desc, setDesc] = useState(ev?.description || '')
  const [terms, setTerms] = useState(ev?.terms || '')
  const [banner, setBanner] = useState<File | null>(null)
  const [thumb, setThumb] = useState<File | null>(null)
  const bannerUrl = useMemo(() => (banner ? URL.createObjectURL(banner) : ev?.banner || ''), [banner, ev?.banner])
  const thumbUrl = useMemo(() => (thumb ? URL.createObjectURL(thumb) : ev?.thumbnail_image || ''), [thumb, ev?.thumbnail_image])
  const cat = meta?.categories.find((c) => c.id === category)
  const valid = title.trim().length > 2 && !!category
  const save = async () => {
    const r = await saveEvent(ev, {
      title: title.trim(), category, subcategory: sub, event_type: type, description: desc, terms,
      ...(banner ? { banner } : {}), ...(thumb ? { thumbnail: thumb } : {}),
    })
    setBanner(null); setThumb(null)
    onSaved(r)
    return r
  }
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-6">
        <label className="block"><span className="label">Event Title <span className="text-red-500">*</span></span>
          <input className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Enter event title" />
        </label>
        <div>
          <span className="label">Event Category <span className="text-red-500">*</span></span>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {meta?.categories.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => { setCategory(c.id); if (category !== c.id) setSub(null) }}
                className={clsx('flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border bg-white p-3 text-xs text-gray-700 transition', category === c.id ? 'border-accent bg-tint ring-2 ring-accent/20' : 'border-gray-200 hover:border-accent/50')}
              >
                <img src={asset(`categories/${c.icon}.png`)} alt="" className="h-10 w-10 object-contain" />
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="label">Event Sub-Category</span>
            <select className="input" value={sub ?? ''} onChange={(e) => setSub(e.target.value ? Number(e.target.value) : null)} disabled={!cat || !editing}>
              <option value="">{cat ? 'Select sub-category' : 'Choose a category first'}</option>
              {cat?.subcategories.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.section}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Event Type</span>
            <input className="input" value={type} onChange={(e) => setType(e.target.value)} placeholder="e.g. Concerts, Stand-up, Workshop" />
          </label>
        </div>
        <label className="block"><span className="label">Full Description</span>
          <textarea className="input min-h-36" maxLength={3000} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Tell attendees what makes your event special" />
          <span className="mt-1 block text-right text-[11px] text-gray-400">{desc.length}/3000</span>
        </label>
        <label className="block"><span className="label">Terms & Conditions</span>
          <textarea className="input min-h-24" value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="One rule per line" />
        </label>
        <div>
          <h4 className="mb-3 text-sm font-semibold">Event banner</h4>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <ImageDrop label="Upload Banner Image" required value={bannerUrl} onFile={setBanner} />
            <ImageDrop label="Upload Event Thumbnail" value={thumbUrl} onFile={setThumb} aspect="aspect-[4/5]" />
          </div>
        </div>
      </fieldset>
      {footer({ valid, save })}
    </div>
  )
}

/* ---------------- Step 2: Artists & hashtags ---------------- */
function ArtistModal({ open, onClose, onCreated, initialName }: { open: boolean; onClose: () => void; onCreated: (a: Artist) => void; initialName: string }) {
  const [name, setName] = useState('')
  const [role, setRole] = useState('Artist')
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  useEffect(() => { if (open) { setName(initialName); setRole('Artist'); setPhoto(null) } }, [open, initialName])
  const submit = async () => {
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('name', name.trim())
      fd.append('role', role)
      if (photo) fd.append('photo', photo)
      const a = await api<Artist>('/org/artists', { body: fd })
      toast('Artist added')
      onCreated(a)
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add Artist / Performer" className="max-w-md">
      <div className="space-y-4 p-5">
        <div className="flex justify-center">
          <label className="cursor-pointer text-center text-xs text-accent">
            <Avatar src={photo ? URL.createObjectURL(photo) : ''} name={name || '?'} size={80} />
            <span className="mt-2 block">Upload photo</span>
            <input type="file" accept="image/*" hidden onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
          </label>
        </div>
        <label className="block"><span className="label">Name *</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block"><span className="label">Role</span>
          <input className="input" list="artist-roles" value={role} onChange={(e) => setRole(e.target.value)} />
          <datalist id="artist-roles">{['Artist', 'Singer', 'Comedian', 'Speaker', 'Actor', 'DJ', 'Band', 'Host', 'Instructor'].map((r) => <option key={r} value={r} />)}</datalist>
        </label>
        <button className="btn-accent w-full" disabled={!name.trim() || busy} onClick={submit}>{busy ? <Spinner className="h-4 w-4" /> : 'Add Artist'}</button>
      </div>
    </Modal>
  )
}

export function StepArtists({ ev, onSaved, footer, editing = true }: StepProps) {
  const [selected, setSelected] = useState<Artist[]>(ev?.artists || [])
  const [tags, setTags] = useState<string[]>(() => { const t = [...(ev?.hashtags || [])]; while (t.length < 5) t.push(''); return t.slice(0, 5) })
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [modal, setModal] = useState(false)
  const { data: results = [], isFetching } = useQuery({
    queryKey: ['org', 'artists', q],
    queryFn: () => api<Artist[]>(`/org/artists?q=${encodeURIComponent(q)}`),
    enabled: open,
  })
  const add = (a: Artist) => { if (!selected.some((s) => s.id === a.id)) setSelected((s) => [...s, a]); setQ(''); setOpen(false) }
  const save = async () => {
    if (!ev) throw new Error('Save event details first.')
    await api(`/org/events/${ev.id}/artists`, { method: 'PUT', body: { ids: selected.map((a) => a.id) } })
    const r = await saveEvent(ev, { hashtags: tags.filter((t) => t.trim()) })
    onSaved(r)
    return r
  }
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-8">
        <div>
          <span className="label">Search & Add Artist/Performer</span>
          <div className="relative flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={13} />
              <input className="input pl-9" placeholder="Search artist by name…" value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onBlur={() => setTimeout(() => setOpen(false), 150)} />
              {open && editing && (
                <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lift">
                  {isFetching && <p className="px-4 py-3 text-xs text-muted">Searching…</p>}
                  {!isFetching && results.length === 0 && <p className="px-4 py-3 text-xs text-muted">No artists found.</p>}
                  {results.map((a) => (
                    <button type="button" key={a.id} onMouseDown={(e) => e.preventDefault()} onClick={() => add(a)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-gray-50">
                      <Avatar src={a.photo} name={a.name} size={30} />
                      <span className="text-sm">{a.name}<span className="block text-[11px] text-muted">{a.role}</span></span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className="btn-accent" onClick={() => setModal(true)}><PlusLg /> Add Artist</button>
          </div>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold">Artists</h4>
          {selected.length === 0 && <p className="text-xs text-gray-400">No artists added yet.</p>}
          <div className="flex flex-wrap gap-5">
            {selected.map((a) => (
              <div key={a.id} className="relative w-20 text-center">
                <Avatar src={a.photo} name={a.name} size={64} className="mx-auto" />
                {editing && (
                  <button type="button" aria-label={`Remove ${a.name}`} onClick={() => setSelected((s) => s.filter((x) => x.id !== a.id))} className="absolute right-1 top-0 grid h-5 w-5 place-items-center rounded-full bg-red-500 text-white"><XLg size={9} /></button>
                )}
                <p className="mt-1 line-clamp-1 text-[11px] font-medium">{a.name}</p>
                <p className="text-[10px] text-gray-400">{a.role}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold">Event Hashtag <span className="font-normal text-gray-400">(up to 5)</span></h4>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {tags.map((t, i) => (
              <input key={i} className="input text-center text-xs" placeholder={`#hashtag ${i + 1}`} value={t ? `#${t.replace(/^#/, '')}` : ''}
                onChange={(e) => setTags((x) => x.map((v, j) => (j === i ? e.target.value.replace(/[#\s]/g, '').slice(0, 30) : v)))} />
            ))}
          </div>
        </div>
      </fieldset>
      <ArtistModal open={modal} initialName={q} onClose={() => setModal(false)} onCreated={(a) => { add(a); setModal(false) }} />
      {footer({ valid: !!ev, save })}
    </div>
  )
}

/* ---------------- Step 3: Date & venue ---------------- */
type SlotRow = { date: string; start_time: string; end_time: string }

export function StepVenue({ ev, onSaved, footer, editing = true }: StepProps) {
  const { data: meta } = useMeta()
  const [schedule, setSchedule] = useState<'single' | 'recurring'>(ev?.schedule_type || 'single')
  const [slots, setSlots] = useState<SlotRow[]>(() =>
    ev?.slots.length ? ev.slots.map((s) => ({ date: s.date, start_time: s.start_time.slice(0, 5), end_time: (s.end_time || '').slice(0, 5) })) : [{ date: '', start_time: '', end_time: '' }],
  )
  const [venue, setVenue] = useState(ev?.venue_name || '')
  const [address, setAddress] = useState(ev?.address || '')
  const [city, setCity] = useState<number | ''>(ev?.city_id ?? '')
  const [pin, setPin] = useState(ev?.pincode || '')
  const [lat, setLat] = useState(ev?.latitude ?? '')
  const [lng, setLng] = useState(ev?.longitude ?? '')
  const [langs, setLangs] = useState(ev?.languages || '')
  const list = schedule === 'single' ? slots.slice(0, 1) : slots
  const slotsOk = list.every((s) => s.date && s.start_time && (!s.end_time || s.end_time > s.start_time))
  const valid = !!ev && slotsOk && venue.trim().length > 1 && address.trim().length > 1 && !!city
  const cityName = meta?.cities.find((c) => c.id === city)?.name || ''
  const mapQuery = lat && lng ? `${lat},${lng}` : [venue, address, cityName, pin].filter(Boolean).join(', ')
  const save = async () => {
    if (!ev) throw new Error('Save event details first.')
    await api(`/org/events/${ev.id}/slots`, { method: 'PUT', body: { slots: list, schedule_type: schedule } })
    const r = await saveEvent(ev, {
      venue_name: venue.trim(), address: address.trim(), city: city || null, pincode: pin, languages: langs,
      latitude: lat === '' ? null : Number(lat).toFixed(6), longitude: lng === '' ? null : Number(lng).toFixed(6),
    })
    onSaved(r)
    return r
  }
  const upd = (i: number, k: keyof SlotRow, v: string) => setSlots((x) => x.map((s, j) => (j === i ? { ...s, [k]: v } : s)))
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-8">
        <div className="grid gap-3 sm:grid-cols-2">
          {([['single', 'Single event', 'For events that happen only once'], ['recurring', 'Recurring event', 'For events that have repeating shows']] as const).map(([v, l, d]) => (
            <label key={v} className={clsx('flex cursor-pointer items-center justify-between rounded-lg border px-4 py-3', schedule === v ? 'border-accent bg-tint' : 'border-gray-200')}>
              <span><span className="block text-sm font-medium">{l}</span><span className="text-[11px] text-gray-500">{d}</span></span>
              <input type="radio" checked={schedule === v} onChange={() => setSchedule(v)} />
            </label>
          ))}
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold">Add date and time</h4>
          <div className="space-y-3">
            {list.map((s, i) => (
              <div key={i} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
                <label className="col-span-2 block sm:col-span-1"><span className="label">Start date *</span><input type="date" className="input" value={s.date} onChange={(e) => upd(i, 'date', e.target.value)} /></label>
                <label className="block"><span className="label">Start time *</span><input type="time" className="input" value={s.start_time} onChange={(e) => upd(i, 'start_time', e.target.value)} /></label>
                <label className="block"><span className="label">End time</span><input type="time" className="input" value={s.end_time} onChange={(e) => upd(i, 'end_time', e.target.value)} /></label>
                {schedule === 'recurring' && editing && (
                  <button type="button" aria-label="Remove date" disabled={list.length === 1} onClick={() => setSlots((x) => x.filter((_, j) => j !== i))} className="mb-1 grid h-9 w-9 place-items-center rounded-md text-red-500 hover:bg-red-50 disabled:opacity-30"><Trash /></button>
                )}
                {s.end_time && s.start_time && s.end_time <= s.start_time && <p className="col-span-full text-xs text-red-500">End time must be after start time.</p>}
              </div>
            ))}
          </div>
          {schedule === 'recurring' && editing && (
            <button type="button" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent" onClick={() => setSlots((x) => [...x, { ...x[x.length - 1], date: '' }])}><Plus size={18} /> Add another date</button>
          )}
        </div>
        <div className="space-y-4">
          <h4 className="text-sm font-semibold">Venue Details</h4>
          <label className="block"><span className="label">Venue Name *</span><input className="input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Mahajati Sadan" /></label>
          <label className="block"><span className="label">Address *</span><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. 138, Chittaranjan Ave" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">City *</span>
              <select className="input" value={city} onChange={(e) => setCity(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Select city</option>
                {meta?.cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block"><span className="label">PIN Code</span><input className="input" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></label>
            <label className="block"><span className="label">Latitude <span className="font-normal text-gray-400">(optional)</span></span><input className="input" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value.replace(/[^\d.-]/g, ''))} placeholder="22.5794" /></label>
            <label className="block"><span className="label">Longitude <span className="font-normal text-gray-400">(optional)</span></span><input className="input" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value.replace(/[^\d.-]/g, ''))} placeholder="88.3597" /></label>
          </div>
          <label className="block"><span className="label">Languages</span><input className="input" value={langs} onChange={(e) => setLangs(e.target.value)} placeholder="e.g. Bengali, Hindi" /></label>
          {mapQuery && (
            <div>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`} target="_blank" rel="noreferrer" className="mb-2 inline-flex items-center gap-1 text-xs text-accent hover:underline"><GeoAlt /> View on map →</a>
              {!editing && (
                <iframe title="Venue location" className="h-64 w-full rounded-lg border border-gray-200" loading="lazy" src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`} />
              )}
            </div>
          )}
        </div>
      </fieldset>
      {footer({ valid, save })}
    </div>
  )
}

/* ---------------- Step 4: Seat map & tickets ---------------- */
type TTForm = {
  id?: number; name: string; seats_label: string; price: string; quantity: string; eb_price: string; eb_quantity: string; eb_start: string; eb_end: string
}
const EMPTY_TT: TTForm = { name: '', seats_label: '', price: '', quantity: '', eb_price: '', eb_quantity: '', eb_start: '', eb_end: '' }

export function TicketTypeModal({ open, onClose, eventId, initial, isFree, onSaved }: { open: boolean; onClose: () => void; eventId: number; initial: OrgTicketType | null; isFree: boolean; onSaved: () => void }) {
  const [f, setF] = useState<TTForm>(EMPTY_TT)
  const [busy, setBusy] = useState(false)
  const [showEb, setShowEb] = useState(false)
  const toast = useToast()
  useEffect(() => {
    if (!open) return
    setF(initial ? {
      id: initial.id, name: initial.name, seats_label: initial.seats_label, price: String(Number(initial.price)), quantity: String(initial.quantity),
      eb_price: initial.eb_price ? String(Number(initial.eb_price)) : '', eb_quantity: initial.eb_quantity ? String(initial.eb_quantity) : '',
      eb_start: initial.eb_start || '', eb_end: initial.eb_end || '',
    } : EMPTY_TT)
    setShowEb(!!initial?.eb_price)
  }, [open, initial])
  const set = (k: keyof TTForm, v: string) => setF((x) => ({ ...x, [k]: v }))
  const ebOk = !showEb || !f.eb_price || (f.eb_start && f.eb_end && f.eb_end >= f.eb_start && Number(f.eb_price) <= Number(f.price || 0))
  const valid = f.name.trim() && Number(f.quantity) > 0 && (isFree || f.price !== '') && ebOk
  const submit = async () => {
    setBusy(true)
    const body = {
      name: f.name.trim(), seats_label: f.seats_label, price: isFree ? '0' : String(Number(f.price || 0)), quantity: Number(f.quantity),
      eb_price: showEb && f.eb_price ? String(Number(f.eb_price)) : null, eb_quantity: showEb ? Number(f.eb_quantity || 0) : 0,
      eb_start: showEb && f.eb_start ? f.eb_start : null, eb_end: showEb && f.eb_end ? f.eb_end : null,
    }
    try {
      if (f.id) await api(`/org/ticket-types/${f.id}`, { method: 'PATCH', body })
      else await api(`/org/events/${eventId}/tickets`, { body })
      toast(f.id ? 'Ticket updated' : 'Ticket added')
      onSaved()
      onClose()
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={f.id ? 'Edit ticket' : 'Add ticket type'} className="max-w-lg">
      <div className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="label">Ticket name *</span><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. VIP" /></label>
          <label className="block"><span className="label">Seats / rows</span><input className="input" value={f.seats_label} onChange={(e) => set('seats_label', e.target.value)} placeholder="e.g. A-E" /></label>
          <label className="block"><span className="label">Price (₹) *</span><input className="input" inputMode="decimal" disabled={isFree} value={isFree ? '0' : f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} /></label>
          <label className="block"><span className="label">Quantity *</span><input className="input" inputMode="numeric" value={f.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} /></label>
        </div>
        {!isFree && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showEb} onChange={(e) => setShowEb(e.target.checked)} /> Offer an early-bird price</label>
        )}
        {showEb && !isFree && (
          <div className="grid gap-4 rounded-lg bg-tint p-4 sm:grid-cols-2">
            <label className="block"><span className="label">EB price (₹)</span><input className="input" inputMode="decimal" value={f.eb_price} onChange={(e) => set('eb_price', e.target.value.replace(/[^\d.]/g, ''))} /></label>
            <label className="block"><span className="label">EB quantity</span><input className="input" inputMode="numeric" value={f.eb_quantity} onChange={(e) => set('eb_quantity', e.target.value.replace(/\D/g, ''))} /></label>
            <label className="block"><span className="label">EB start</span><input type="date" className="input" value={f.eb_start} onChange={(e) => set('eb_start', e.target.value)} /></label>
            <label className="block"><span className="label">EB end</span><input type="date" className="input" value={f.eb_end} onChange={(e) => set('eb_end', e.target.value)} /></label>
            {!ebOk && <p className="col-span-full text-xs text-red-500">Early-bird needs a start/end date and a price not above the regular price.</p>}
          </div>
        )}
        <button className="btn-accent w-full" disabled={!valid || busy} onClick={submit}>{busy ? <Spinner className="h-4 w-4" /> : f.id ? 'Save changes' : 'Add ticket'}</button>
      </div>
    </Modal>
  )
}

export function StepTickets({ ev, onSaved, footer, editing = true }: StepProps) {
  const [seatMap, setSeatMap] = useState<File | null>(null)
  const [isFree, setIsFree] = useState(ev?.is_free || false)
  const [modal, setModal] = useState<{ open: boolean; tt: OrgTicketType | null }>({ open: false, tt: null })
  const toast = useToast()
  const seatUrl = useMemo(() => (seatMap ? URL.createObjectURL(seatMap) : ev?.seat_map || ''), [seatMap, ev?.seat_map])
  const reload = async () => { if (ev) onSaved(await api<OrgEvent>(`/org/events/${ev.id}`)) }
  const remove = async (tt: OrgTicketType) => {
    if (!confirm(`Delete ticket “${tt.name}”?`)) return
    try { await api(`/org/ticket-types/${tt.id}`, { method: 'DELETE' }); toast('Ticket removed'); reload() } catch (e) { toast((e as Error).message, 'error') }
  }
  const save = async () => {
    if (!ev) throw new Error('Save event details first.')
    const r = await saveEvent(ev, { is_free: isFree, ...(seatMap ? { seat_map: seatMap } : {}) })
    setSeatMap(null)
    onSaved(r)
    return r
  }
  const types = ev?.ticket_types || []
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-8">
        <div>
          <h4 className="mb-3 text-sm font-semibold">Seat Map configuration</h4>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <ImageDrop label="Seat map image (optional)" value={seatUrl} onFile={setSeatMap} />
            <p className="self-center rounded-lg bg-tint p-4 text-xs text-gray-600">Upload an image of your event seat map as per your ticket categories. JPG or PNG up to 8 MB recommended.</p>
          </div>
        </div>
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-sm font-semibold">Ticket Type</h4>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} /> This is a free event (registration only)</label>
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500"><tr>{['Name', 'Seats', 'Price', 'Qty', 'Early bird', 'Sold', ''].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {types.map((t) => (
                  <tr key={t.id} className="border-t border-gray-100">
                    <td className="px-4 py-3 font-medium">{t.name}</td>
                    <td className="px-4 py-3 text-gray-500">{t.seats_label || '—'}</td>
                    <td className="px-4 py-3">{Number(t.price) ? inr(t.price) : 'Free'}</td>
                    <td className="px-4 py-3">{t.quantity}</td>
                    <td className="px-4 py-3 text-xs text-gray-500">{t.eb_price ? `${inr(t.eb_price)} × ${t.eb_quantity}` : '—'}</td>
                    <td className="px-4 py-3">{t.sold}</td>
                    <td className="px-4 py-3 text-right">
                      {editing && (
                        <span className="inline-flex gap-1">
                          <button type="button" aria-label="Edit ticket" className="rounded p-1.5 text-accent hover:bg-tint" onClick={() => setModal({ open: true, tt: t })}><PencilFill size={12} /></button>
                          <button type="button" aria-label="Delete ticket" className="rounded p-1.5 text-red-500 hover:bg-red-50" onClick={() => remove(t)}><Trash size={13} /></button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {!types.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-gray-400">Add at least one ticket type.</td></tr>}
              </tbody>
            </table>
          </div>
          {editing && ev && <button type="button" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent" onClick={() => setModal({ open: true, tt: null })}><Plus size={18} /> Add ticket type</button>}
        </div>
      </fieldset>
      {ev && <TicketTypeModal open={modal.open} initial={modal.tt} eventId={ev.id} isFree={isFree} onClose={() => setModal({ open: false, tt: null })} onSaved={reload} />}
      {footer({ valid: !!ev && types.length > 0, save })}
    </div>
  )
}

/* ---------------- Step 5: Features ---------------- */
export function StepFeatures({ ev, onSaved, footer, editing = true }: StepProps) {
  const [minAge, setMinAge] = useState(ev?.min_age ?? 0)
  const [hours, setHours] = useState(Math.floor((ev?.duration_minutes ?? 120) / 60))
  const [mins, setMins] = useState((ev?.duration_minutes ?? 120) % 60)
  const [pet, setPet] = useState(ev?.pet_friendly ?? false)
  const [idReq, setIdReq] = useState(ev?.id_required ?? false)
  const [dress, setDress] = useState(ev?.dress_code || '')
  const [setting, setSetting] = useState(ev?.setting || 'indoor')
  const [kids, setKids] = useState(ev?.kids_allowed ?? true)
  const [goal, setGoal] = useState(ev?.goal_seats ? String(ev.goal_seats) : '')
  const total = hours * 60 + mins
  const save = async () => {
    const r = await saveEvent(ev, { min_age: minAge, duration_minutes: total, pet_friendly: pet, id_required: idReq, dress_code: dress, setting, kids_allowed: kids, goal_seats: Number(goal || 0) })
    onSaved(r)
    return r
  }
  const row = (label: string, control: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 py-4 text-sm">
      <span className="text-gray-700">{label}</span>{control}
    </div>
  )
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="label">Minimum Age Limit</span>
            <div className="flex items-center gap-3">
              <select className="input" value={minAge} onChange={(e) => setMinAge(Number(e.target.value))}>
                {[0, 3, 5, 8, 10, 12, 14, 16, 18, 21].map((a) => <option key={a} value={a}>{a === 0 ? 'All ages' : a}</option>)}
              </select>
              <span className="whitespace-nowrap text-xs text-gray-500">& above</span>
            </div>
          </label>
          <div>
            <span className="label">Duration</span>
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <input className="input w-20 text-center" inputMode="numeric" value={hours} onChange={(e) => setHours(Math.min(240, Number(e.target.value.replace(/\D/g, '') || 0)))} /> Hours
              <input className="input w-20 text-center" inputMode="numeric" value={mins} onChange={(e) => setMins(Math.min(59, Number(e.target.value.replace(/\D/g, '') || 0)))} /> Minutes
            </div>
            <span className="mt-2 inline-block rounded-md bg-tint px-3 py-1 text-[11px] text-accent">Duration : {fmtDuration(total)}</span>
          </div>
        </div>
        <div>
          <h4 className="text-sm font-semibold">Event Guide</h4>
          <p className="text-xs text-gray-500">Provide attendees with valuable information and address their questions</p>
          {row('Is your event pet-friendly?', (
            <span className="flex gap-4 text-xs">{[true, false].map((v) => <label key={String(v)} className="flex items-center gap-1.5"><input type="radio" checked={pet === v} onChange={() => setPet(v)} />{v ? 'Yes' : 'No'}</label>)}</span>
          ))}
          {row('Is ID required for entry?', (
            <select className="input w-40" value={idReq ? 'yes' : 'no'} onChange={(e) => setIdReq(e.target.value === 'yes')}><option value="yes">Yes</option><option value="no">No</option></select>
          ))}
          {row('Allowed dress code:', <input className="input w-48" placeholder="e.g. Smart casuals only" value={dress} onChange={(e) => setDress(e.target.value)} />)}
          {row('Is venue indoor or outdoor?', (
            <select className="input w-40" value={setting} onChange={(e) => setSetting(e.target.value as OrgEvent['setting'])}><option value="indoor">Indoor</option><option value="outdoor">Outdoor</option><option value="online">Online</option></select>
          ))}
          {row('Are kids allowed?', (
            <span className="flex gap-4 text-xs">{[true, false].map((v) => <label key={String(v)} className="flex items-center gap-1.5"><input type="radio" checked={kids === v} onChange={() => setKids(v)} />{v ? 'Yes' : 'No'}</label>)}</span>
          ))}
          {row('Event goal (seats)', <input className="input w-40" inputMode="numeric" placeholder="Optional" value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ''))} />)}
        </div>
      </fieldset>
      {footer({ valid: !!ev && total > 0, save })}
    </div>
  )
}

/* ---------------- Step 6: Contact ---------------- */
export function StepContact({ ev, onSaved, footer, editing = true }: StepProps) {
  const [name, setName] = useState(ev?.contact_name || '')
  const [email, setEmail] = useState(ev?.contact_email || '')
  const [phone, setPhone] = useState(ev?.contact_phone || '')
  const valid = !!ev && name.trim().length > 1 && (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || /^\d{10}$/.test(phone)) && (!email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) && (!phone || /^\d{10}$/.test(phone))
  const save = async () => {
    const r = await saveEvent(ev, { contact_name: name.trim(), contact_email: email.trim(), contact_phone: phone })
    onSaved(r)
    return r
  }
  return (
    <div>
      <fieldset disabled={!editing}>
        <h4 className="text-sm font-semibold">Contact Person</h4>
        <p className="mb-4 text-xs text-gray-500">Please add a contact for event enquiries.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block"><span className="label">Name *</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" /></label>
          <label className="block"><span className="label">Email</span><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" /></label>
          <label className="block"><span className="label">Mobile</span><input className="input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="Mobile" /></label>
        </div>
      </fieldset>
      {footer({ valid, save })}
    </div>
  )
}
