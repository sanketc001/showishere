import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowCounterclockwise, BoxArrowUpRight, ChevronDown, ChevronUp, CloudArrowUp, FileEarmarkCode, GeoAlt, PencilFill, Plus,
  PlusLg, Search, Trash, XLg,
} from 'react-bootstrap-icons'
import { isSeatPlan, SeatMapDates, type DatedSeatMap, type SeatPlan } from '../../../components/SeatMapView'
import { Avatar, Modal, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useMeta } from '../../../lib/city'
import { asset, dateShort, inr, time12 } from '../../../lib/format'
import { useToast } from '../../../lib/toast'
import type { Artist, AttendeeFormField, FormFieldType, GuideQuestion } from '../../../lib/types'
import { useOrgProfile } from '../shared'
import { FREE_PACKAGE_LIMIT, isFreePackage, type OrgEvent, type OrgSlot, type OrgTicketType } from '../types'
import { PackageChooser, type PackageKind } from './Packages'
import SeatEditor, { type SeatTicketCategory } from './SeatEditor'

export type FooterArgs = { valid: boolean; save: () => Promise<OrgEvent>; dirty?: boolean }
export type StepProps = {
  ev: OrgEvent | null
  onSaved: (ev: OrgEvent) => void
  footer: (a: FooterArgs) => ReactNode
  editing?: boolean
  /** Live event: only title, description, artists, banner, min age, event guide and contact stay editable. */
  live?: boolean
}

export const TITLE_MAX = 50
export const MAX_LANGS = 3
const DESC_MAX = 3000
const BIO_MAX = 200
const FALLBACK_LANGS = ['Bengali', 'Hindi', 'English', 'Urdu', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Bhojpuri', 'Kannada',
  'Maithili', 'Malayalam', 'Odia', 'Punjabi', 'Nepali', 'Assamese', 'Sanskrit', 'Regional', 'Multilingual']
const FALLBACK_ROLES = ['Actor', 'Artist', 'Athlete', 'Author', 'Band', 'Choreographer', 'Coach', 'Comedian', 'Director', 'DJ',
  'Elocutionist', 'Exhibitor', 'Expert', 'Filmmaker', 'Guest', 'Guide', 'Instructor', 'Mentor', 'Musician', 'Performer', 'Poet',
  'RJ', 'Singer', 'Speaker', 'Trainer', 'Writer']

export function StepTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6 text-center">
      <h2 className="text-2xl font-semibold text-gray-900">{title}</h2>
      {sub && <p className="mt-1 text-xs text-gray-500">{sub}</p>}
    </div>
  )
}

function Req() { return <span className="text-red-500">*</span> }
function Counter({ n, max }: { n: number; max: number }) {
  return <span className={clsx('mt-1 block text-right text-[11px]', n > max ? 'text-red-500' : 'text-gray-400')}>{n} / {max}</span>
}

function toForm(obj: Record<string, unknown>) {
  const fd = new FormData()
  Object.entries(obj).forEach(([k, v]) => {
    if (v === undefined) return
    if (v instanceof File) fd.append(k, v)
    else if (v === null) fd.append(k, '')
    else if (Array.isArray(v) || typeof v === 'object') fd.append(k, JSON.stringify(v))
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

/* ---------- date helpers ---------- */
const pad = (n: number) => String(n).padStart(2, '0')
export function isoToLocalInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const localInputToIso = (v: string) => (v ? new Date(v).toISOString() : null)
export function addDays(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number)
  const x = new Date(y, m - 1, d + n)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
/** Duration = end time − start time. The dates don't count (18–19 Dec, 16:00 → 19:00 is 3 hours). */
export function timeDiff(start: string, end: string) {
  if (!start || !end) return 0
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  return m(end) - m(start)
}
export function durationLabel(mins: number) {
  if (mins <= 0) return '—'
  return `${Math.floor(mins / 60)} Hours ${mins % 60} Minutes`
}
export function slotLabel(s: { date: string; start_time: string; end_time: string | null; end_date?: string | null }) {
  const end = s.end_time ? ` to ${time12(s.end_time)}` : ''
  const endDate = s.end_date && s.end_date !== s.date ? ` – ${dateShort(s.end_date)}` : ''
  return `${dateShort(s.date)}${endDate} · ${time12(s.start_time)}${end}`
}
export function fmtDT(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ImageDrop({ label, value, onFile, aspect = 'aspect-video', required, hint, disabled }: {
  label: string; value: string; onFile: (f: File) => void; aspect?: string; required?: boolean; hint?: ReactNode; disabled?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const pick = (f?: File | null) => {
    if (!f || disabled) return
    if (!f.type.startsWith('image/')) return toast('Please choose an image file.', 'error')
    if (f.size > 8 * 1024 * 1024) return toast('Image must be under 8 MB.', 'error')
    onFile(f)
  }
  return (
    <div>
      <span className="label">{label} {required && <Req />}</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => ref.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]) }}
        className={clsx('group relative flex w-full items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 text-gray-400 transition hover:border-accent disabled:cursor-default disabled:hover:border-gray-300', aspect)}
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
      {hint && <p className="mt-1.5 text-[11px] leading-snug text-gray-500">{hint}</p>}
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

/* ---------------- Step 1: Event details ---------------- */
export function StepDetails({ ev, onSaved, footer, editing = true, live = false }: StepProps) {
  const { data: meta } = useMeta()
  const [title, setTitle] = useState(ev?.title || '')
  const [category, setCategory] = useState<number | null>(ev?.category_id ?? null)
  const [sub, setSub] = useState<number | null>(ev?.subcategory_id ?? null)
  const [type, setType] = useState(ev?.event_type || '')
  const [langs, setLangs] = useState<string[]>(() => (ev?.languages || '').split(',').map((l) => l.trim()).filter(Boolean).slice(0, MAX_LANGS))
  // Event format is mandatory: a new event starts with neither option picked.
  const [format, setFormat] = useState<'' | 'live' | 'virtual'>(ev?.event_format || '')
  const [desc, setDesc] = useState(ev?.description || '')
  const [banner, setBanner] = useState<File | null>(null)
  const [thumb, setThumb] = useState<File | null>(null)
  const bannerUrl = useMemo(() => (banner ? URL.createObjectURL(banner) : ev?.banner || ''), [banner, ev?.banner])
  const thumbUrl = useMemo(() => (thumb ? URL.createObjectURL(thumb) : ev?.thumbnail_image || ''), [thumb, ev?.thumbnail_image])
  const cat = meta?.categories.find((c) => c.id === category)
  const subObj = cat?.subcategories.find((s) => s.id === sub)
  const types = subObj?.types || []
  const allLangs = meta?.event_languages || FALLBACK_LANGS
  const locked = !editing || live
  const valid = title.trim().length > 1 && title.trim().length <= TITLE_MAX && !!category && !!sub && (!types.length || !!type) &&
    langs.length > 0 && !!format && !!bannerUrl && desc.trim().length > 0 && desc.length <= DESC_MAX
  const save = async () => {
    const files = { ...(banner ? { banner } : {}), ...(thumb ? { thumbnail: thumb } : {}) }
    const r = await saveEvent(ev, live
      ? { title: title.trim(), description: desc, ...files }
      : { title: title.trim(), category, subcategory: sub, event_type: type, languages: langs.join(', '), ...(format ? { event_format: format } : {}), description: desc, ...files })
    setBanner(null); setThumb(null)
    onSaved(r)
    return r
  }
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-6">
        <label className="block"><span className="label">Event Title <Req /></span>
          <input className="input" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value.slice(0, TITLE_MAX))} placeholder="Enter event title" />
          <Counter n={title.length} max={TITLE_MAX} />
        </label>
        <fieldset disabled={locked} className="space-y-6">
          <div>
            <span className="label">Event Category <Req /></span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {meta?.categories.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => { setCategory(c.id); if (category !== c.id) { setSub(null); setType('') } }}
                  className={clsx('flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border bg-white p-3 text-xs text-gray-700 transition', category === c.id ? 'border-accent bg-tint font-medium text-accent ring-2 ring-accent/20' : 'border-gray-200 hover:border-accent/50')}
                >
                  <img src={asset(`categories/${c.icon}.png`)} alt="" className="h-10 w-10 object-contain" />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Event Sub-Category <Req /></span>
              <select className="input" value={sub ?? ''} onChange={(e) => { setSub(e.target.value ? Number(e.target.value) : null); setType('') }} disabled={!cat || locked}>
                <option value="">{cat ? 'Select sub-category' : 'Choose a category first'}</option>
                {cat?.subcategories.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="block"><span className="label">Event Type {types.length > 0 && <Req />}</span>
              <select className="input" value={type} onChange={(e) => setType(e.target.value)} disabled={!subObj || locked}>
                <option value="">{subObj ? (types.length ? 'Select event type' : 'No types for this sub-category') : 'First select a sub-category'}</option>
                {types.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
                {type && !types.some((t) => t.name === type) && <option value={type}>{type}</option>}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="label">Event Language <Req /> <span className="font-normal text-gray-400">(up to {MAX_LANGS})</span></span>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {langs.map((l) => (
                  <span key={l} className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-tint px-2 py-0.5 text-xs text-accent">
                    {l}
                    {!locked && <button type="button" aria-label={`Remove ${l}`} onClick={() => setLangs((x) => x.filter((y) => y !== l))}><XLg size={8} /></button>}
                  </span>
                ))}
              </div>
              <select className="input" value="" disabled={locked || langs.length >= MAX_LANGS} onChange={(e) => e.target.value && setLangs((x) => [...x, e.target.value].slice(0, MAX_LANGS))}>
                <option value="">{langs.length >= MAX_LANGS ? `${MAX_LANGS} languages selected` : 'Select language'}</option>
                {allLangs.filter((l) => !langs.includes(l)).map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <span className="label">Event Format <Req /></span>
              <div className="flex gap-6 pt-2 text-sm">
                {([['live', 'Live Event'], ['virtual', 'Virtual Event']] as const).map(([v, l]) => (
                  <label key={v} className="flex items-center gap-2"><input type="radio" checked={format === v} onChange={() => setFormat(v)} /> {l}</label>
                ))}
              </div>
            </div>
          </div>
        </fieldset>
        <label className="block"><span className="label">Full Description <Req /></span>
          <textarea className="input min-h-36" maxLength={DESC_MAX} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Describe your event…" />
          <Counter n={desc.length} max={DESC_MAX} />
        </label>
        <div>
          <h4 className="mb-3 text-sm font-semibold">Event banner</h4>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <ImageDrop label="Upload Banner Image" required value={bannerUrl} onFile={setBanner} disabled={!editing}
              hint={<>Ratio <b>16:9</b> (e.g. 1600 × 900 px). Shown at the top of the event details page.</>} />
            <ImageDrop label="Upload Event Thumbnail" value={thumbUrl} onFile={setThumb} aspect="aspect-[3/4]" disabled={!editing}
              hint={<>Ratio <b>3:4</b> (e.g. 900 × 1200 px). Used on the home page live-event ticket and event cards. Falls back to the banner.</>} />
          </div>
        </div>
      </fieldset>
      {footer({ valid, save })}
    </div>
  )
}

/* ---------------- Step 2: Artists & hashtags ---------------- */
function ArtistModal({ open, onClose, onCreated, initialName }: { open: boolean; onClose: () => void; onCreated: (a: Artist) => void; initialName: string }) {
  const { data: meta } = useMeta()
  const roles = meta?.artist_roles || FALLBACK_ROLES
  const [name, setName] = useState('')
  const [role, setRole] = useState('Artist')
  const [bio, setBio] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : ''), [photo])
  useEffect(() => { if (open) { setName(initialName); setRole('Artist'); setBio(''); setPhoto(null) } }, [open, initialName])
  const submit = async () => {
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('name', name.trim())
      fd.append('role', role)
      fd.append('bio', bio.trim())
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
            {photoUrl ? <Avatar src={photoUrl} name={name} size={80} /> : <span className="grid h-20 w-20 place-items-center rounded-full bg-indigo-100 text-3xl font-semibold text-indigo-600">?</span>}
            <span className="mt-2 block">Upload photo</span>
            <input type="file" accept="image/*" hidden onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
          </label>
        </div>
        <label className="block"><span className="label">Name <Req /></span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block"><span className="label">Role</span>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">Bio</span>
          <textarea className="input min-h-24" maxLength={BIO_MAX} value={bio} onChange={(e) => setBio(e.target.value.slice(0, BIO_MAX))} />
          <Counter n={bio.length} max={BIO_MAX} />
        </label>
        <button className="btn-accent w-full" disabled={!name.trim() || busy} onClick={submit}>{busy ? <Spinner className="h-4 w-4" /> : 'Add Artist'}</button>
      </div>
    </Modal>
  )
}

export function ArtistPopup({ artist, onClose }: { artist: Artist | null; onClose: () => void }) {
  return (
    <Modal open={!!artist} onClose={onClose} className="max-w-sm">
      {artist && (
        <div className="p-8 text-center">
          <Avatar src={artist.photo} name={artist.name} size={96} className="mx-auto" />
          <h3 className="mt-4 text-lg font-semibold">{artist.name}</h3>
          <p className="text-sm text-gray-500">{artist.role}</p>
          {artist.bio && <p className="mt-4 text-sm leading-relaxed text-gray-700">{artist.bio}</p>}
        </div>
      )}
    </Modal>
  )
}

function suggestTags(parts: (string | undefined)[]) {
  const out: string[] = []
  parts.forEach((p) => {
    const t = (p || '').replace(/&/g, 'and').replace(/[^A-Za-z0-9]/g, '').slice(0, 30).toLowerCase()
    if (t && !out.includes(t)) out.push(t)
  })
  return out.slice(0, 5)
}

export function StepArtists({ ev, onSaved, footer, editing = true, live = false }: StepProps) {
  const { data: meta } = useMeta()
  const { data: profile } = useOrgProfile()
  const [selected, setSelected] = useState<Artist[]>(ev?.artists || [])
  const [tags, setTags] = useState<string[]>(() => { const t = [...(ev?.hashtags || [])]; while (t.length < 5) t.push(''); return t.slice(0, 5) })
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [modal, setModal] = useState(false)
  const [view, setView] = useState<Artist | null>(null)
  const { data: results = [], isFetching } = useQuery({
    queryKey: ['org', 'artists', q],
    queryFn: () => api<Artist[]>(`/org/artists?q=${encodeURIComponent(q)}`),
    enabled: open,
  })
  const cat = meta?.categories.find((c) => c.id === ev?.category_id)
  const sub = cat?.subcategories.find((s) => s.id === ev?.subcategory_id)
  const suggestions = suggestTags([cat?.name, sub?.name, (ev?.languages || '').split(',')[0]?.trim(), ev?.event_type, profile?.name])
  const sugKey = suggestions.join('|')
  const autofill = (force = false) => setTags((cur) => {
    if (!force && cur.some((t) => t)) return cur
    const t = [...suggestions]; while (t.length < 5) t.push(''); return t
  })
  // Auto-generate once meta/profile data arrives, unless the organizer already has hashtags.
  useEffect(() => { if (editing && !live && sugKey) autofill() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugKey])
  const add = (a: Artist) => { if (!selected.some((s) => s.id === a.id)) setSelected((s) => [...s, a]); setQ(''); setOpen(false) }
  const cleanTags = tags.map((t) => t.trim()).filter(Boolean)
  const save = async () => {
    if (!ev) throw new Error('Save event details first.')
    const r1 = await api<OrgEvent>(`/org/events/${ev.id}/artists`, { method: 'PUT', body: { ids: selected.map((a) => a.id) } })
    const r = live ? r1 : await saveEvent(ev, { hashtags: cleanTags })
    onSaved(r)
    return r
  }
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-8">
        <div>
          <span className="label">Search & Add Artist/Performer <span className="font-normal text-gray-400">(optional)</span></span>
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
                <button type="button" className="mx-auto block rounded-full" onClick={() => setView(a)} aria-label={`View ${a.name}`}>
                  <Avatar src={a.photo} name={a.name} size={64} className="mx-auto" />
                </button>
                {editing && (
                  <button type="button" aria-label={`Remove ${a.name}`} onClick={() => setSelected((s) => s.filter((x) => x.id !== a.id))} className="absolute right-1 top-0 grid h-5 w-5 place-items-center rounded-full bg-red-500 text-white"><XLg size={9} /></button>
                )}
                <p className="mt-1 line-clamp-1 text-[11px] font-medium">{a.name}</p>
                <p className="text-[10px] text-gray-400">{a.role}</p>
              </div>
            ))}
          </div>
        </div>
        <fieldset disabled={!editing || live}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Event Hashtag <Req /> <span className="font-normal text-gray-400">(up to 5)</span></h4>
            {editing && !live && suggestions.length > 0 && (
              <button type="button" className="inline-flex items-center gap-1 text-xs text-accent hover:underline" onClick={() => autofill(true)}><ArrowCounterclockwise size={11} /> Auto-generate</button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {tags.map((t, i) => (
              <input key={i} className="input text-center text-xs" placeholder={`#hashtag ${i + 1}`} value={t ? `#${t.replace(/^#/, '')}` : ''}
                onChange={(e) => setTags((x) => x.map((v, j) => (j === i ? e.target.value.replace(/[#\s]/g, '').slice(0, 30) : v)))} />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-gray-500">Generated from the category, sub-category, language, event type and organizer name – edit them freely. The first 3 show on the event page.</p>
        </fieldset>
      </fieldset>
      <ArtistModal open={modal} initialName={q} onClose={() => setModal(false)} onCreated={(a) => { add(a); setModal(false) }} />
      <ArtistPopup artist={view} onClose={() => setView(null)} />
      {footer({ valid: !!ev && (live || cleanTags.length > 0), save })}
    </div>
  )
}

/* ---------------- Step 3: Date & venue ---------------- */
type TimeRow = { start: string; end: string }
type DateRow = { date: string; times: TimeRow[] }
type SlotOut = { date: string; start_time: string; end_date?: string | null; end_time: string }
type Schedule = {
  single: { date: string; start: string; endDate: string; end: string }
  daily: { start: string; end: string; times: TimeRow[] }
  weekly: DateRow[]
}

function initSchedule(ev: OrgEvent | null): Schedule & { repeat: 'daily' | 'weekly' } {
  const slots = [...(ev?.slots || [])].sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time))
  const t5 = (t?: string | null) => (t || '').slice(0, 5)
  const first = slots[0]
  const byDate: DateRow[] = []
  slots.forEach((s) => {
    let row = byDate.find((r) => r.date === s.date)
    if (!row) { row = { date: s.date, times: [] }; byDate.push(row) }
    row.times.push({ start: t5(s.start_time), end: t5(s.end_time) })
  })
  return {
    single: { date: first?.date || '', start: t5(first?.start_time), endDate: first?.end_date || first?.date || '', end: t5(first?.end_time) },
    daily: { start: byDate[0]?.date || '', end: first?.end_date || byDate[byDate.length - 1]?.date || '', times: byDate[0]?.times.length ? byDate[0].times : [{ start: '', end: '' }] },
    weekly: byDate.length ? byDate : [{ date: '', times: [{ start: '', end: '' }] }],
    repeat: ev?.repeat_mode === 'weekly' ? 'weekly' : 'daily',
  }
}

function TimeRows({ rows, onChange, disabled }: { rows: TimeRow[]; onChange: (r: TimeRow[]) => void; disabled?: boolean }) {
  const upd = (i: number, k: keyof TimeRow, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
          <label className="block"><span className="label">Start time <Req /></span><input type="time" className="input" value={r.start} onChange={(e) => upd(i, 'start', e.target.value)} /></label>
          <label className="block"><span className="label">End time <Req /></span><input type="time" className="input" value={r.end} onChange={(e) => upd(i, 'end', e.target.value)} /></label>
          <button type="button" aria-label="Remove time" disabled={disabled || rows.length === 1} onClick={() => onChange(rows.filter((_, j) => j !== i))} className="mb-1 grid h-9 w-9 place-items-center rounded-md text-red-500 hover:bg-red-50 disabled:opacity-30"><Trash /></button>
          {r.start && r.end && r.end <= r.start && <p className="col-span-full -mt-1 text-xs text-red-500">End time must be after start time.</p>}
        </div>
      ))}
      {!disabled && (
        <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-accent" onClick={() => onChange([...rows, { start: '', end: '' }])}><Plus size={16} /> Add another time</button>
      )}
    </div>
  )
}

/**
 * Shows that get created:
 * - single event: 1 show = the start date + one time slot (the end date doesn't add shows)
 * - daily event: one show per time slot, all on the start date
 * - weekly event: every date × its time slots
 */
function buildSlots(schedule: 'single' | 'recurring', repeat: 'daily' | 'weekly', s: Schedule): SlotOut[] | null {
  const okTime = (t: TimeRow) => !!t.start && !!t.end && t.end > t.start
  if (schedule === 'single') {
    const x = s.single
    if (!x.date || !x.endDate || x.endDate < x.date || !okTime({ start: x.start, end: x.end })) return null
    return [{ date: x.date, start_time: x.start, end_date: x.endDate !== x.date ? x.endDate : null, end_time: x.end }]
  }
  if (repeat === 'daily') {
    const d = s.daily
    if (!d.start || !d.end || d.end < d.start || !d.times.every(okTime)) return null
    const out = d.times.map((t) => ({ date: d.start, start_time: t.start, end_date: d.end !== d.start ? d.end : null, end_time: t.end }))
    const keys = out.map((o) => o.start_time)
    return new Set(keys).size === keys.length ? out : null
  }
  const first = s.weekly[0]?.date
  if (!first || !s.weekly.every((r) => r.date && r.date >= first && r.date <= addDays(first, 6) && r.times.every(okTime))) return null
  const out: SlotOut[] = []
  s.weekly.forEach((r) => r.times.forEach((t) => out.push({ date: r.date, start_time: t.start, end_time: t.end })))
  const keys = out.map((o) => o.date + o.start_time)
  if (new Set(keys).size !== keys.length) return null
  return out
}

export function StepVenue({ ev, onSaved, footer, editing = true, live = false }: StepProps) {
  const { data: meta } = useMeta()
  const [init] = useState(() => initSchedule(ev))
  const [schedule, setSchedule] = useState<'single' | 'recurring'>(ev?.schedule_type || 'single')
  const [repeat, setRepeat] = useState<'daily' | 'weekly'>(init.repeat)
  const [single, setSingle] = useState(init.single)
  const [daily, setDaily] = useState(init.daily)
  const [weekly, setWeekly] = useState(init.weekly)
  const [venue, setVenue] = useState(ev?.venue_name || '')
  const [address, setAddress] = useState(ev?.address || '')
  const [city, setCity] = useState<number | ''>(ev?.city_id ?? '')
  const [pin, setPin] = useState(ev?.pincode || '')
  const [link, setLink] = useState(ev?.map_link || '')
  const locked = !editing || live
  const slots = buildSlots(schedule, repeat, { single, daily, weekly })
  const linkOk = !link || /^https?:\/\/\S+$/.test(link)
  const valid = !!ev && !!slots && slots.length > 0 && venue.trim().length > 1 && address.trim().length > 1 && !!city && linkOk
  const cityName = meta?.cities.find((c) => c.id === city)?.name || ''
  const mapQuery = [venue, address, cityName, pin].filter(Boolean).join(', ')
  const first = schedule === 'single' ? single : repeat === 'daily'
    ? { start: daily.times[0]?.start, end: daily.times[0]?.end }
    : { start: weekly[0]?.times[0]?.start, end: weekly[0]?.times[0]?.end }
  const mins = timeDiff(first.start || '', first.end || '')
  const save = async () => {
    if (!ev) throw new Error('Save event details first.')
    if (!slots) throw new Error('Please complete the date & time.')
    await api(`/org/events/${ev.id}/slots`, { method: 'PUT', body: { slots, schedule_type: schedule, repeat_mode: schedule === 'recurring' ? repeat : '' } })
    const r = await saveEvent(ev, { venue_name: venue.trim(), address: address.trim(), city: city || null, pincode: pin, map_link: link.trim() })
    onSaved(r)
    return r
  }
  const reset = () => { setVenue(''); setAddress(''); setCity(''); setPin(''); setLink('') }
  return (
    <div>
      <fieldset disabled={locked} className="space-y-8">
        <div className="grid gap-3 sm:grid-cols-2">
          {([['single', 'Single event', 'For events that happen only once'], ['recurring', 'Recurring event', 'For events that have repeating shows']] as const).map(([v, l, d]) => (
            <label key={v} className={clsx('flex cursor-pointer items-center justify-between rounded-lg border px-4 py-3', schedule === v ? 'border-accent bg-tint' : 'border-gray-200')}>
              <span><span className="block text-sm font-medium">{l}</span><span className="text-[11px] text-gray-500">{d}</span></span>
              <input type="radio" checked={schedule === v} onChange={() => setSchedule(v)} />
            </label>
          ))}
        </div>

        {schedule === 'recurring' && (
          <div>
            <h4 className="mb-2 text-sm font-semibold">Repeats</h4>
            <div className="grid grid-cols-2 rounded-lg bg-gray-100 p-1 text-sm">
              {(['daily', 'weekly'] as const).map((r) => (
                <button key={r} type="button" onClick={() => setRepeat(r)} className={clsx('rounded-md py-1.5', repeat === r ? 'bg-accent font-medium text-white' : 'text-gray-600')}>{r === 'daily' ? 'Daily' : 'Custom'}</button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-gray-500">
              {repeat === 'daily' ? 'One show per time slot below, on the start date.' : 'Pick up to 7 dates from the first date onwards; each date can have several time slots.'}
            </p>
          </div>
        )}

        <div>
          <h4 className="mb-3 text-sm font-semibold">Add date and time</h4>
          {schedule === 'single' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="label">Start date <Req /></span><input type="date" className="input" value={single.date} onChange={(e) => { const v = e.target.value; setSingle((s) => ({ ...s, date: v, endDate: !s.endDate || s.endDate < v ? v : s.endDate })) }} /></label>
              <label className="block"><span className="label">Start time <Req /></span><input type="time" className="input" value={single.start} onChange={(e) => { const v = e.target.value; setSingle((s) => ({ ...s, start: v })) }} /></label>
              <label className="block"><span className="label">End date <Req /></span><input type="date" className="input" min={single.date} value={single.endDate} onChange={(e) => { const v = e.target.value; setSingle((s) => ({ ...s, endDate: v })) }} /></label>
              <label className="block"><span className="label">End time <Req /></span><input type="time" className="input" value={single.end} onChange={(e) => { const v = e.target.value; setSingle((s) => ({ ...s, end: v })) }} /></label>
              {single.start && single.end && mins <= 0 && <p className="col-span-full text-xs text-red-500">End time must be after start time.</p>}
              {single.date && single.endDate && single.endDate !== single.date && (
                <p className="col-span-full text-[11px] text-gray-500">The duration is the end time minus the start time; the dates don't add to it. One show is created on the start date.</p>
              )}
            </div>
          )}
          {schedule === 'recurring' && repeat === 'daily' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="label">Start date <Req /></span><input type="date" className="input" value={daily.start} onChange={(e) => { const v = e.target.value; setDaily((d) => ({ ...d, start: v, end: !d.end || d.end < v ? v : d.end })) }} /></label>
                <label className="block"><span className="label">End date <Req /></span><input type="date" className="input" min={daily.start} value={daily.end} onChange={(e) => { const v = e.target.value; setDaily((d) => ({ ...d, end: v })) }} /></label>
              </div>
              <TimeRows rows={daily.times} onChange={(times) => setDaily((d) => ({ ...d, times }))} disabled={locked} />
            </div>
          )}
          {schedule === 'recurring' && repeat === 'weekly' && (
            <div className="space-y-5">
              {weekly.map((row, i) => {
                const firstDate = weekly[0].date
                const outOfRange = i > 0 && !!row.date && !!firstDate && (row.date < firstDate || row.date > addDays(firstDate, 6))
                return (
                  <div key={i} className="rounded-lg border border-gray-200 p-4">
                    <div className="mb-3 flex items-end gap-3">
                      <label className="block flex-1"><span className="label">{i === 0 ? 'First date' : 'Date'} <Req /></span>
                        <input type="date" className="input" value={row.date}
                          min={i === 0 || !firstDate ? undefined : firstDate} max={i === 0 || !firstDate ? undefined : addDays(firstDate, 6)}
                          onChange={(e) => { const v = e.target.value; setWeekly((w) => w.map((r, j) => (j === i ? { ...r, date: v } : r))) }} />
                      </label>
                      <button type="button" aria-label="Remove date" disabled={locked || weekly.length === 1} onClick={() => setWeekly((w) => w.filter((_, j) => j !== i))} className="mb-1 grid h-9 w-9 place-items-center rounded-md text-red-500 hover:bg-red-50 disabled:opacity-30"><Trash /></button>
                    </div>
                    {outOfRange && <p className="mb-2 text-xs text-red-500">Only the 7 days from the first date can be added.</p>}
                    <TimeRows rows={row.times} onChange={(times) => setWeekly((w) => w.map((r, j) => (j === i ? { ...r, times } : r)))} disabled={locked} />
                  </div>
                )
              })}
              {!locked && weekly.length < 7 && (
                <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-accent"
                  onClick={() => setWeekly((w) => { const last = w[w.length - 1]?.date; return [...w, { date: last ? addDays(last, 1) : '', times: [{ start: '', end: '' }] }] })}>
                  <Plus size={18} /> Add another date
                </button>
              )}
            </div>
          )}
          {mins > 0 && (
            <span className="mt-3 inline-block rounded-md bg-tint px-3 py-1 text-[11px] font-medium text-accent">
              Duration : {durationLabel(mins)}{schedule === 'recurring' ? ' (first time slot)' : ''}
            </span>
          )}
          {slots && (
            <p className="mt-2 text-[11px] text-gray-500" data-testid="shows-summary">
              {slots.length} show{slots.length > 1 ? 's' : ''} will be created: {slots.map((x) => `${dateShort(x.date)} ${time12(x.start_time)}`).join(', ')}
            </p>
          )}
        </div>

        <div className="space-y-4">
          <h4 className="text-sm font-semibold">Venue Details</h4>
          <label className="block"><span className="label">Venue Name <Req /></span><input className="input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Mahajati Sadan" /></label>
          <label className="block"><span className="label">Address <Req /></span><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. 138, Chittaranjan Ave" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">City <Req /></span>
              <select className="input" value={city} onChange={(e) => setCity(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Select city</option>
                {[...(meta?.cities || [])].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block"><span className="label">PIN Code</span><input className="input" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></label>
          </div>
          <label className="block"><span className="label">Google link <span className="font-normal text-gray-400">(optional)</span></span>
            <input className="input" value={link} onChange={(e) => setLink(e.target.value.trim())} placeholder="https://maps.app.goo.gl/…" />
            {!linkOk && <span className="mt-1 block text-xs text-red-500">Enter a full link starting with https://</span>}
          </label>
          {!locked && (
            <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-700 hover:text-accent"><ArrowCounterclockwise /> Reset Location</button>
          )}
          <div>
            <h4 className="mb-2 text-sm font-semibold text-gray-700">Location Map</h4>
            {mapQuery ? (
              <>
                <iframe title="Venue location" className="h-64 w-full rounded-xl border border-gray-200" loading="lazy" src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`} />
                <a href={link || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline"><GeoAlt /> Open in Google Maps →</a>
              </>
            ) : (
              <div className="grid h-64 place-items-center rounded-xl border border-gray-200 bg-gray-50 text-center">
                <div><GeoAlt className="mx-auto text-gray-400" size={22} /><p className="mt-2 font-semibold text-gray-700">Location Map</p><p className="text-xs text-gray-400">Enter Venue Name, City, or PIN above to load Google Maps</p></div>
              </div>
            )}
          </div>
        </div>
      </fieldset>
      {footer({ valid, save })}
    </div>
  )
}

/* ---------------- Step 4: Seat map & tickets ---------------- */
type TTForm = {
  id?: number; name: string; price: string; quantity: string; sale_start: string; sale_end: string
  eb_price: string; eb_quantity: string; eb_start: string; eb_end: string
}
const EMPTY_TT: TTForm = { name: '', price: '', quantity: '', sale_start: '', sale_end: '', eb_price: '', eb_quantity: '', eb_start: '', eb_end: '' }

export function TicketTypeModal({ open, onClose, eventId, slot, slots, initial, isFree, live = false, maxQty, onSaved }: {
  open: boolean; onClose: () => void; eventId: number; slot: OrgSlot | null; slots: OrgSlot[]; initial: OrgTicketType | null
  isFree: boolean; live?: boolean; onSaved: () => void
  /** Free package: at most this many registrations per ticket. */
  maxQty?: number
}) {
  const [f, setF] = useState<TTForm>(EMPTY_TT)
  const [busy, setBusy] = useState(false)
  const [showEb, setShowEb] = useState(false)
  const [copyAll, setCopyAll] = useState(false)
  const [target, setTarget] = useState<number | ''>('')
  const toast = useToast()
  useEffect(() => {
    if (!open) return
    setF(initial ? {
      id: initial.id, name: initial.name, price: String(Number(initial.price)), quantity: String(initial.quantity),
      sale_start: isoToLocalInput(initial.sale_start), sale_end: isoToLocalInput(initial.sale_end),
      eb_price: initial.eb_price ? String(Number(initial.eb_price)) : '', eb_quantity: initial.eb_quantity ? String(initial.eb_quantity) : '',
      eb_start: isoToLocalInput(initial.eb_start), eb_end: isoToLocalInput(initial.eb_end),
    } : EMPTY_TT)
    setShowEb(!!initial?.eb_price)
    setCopyAll(false)
    setTarget(slot?.id ?? (slots.length === 1 ? slots[0].id : ''))
  }, [open, initial, slot, slots])
  const set = (k: keyof TTForm, v: string) => setF((x) => ({ ...x, [k]: v }))
  const qty = Number(f.quantity || 0)
  const ebQty = Number(f.eb_quantity || 0)
  const frozen = live && !!f.id
  // Every field is mandatory. (An older ticket without sale dates on a live event can still change its quantity.)
  const needDates = !(frozen && !initial?.sale_start)
  const saleOk = !f.sale_start || !f.sale_end || f.sale_end > f.sale_start
  const datesOk = !needDates || (!!f.sale_start && !!f.sale_end)
  // The sale runs before the show: by the start of its date & time. "Same ticket for every date" is
  // copied to each date, so the first show limits it; a ticket already sold for every date, the last.
  const sorted = [...slots].sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time))
  const own = initial ? sorted.find((s) => s.id === initial.slot) : copyAll ? sorted[0] : sorted.find((s) => s.id === (target || slot?.id))
  const show = own ?? (initial && !initial.slot ? sorted[sorted.length - 1] : null)
  const showAt = show ? `${show.date}T${show.start_time.slice(0, 5)}` : ''
  const showText = show ? `${dateShort(show.date)}, ${time12(show.start_time)}` : ''
  const saleBeforeShow = !showAt || ((!f.sale_start || f.sale_start < showAt) && (!f.sale_end || f.sale_end <= showAt))
  const ebInSale = !f.eb_start || !f.eb_end || ((!f.sale_start || f.eb_start >= f.sale_start) && (!f.sale_end || f.eb_end <= f.sale_end))
  const ebOk = !showEb || isFree || (f.eb_price !== '' && !!f.eb_start && !!f.eb_end && f.eb_end > f.eb_start && Number(f.eb_price) <= Number(f.price || 0) && ebQty > 0 && ebQty <= qty && ebInSale)
  const minQty = initial?.sold ?? 0
  const needsTarget = !initial && !copyAll && slots.length > 1 && !target
  const overMax = !!maxQty && qty > maxQty
  const valid = !!f.name.trim() && qty > 0 && qty >= minQty && !overMax && (isFree || f.price !== '') && ebOk && saleOk && saleBeforeShow && datesOk && !needsTarget
  const missing = [!f.name.trim() && 'ticket name', !isFree && f.price === '' && 'price', !(qty > 0) && 'quantity', !datesOk && 'sale start and end'].filter(Boolean)
  const submit = async () => {
    setBusy(true)
    const eb = showEb && !isFree
    const body: Record<string, unknown> = {
      name: f.name.trim(), price: isFree ? '0' : String(Number(f.price || 0)), quantity: qty,
      sale_start: localInputToIso(f.sale_start), sale_end: localInputToIso(f.sale_end),
      eb_price: eb ? String(Number(f.eb_price)) : null, eb_quantity: eb ? ebQty : 0,
      eb_start: eb ? localInputToIso(f.eb_start) : null, eb_end: eb ? localInputToIso(f.eb_end) : null,
    }
    if (frozen) { delete body.name; delete body.price; delete body.sale_start }
    if (!f.id) { if (copyAll) body.copy_to_all = true; else body.slot = target || null }
    try {
      if (f.id) await api(`/org/ticket-types/${f.id}`, { method: 'PATCH', body })
      else await api(`/org/events/${eventId}/tickets`, { body })
      toast(f.id ? 'Ticket updated' : copyAll ? 'Ticket added to every date' : 'Ticket added')
      onSaved()
      onClose()
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={f.id ? 'Edit ticket' : 'Add ticket type'} className="max-w-lg">
      <div className="space-y-4 p-5">
        {!f.id && slots.length > 1 && !copyAll && (
          <label className="block"><span className="label">Date & time <Req /></span>
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Select date & time</option>
              {slots.map((s) => <option key={s.id} value={s.id}>{slotLabel(s)}</option>)}
            </select>
          </label>
        )}
        {frozen && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">This event is live – the ticket name and price can't be changed. You can change the quantity and add an early-bird offer.</p>}
        <label className="block"><span className="label">Ticket name <Req /></span><input className="input disabled:bg-gray-100" disabled={frozen} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. VIP" /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="label">Price (₹) <Req /></span><input className="input disabled:bg-gray-100" inputMode="decimal" disabled={isFree || frozen} value={isFree ? '0' : f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} /></label>
          <label className="block"><span className="label">Quantity <Req /></span><input className="input" inputMode="numeric" value={f.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} />
            {minQty > 0 && qty < minQty && <span className="mt-1 block text-xs text-red-500">Can't be lower than tickets sold ({minQty}).</span>}
            {overMax && <span className="mt-1 block text-xs text-red-500">The Free package allows up to {maxQty} registrations.</span>}
            {!!maxQty && !overMax && <span className="mt-1 block text-[11px] text-gray-500">Free package: up to {maxQty}.</span>}
          </label>
          <label className="block"><span className="label">Sale start {needDates && <Req />}</span><input type="datetime-local" className="input disabled:bg-gray-100" disabled={frozen} max={showAt || undefined} value={f.sale_start} onChange={(e) => set('sale_start', e.target.value)} /></label>
          <label className="block"><span className="label">Sale end {needDates && <Req />}</span><input type="datetime-local" className="input" max={showAt || undefined} value={f.sale_end} onChange={(e) => set('sale_end', e.target.value)} /></label>
          {!saleOk && <p className="col-span-full -mt-2 text-xs text-red-500">Sale end must be after the start.</p>}
          {!saleBeforeShow && <p className="col-span-full -mt-2 text-xs text-red-500">The ticket sale must start and end before the event ({showText}).</p>}
          {showAt && saleBeforeShow && <p className="col-span-full -mt-2 text-[11px] text-gray-500">Sale start and end must be before the event: {showText}.</p>}
        </div>
        {!isFree && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showEb} onChange={(e) => setShowEb(e.target.checked)} /> Offer an early-bird price</label>
        )}
        {showEb && !isFree && (
          <div className="grid gap-4 rounded-lg bg-tint p-4 sm:grid-cols-2">
            <label className="block"><span className="label">EB price (₹) <Req /></span><input className="input" inputMode="decimal" value={f.eb_price} onChange={(e) => set('eb_price', e.target.value.replace(/[^\d.]/g, ''))} /></label>
            <label className="block"><span className="label">EB quantity <Req /></span><input className="input" inputMode="numeric" value={f.eb_quantity} onChange={(e) => set('eb_quantity', e.target.value.replace(/\D/g, ''))} /></label>
            <label className="block"><span className="label">EB start <Req /></span><input type="datetime-local" className="input" min={f.sale_start || undefined} max={f.sale_end || undefined} value={f.eb_start} onChange={(e) => set('eb_start', e.target.value)} /></label>
            <label className="block"><span className="label">EB end <Req /></span><input type="datetime-local" className="input" min={f.sale_start || undefined} max={f.sale_end || undefined} value={f.eb_end} onChange={(e) => set('eb_end', e.target.value)} /></label>
            <p className="col-span-full text-[11px] text-gray-600">
              EB quantity is deducted from the total{qty ? ` – ${Math.max(0, qty - ebQty)} regular + ${ebQty} early-bird of ${qty}` : ''}. After the EB end or once EB tickets sell out, the regular price applies automatically.
            </p>
            {!ebInSale && <p className="col-span-full text-xs text-red-500">Early-bird sale start and end must be within the ticket sale start and end.</p>}
            {!ebOk && ebInSale && <p className="col-span-full text-xs text-red-500">Early-bird needs a price not above the regular price, a quantity within the total, and a start/end date & time.</p>}
          </div>
        )}
        {!f.id && slots.length > 1 && !maxQty && (
          <label className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-600">
            <span>Same ticket for this event <span className="block text-[11px] text-gray-400">Copies this ticket type to every date & time</span></span>
            <input type="checkbox" className="h-4 w-4" checked={copyAll} onChange={(e) => setCopyAll(e.target.checked)} />
          </label>
        )}
        {missing.length > 0 && <p className="text-xs text-gray-500">All fields are mandatory – fill in the {missing.join(', ')}.</p>}
        <button className="btn-accent w-full" disabled={!valid || busy} onClick={submit}>{busy ? <Spinner className="h-4 w-4" /> : f.id ? 'Save changes' : 'Add ticket'}</button>
      </div>
    </Modal>
  )
}

/** Ticket types grouped per date & time slot (tickets without a slot apply to every date). */
export function groupTickets(ev: OrgEvent) {
  const slots = [...ev.slots].sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time))
  const groups: { slot: OrgSlot | null; types: OrgTicketType[] }[] = slots.map((s) => ({ slot: s, types: ev.ticket_types.filter((t) => t.slot === s.id) }))
  const shared = ev.ticket_types.filter((t) => !t.slot)
  if (!shared.length && groups.length) return groups
  // Tickets without a slot are sold for every date, so empty per-date groups would only add noise.
  return [{ slot: null, types: shared }, ...groups.filter((g) => g.types.length)]
}

function SlotTickets({ title, collapsible, children }: { title: string; collapsible: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  if (!collapsible) return <>{children}</>
  return (
    <section className="rounded-lg border border-gray-200">
      <button type="button" className="flex w-full items-center justify-between bg-gray-50/70 px-4 py-3 text-left text-xs font-semibold text-gray-800" onClick={() => setOpen((o) => !o)}>
        {title}{open ? <ChevronUp /> : <ChevronDown />}
      </button>
      {open && <div className="p-3">{children}</div>}
    </section>
  )
}

export function StepTickets({ ev, onSaved, footer, editing = true }: StepProps) {
  const [seatMode, setSeatMode] = useState<'general' | 'select'>(ev?.seat_mode || 'general')
  const [editor, setEditor] = useState(false)
  const [mapIdx, setMapIdx] = useState(0)
  const [isFree, setIsFree] = useState(ev?.is_free || false)
  const [chooser, setChooser] = useState(false)
  const [modal, setModal] = useState<{ open: boolean; tt: OrgTicketType | null; slot: OrgSlot | null }>({ open: false, tt: null, slot: null })
  const toast = useToast()
  const jsonRef = useRef<HTMLInputElement>(null)
  const reload = async () => { if (ev) onSaved(await api<OrgEvent>(`/org/events/${ev.id}`)) }
  const remove = async (tt: OrgTicketType) => {
    if (!confirm(`Delete ticket “${tt.name}”?`)) return
    try { await api(`/org/ticket-types/${tt.id}`, { method: 'DELETE' }); toast('Ticket removed'); reload() } catch (e) { toast((e as Error).message, 'error') }
  }
  const save = async () => {
    if (!ev) throw new Error('Save event details first.')
    const r = await saveEvent(ev, { is_free: isFree, seat_mode: seatMode })
    onSaved(r)
    return r
  }
  /* A free event needs a package: ticking "free event" opens the (mandatory) package dialog. */
  const freePkg = isFree && isFreePackage(ev)
  const setFree = async (free: boolean, pkg: PackageKind | '' = '') => {
    if (!ev) return
    try {
      const mode = pkg === 'free' ? 'general' : seatMode
      const r = await saveEvent(ev, { is_free: free, package: free ? pkg : '', seat_mode: mode })
      onSaved(r)
      setIsFree(free)
      setSeatMode(mode)
      if (free) toast(pkg === 'free' ? 'Free package selected' : 'Premium package selected')
    } catch (e) { toast((e as Error).message, 'error') }
  }

  /* One seat map per date & time (a single event has one). Its categories are that date's ticket types. */
  const dates = ev ? [...ev.slots].sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time)) : []
  const ticketsFor = (s: OrgSlot) => (ev?.ticket_types || []).filter((t) => !t.slot || t.slot === s.id)
  const planOf = (s: OrgSlot): SeatPlan | null => {
    if (isSeatPlan(s.seat_map_layout)) return s.seat_map_layout
    return dates.length === 1 && isSeatPlan(ev?.seat_map_layout) ? (ev!.seat_map_layout as SeatPlan) : null
  }
  const maps: DatedSeatMap[] = dates.map((s) => ({
    key: s.id, label: slotLabel(s), plan: planOf(s),
    prices: Object.fromEntries(ticketsFor(s).map((t) => [t.name, String(Number(t.price))])),
  }))
  const idx = Math.min(mapIdx, Math.max(0, dates.length - 1))
  const cur = dates[idx] as OrgSlot | undefined
  const curPlan = cur ? planOf(cur) : null
  const curTickets = cur ? ticketsFor(cur) : []
  const categories: SeatTicketCategory[] = []
  curTickets.forEach((t) => {
    const c = categories.find((x) => x.name === t.name)
    if (c) c.quantity += t.quantity
    else categories.push({ name: t.name, price: Number(t.price), quantity: t.quantity })
  })
  const otherMaps = dates.filter((s) => s.id !== cur?.id && planOf(s)).map((s) => ({ label: slotLabel(s), plan: planOf(s)! }))
  const keepMap = async (slot: OrgSlot, plan: SeatPlan | null, message: string) => {
    try {
      onSaved(await api<OrgEvent>(`/org/slots/${slot.id}/seat-map`, { method: 'PUT', body: { layout: plan || {} } }))
      toast(message)
    } catch (e) { toast((e as Error).message, 'error') }
  }
  const pickJson = async (f?: File | null) => {
    if (!f || !cur) return
    let plan: unknown
    try { plan = JSON.parse(await f.text()) } catch { plan = null }
    if (!isSeatPlan(plan)) return toast('That file is not a valid seat map export (.json).', 'error')
    keepMap(cur, plan, 'Seat map imported')
  }

  const groups = ev ? groupTickets(ev) : []
  const multi = (ev?.slots.length || 0) > 1
  const everySlotHasTickets = !!ev && (ev.ticket_types.some((t) => !t.slot) || ev.slots.every((s) => ev.ticket_types.some((t) => t.slot === s.id)))
  const missingMaps = maps.filter((m) => !m.plan).length
  const seatOk = seatMode === 'general' || (maps.length > 0 && missingMaps === 0)
  // Free package: 1 ticket type per date & time, up to FREE_PACKAGE_LIMIT registrations each.
  const slotFull = (slot: OrgSlot | null) => freePkg && !!ev && (ev.ticket_types.some((t) => !t.slot) || (slot ? ev.ticket_types.some((t) => t.slot === slot.id) : ev.ticket_types.length > 0))
  const freeProblems = !freePkg || !ev ? [] : [
    ...(groups.some((g) => g.types.length > 1) || (ev.ticket_types.some((t) => !t.slot) && ev.ticket_types.some((t) => t.slot)) ? ['only 1 ticket type per date & time'] : []),
    ...(ev.ticket_types.some((t) => t.quantity > FREE_PACKAGE_LIMIT) ? [`at most ${FREE_PACKAGE_LIMIT} registrations per ticket`] : []),
  ]
  const packageOk = !isFree || (!!ev?.package && freeProblems.length === 0)
  const table = (types: OrgTicketType[], slot: OrgSlot | null) => (
    <>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500"><tr>{['Name', 'Start', 'End', 'Price', 'Qty', 'Early bird', 'Sold', ''].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.id} className="border-t border-gray-100">
                <td className="px-3 py-3 font-medium">{t.name}</td>
                <td className="px-3 py-3 text-xs text-gray-500">{fmtDT(t.sale_start)}</td>
                <td className="px-3 py-3 text-xs text-gray-500">{fmtDT(t.sale_end)}</td>
                <td className="px-3 py-3">{Number(t.price) ? inr(t.price) : 'Free'}</td>
                <td className="px-3 py-3">{t.eb_price && t.inventory ? <>{t.inventory.regular_quantity}<span className="block text-[10px] text-gray-400">of {t.quantity}</span></> : t.quantity}</td>
                <td className="px-3 py-3 text-xs text-gray-500">{t.eb_price ? `${inr(t.eb_price)} × ${t.eb_quantity}` : '—'}</td>
                <td className="px-3 py-3">{t.sold}</td>
                <td className="px-3 py-3 text-right">
                  {editing && (
                    <span className="inline-flex gap-1">
                      <button type="button" aria-label="Edit ticket" className="rounded p-1.5 text-accent hover:bg-tint" onClick={() => setModal({ open: true, tt: t, slot })}><PencilFill size={12} /></button>
                      <button type="button" aria-label="Delete ticket" className="rounded p-1.5 text-red-500 hover:bg-red-50" onClick={() => remove(t)}><Trash size={13} /></button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {!types.length && <tr><td colSpan={8} className="px-4 py-8 text-center text-xs text-gray-400">Add at least one ticket type.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && ev && ev.slots.length > 0 && !slotFull(slot) && <button type="button" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent" onClick={() => setModal({ open: true, tt: null, slot })}><Plus size={18} /> Add ticket type</button>}
    </>
  )
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-10">
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-sm font-semibold">Ticket Type <Req /></h4>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isFree} onChange={(e) => (e.target.checked ? setChooser(true) : setFree(false))} /> This is a free event (registration only)</label>
          </div>
          {isFree && ev?.package && (
            <p className="mb-3 flex flex-wrap items-center gap-2 rounded-md bg-tint px-3 py-2 text-xs text-accent" data-testid="package-badge">
              <b>{ev.package === 'free' ? 'Free Package' : 'Premium Package'}</b>
              <span className="text-gray-600">{ev.package === 'free'
                ? `1 ticket type per date & time, up to ${FREE_PACKAGE_LIMIT} registrations, general entry only.`
                : `No restrictions – ₹${Number(ev.package_fee?.taxable || 500)} + 18% GST, paid when you submit for approval.`}</span>
              {editing && <button type="button" className="ml-auto font-medium underline" onClick={() => setChooser(true)}>Change package</button>}
            </p>
          )}
          {freeProblems.length > 0 && <p className="mb-3 text-xs text-red-500">Free package: {freeProblems.join(' and ')} – edit or delete tickets, or change the package.</p>}
          {!ev?.slots.length && <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">Add the date & time first – tickets are created for each date & time.</p>}
          <div className="space-y-3">
            {groups.map((g) => (
              <SlotTickets key={g.slot?.id ?? 'all'} collapsible={multi || (!g.slot && !!ev?.slots.length)} title={g.slot ? slotLabel(g.slot) : 'All dates'}>
                {table(g.types, g.slot)}
              </SlotTickets>
            ))}
          </div>
        </div>
        <div data-testid="seat-map-section">
          <h4 className="mb-1 text-sm font-semibold">Seat Map configuration <Req /></h4>
          <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            {([['general', 'General Entry'], ['select', 'Select Your Seat']] as const).filter(([v]) => !(freePkg && v === 'select')).map(([v, l]) => (
              <label key={v} className="flex items-center gap-2"><input type="radio" checked={seatMode === v} onChange={() => setSeatMode(v)} /> {l}</label>
            ))}
            <button type="button" className="btn-accent ml-auto text-xs" disabled={!editing || !cur || !curTickets.length} onClick={() => setEditor(true)}>
              <BoxArrowUpRight size={11} /> {curPlan ? 'Edit seat map' : 'Open Seat Map Creator'}
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <div>
              <span className="label">Seat map preview {seatMode === 'select' && <Req />}</span>
              {maps.length ? (
                <SeatMapDates maps={maps} index={idx} onIndex={setMapIdx} empty={() => (
                  <div className="grid aspect-video place-items-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-4 text-center text-xs text-gray-400" data-testid="seat-map-empty">
                    {curTickets.length
                      ? 'Your seat map for this date appears here, as attendees will see it, after you create it in the seat map creator.'
                      : 'Add the ticket types for this date first – the seat map categories come from them.'}
                  </div>
                )} />
              ) : (
                <div className="grid aspect-video place-items-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-4 text-center text-xs text-gray-400" data-testid="seat-map-empty">
                  Add the date & time and the ticket types first.
                </div>
              )}
            </div>
            <div className="space-y-3 self-center rounded-lg bg-tint p-4 text-xs text-gray-600">
              <p>{seatMode === 'general'
                ? 'General entry (random seating). Creating a seat map is optional. Attendees can see it and point at a seat for its details, but cannot pick a seat. Without one, "View Seat Map" is hidden on your event page.'
                : `Select your seat: a seat map is mandatory${multi ? ' for every date & time' : ''}. Attendees will see the layout and choose their seats.`}</p>
              <p>The seat categories are your ticket types with their price. Seats marked in a category can't be more than its ticket quantity.</p>
              {multi && <p>Each date & time has its own seat map – use the arrows under the preview to switch dates.</p>}
              <button type="button" className="inline-flex items-center gap-1 font-medium text-accent hover:underline disabled:opacity-50" disabled={!cur || !curTickets.length} onClick={() => jsonRef.current?.click()}><FileEarmarkCode /> {curPlan ? 'Replace seat map file (.json)' : 'Upload seat map file (.json)'}</button>
              {curPlan && <p className="text-[11px] text-green-700">Seat map attached{multi ? ' for this date' : ''}.</p>}
              {curPlan && editing && cur && (
                <button type="button" className="inline-flex items-center gap-1 text-[11px] text-red-500 hover:underline" onClick={() => keepMap(cur, null, 'Seat map removed')}><Trash size={11} /> Remove seat map</button>
              )}
              <input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={(e) => { pickJson(e.target.files?.[0]); e.target.value = '' }} />
            </div>
          </div>
          {!seatOk && <p className="mt-2 text-xs text-red-500">"Select Your Seat" needs a seat map{multi ? ` for every date & time (${missingMaps} missing)` : ''} – create it in the seat map creator (or upload its .json file).</p>}
        </div>
      </fieldset>
      {ev && (
        <TicketTypeModal open={modal.open} initial={modal.tt} slot={modal.slot} slots={ev.slots} eventId={ev.id} isFree={isFree}
          maxQty={freePkg ? FREE_PACKAGE_LIMIT : undefined}
          onClose={() => setModal({ open: false, tt: null, slot: null })} onSaved={reload} />
      )}
      <PackageChooser key={String(chooser)} open={chooser} initial={(ev?.is_free && ev.package) || ''} premiumFee={ev?.package_fee?.taxable || '500'}
        onProceed={(p) => { setChooser(false); setFree(true, p) }} />
      <SeatEditor open={editor} plan={curPlan} venue={ev?.venue_name || ''} dateLabel={cur ? slotLabel(cur) : ''} categories={categories}
        otherMaps={otherMaps} onClose={() => setEditor(false)}
        onSave={(p) => { setEditor(false); if (cur) keepMap(cur, p, 'Seat map saved') }} />
      {footer({ valid: !!ev && ev.ticket_types.length > 0 && everySlotHasTickets && seatOk && packageOk, save })}
    </div>
  )
}

/* ---------------- Step 5: Features ---------------- */
export const AGE_OPTIONS = [0, ...Array.from({ length: 78 }, (_, i) => i + 3)]

export function scopedQuestions<T extends { category: number | null; subcategory: number | null; event_type: number | null }>(
  list: T[] | undefined, ev: Pick<OrgEvent, 'category_id' | 'subcategory_id'> | null, typeId: number | null,
) {
  return (list || []).filter((q) =>
    (!q.category || q.category === ev?.category_id) && (!q.subcategory || q.subcategory === ev?.subcategory_id) && (!q.event_type || q.event_type === typeId))
}

export function useEventTypeId(ev: Pick<OrgEvent, 'subcategory_id' | 'event_type'> | null) {
  const { data: meta } = useMeta()
  const sub = meta?.categories.flatMap((c) => c.subcategories).find((s) => s.id === ev?.subcategory_id)
  return sub?.types?.find((t) => t.name === ev?.event_type)?.id ?? null
}

/** Event-guide questions are optional: only the answered ones show in the event's Terms & Conditions. */
function GuideRow({ q, value, onChange }: { q: GuideQuestion; value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 py-4 text-sm">
      <span className="text-gray-700">{q.text}</span>
      {q.options.length <= 2 ? (
        <span className="flex items-center gap-4 text-xs">
          {q.options.map((o) => <label key={o.id} className="flex items-center gap-1.5"><input type="radio" checked={value === o.id} onChange={() => onChange(o.id)} />{o.label}</label>)}
          {value !== undefined && <button type="button" className="text-[11px] text-gray-400 hover:text-accent" aria-label={`Clear answer: ${q.text}`} onClick={() => onChange(undefined)}>Clear</button>}
        </span>
      ) : (
        <select className="input w-44" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">Not answered</option>
          {q.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      )}
    </div>
  )
}

function FormFieldEditor({ field, onChange }: { field: AttendeeFormField; onChange: (f: AttendeeFormField) => void }) {
  const setOpt = (i: number, v: string) => onChange({ ...field, options: field.options.map((o, j) => (j === i ? v : o)) })
  if (field.type === 'text') return <input className="input mt-2 max-w-sm text-xs" disabled placeholder="Attendee types the answer here" />
  if (field.type === 'calendar') return <input type="date" className="input mt-2 max-w-[12rem] text-xs" disabled />
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {field.options.map((o, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {field.type === 'checkbox' && <input type="radio" disabled />}
          <input className="input w-32 py-1 text-xs" value={o} onChange={(e) => setOpt(i, e.target.value)} placeholder={`Option ${i + 1}`} />
          {field.type === 'dropdown' && field.options.length > 1 && (
            <button type="button" aria-label="Remove option" className="text-gray-400 hover:text-red-500" onClick={() => onChange({ ...field, options: field.options.filter((_, j) => j !== i) })}><XLg size={10} /></button>
          )}
        </span>
      ))}
      {field.type === 'dropdown' && (
        <button type="button" className="text-xs font-medium text-accent" onClick={() => onChange({ ...field, options: [...field.options, `Option ${field.options.length + 1}`] })}>+ add more option</button>
      )}
    </div>
  )
}

const FIELD_LABEL: Record<FormFieldType, string> = { text: 'Text box', checkbox: 'Check box', dropdown: 'Drop down', calendar: 'Calendar' }

export function StepFeatures({ ev, onSaved, footer, editing = true, live = false }: StepProps) {
  const { data: meta } = useMeta()
  const typeId = useEventTypeId(ev)
  const questions = scopedQuestions(meta?.guide_questions, ev, typeId)
  const templates = scopedQuestions(meta?.form_questions, ev, typeId)
  // Mandatory: a new event starts with no choice ("All ages" has to be picked on purpose).
  const [minAge, setMinAge] = useState<number | ''>(ev?.min_age ?? '')
  const [answers, setAnswers] = useState<Record<string, number>>(ev?.guide_answers || {})
  const [dress, setDress] = useState(ev?.dress_code || '')
  const [goal, setGoal] = useState(ev?.goal_seats ? String(ev.goal_seats) : '')
  const [form, setForm] = useState<AttendeeFormField[]>(ev?.attendee_form || [])
  const toggleField = (label: string, type: FormFieldType, options: string[]) => setForm((f) => (
    f.some((x) => x.label === label) ? f.filter((x) => x.label !== label)
      : [...f, { label, type, options: type === 'checkbox' ? [options[0] || 'Option 1', options[1] || 'Option 2'] : type === 'dropdown' ? (options.length ? options : ['Option 1']) : [] }]
  ))
  const formOk = form.every((f) => f.type === 'text' || f.type === 'calendar' || f.options.every((o) => o.trim()))
  const save = async () => {
    const guide = Object.fromEntries(questions.filter((q) => answers[String(q.id)]).map((q) => [String(q.id), answers[String(q.id)]]))
    const r = await saveEvent(ev, live
      ? { min_age: minAge === '' ? null : minAge, guide_answers: guide }
      : { min_age: minAge === '' ? null : minAge, guide_answers: guide, dress_code: dress, goal_seats: Number(goal || 0), attendee_form: form })
    onSaved(r)
    return r
  }
  const rows = [...templates.map((t) => ({ label: t.label, type: t.field_type, options: t.options })),
    ...form.filter((f) => !templates.some((t) => t.label === f.label))]
  return (
    <div>
      <fieldset disabled={!editing} className="space-y-8">
        <label className="block sm:w-1/2"><span className="label">Minimum Age Limit <Req /></span>
          <div className="flex items-center gap-3">
            <select className="input" value={minAge} onChange={(e) => setMinAge(e.target.value === '' ? '' : Number(e.target.value))}>
              <option value="">Select age limit</option>
              {AGE_OPTIONS.map((a) => <option key={a} value={a}>{a === 0 ? 'All ages' : `${a} yrs`}</option>)}
            </select>
            <span className="whitespace-nowrap text-xs text-gray-500">& above</span>
          </div>
        </label>
        <div>
          <h4 className="text-sm font-semibold">Event Guide</h4>
          <p className="text-xs text-gray-500">Provide attendees with valuable information and address their questions. Answering is optional – only the questions you answer appear in the event's Terms & Conditions.</p>
          {questions.map((q) => (
            <GuideRow key={q.id} q={q} value={answers[String(q.id)]} onChange={(v) => setAnswers((a) => {
              const next = { ...a }
              if (v === undefined) delete next[String(q.id)]
              else next[String(q.id)] = v
              return next
            })} />
          ))}
          {!questions.length && <p className="py-4 text-xs text-gray-400">No guide questions for this category.</p>}
          <fieldset disabled={!editing || live}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 py-4 text-sm">
              <span className="text-gray-700">Allowed dress code:</span>
              <input className="input w-48" placeholder="e.g. Smart casuals only" value={dress} onChange={(e) => setDress(e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 py-4 text-sm">
              <span className="text-gray-700">Event goal (seats)</span>
              <input className="input w-40" inputMode="numeric" placeholder="Optional" value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ''))} />
            </div>
          </fieldset>
        </div>
        <fieldset disabled={!editing || live}>
          <h4 className="text-sm font-semibold">Event form</h4>
          <p className="mb-3 text-xs text-gray-500">Pick questions every attendee answers while booking (shown below their contact number). Answers appear in your export list.</p>
          <div className="space-y-3">
            {rows.map((t) => {
              const picked = form.find((f) => f.label === t.label)
              return (
                <div key={t.label} className={clsx('rounded-lg border px-4 py-3', picked ? 'border-accent/40 bg-tint/40' : 'border-gray-200')}>
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" checked={!!picked} onChange={() => toggleField(t.label, t.type, t.options)} />
                    <span className="flex-1">{t.label}</span>
                    <span className="text-[11px] text-gray-400">{FIELD_LABEL[t.type]}</span>
                  </label>
                  {picked && <div className="pl-7"><FormFieldEditor field={picked} onChange={(nf) => setForm((f) => f.map((x) => (x.label === nf.label ? nf : x)))} /></div>}
                </div>
              )
            })}
            {!rows.length && <p className="text-xs text-gray-400">No form questions available.</p>}
          </div>
        </fieldset>
      </fieldset>
      {minAge === '' && editing && <p className="mt-4 text-center text-xs text-red-500">Choose the minimum age limit ("All ages" if anyone can attend).</p>}
      {footer({ valid: !!ev && formOk && minAge !== '', save })}
    </div>
  )
}

/* ---------------- Step 6: Contact ---------------- */
export function StepContact({ ev, onSaved, footer, editing = true }: StepProps) {
  const [name, setName] = useState(ev?.contact_name || '')
  const [email, setEmail] = useState(ev?.contact_email || '')
  const [phone, setPhone] = useState(ev?.contact_phone || '')
  const emailOk = !email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
  const valid = !!ev && name.trim().length > 1 && /^\d{10}$/.test(phone) && emailOk
  const save = async () => {
    const r = await saveEvent(ev, { contact_name: name.trim(), contact_email: email.trim(), contact_phone: phone })
    onSaved(r)
    return r
  }
  return (
    <div>
      <fieldset disabled={!editing}>
        <h4 className="text-sm font-semibold">Contact Person</h4>
        <p className="mb-4 text-xs text-gray-500">Please add a contact for event enquiries. Buyers' queries go to this email (or your registered email if empty).</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block"><span className="label">Name <Req /></span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" /></label>
          <label className="block"><span className="label">Email</span><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
            {!emailOk && <span className="mt-1 block text-xs text-red-500">Enter a valid email.</span>}
          </label>
          <label className="block"><span className="label">Mobile <Req /></span><input className="input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="Mobile" />
            {phone && phone.length !== 10 && <span className="mt-1 block text-xs text-red-500">Enter a 10-digit mobile number.</span>}
          </label>
        </div>
      </fieldset>
      {footer({ valid, save })}
    </div>
  )
}

/* ---------------- Full preview before submit ---------------- */
function seatMapNote(ev: OrgEvent) {
  const made = ev.slots.filter((s) => isSeatPlan(s.seat_map_layout)).length || (isSeatPlan(ev.seat_map_layout) ? 1 : 0)
  if (!made) return ''
  return ev.slots.length > 1 ? ` · seat maps for ${made} of ${ev.slots.length} dates` : ' · seat map created'
}

export function EventPreview({ ev }: { ev: OrgEvent }) {
  const { data: meta } = useMeta()
  const typeId = useEventTypeId(ev)
  const guide = scopedQuestions(meta?.guide_questions, ev, typeId)
    .map((q) => ({ q: q.text, o: q.options.find((o) => o.id === ev.guide_answers?.[String(q.id)]) }))
    .filter((x) => x.o)
  const cat = meta?.categories.find((c) => c.id === ev.category_id)
  const sub = cat?.subcategories.find((s) => s.id === ev.subcategory_id)
  const row = (k: string, v: ReactNode) => (
    <div className="grid grid-cols-[9rem_1fr] gap-3 border-b border-gray-100 py-2 text-sm"><span className="text-gray-500">{k}</span><span className="min-w-0 break-words text-gray-900">{v || '—'}</span></div>
  )
  const section = (title: string, children: ReactNode) => (
    <section className="mb-6"><h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-accent">{title}</h4>{children}</section>
  )
  return (
    <div>
      {ev.banner && <img src={ev.banner} alt="" className="mb-5 aspect-video w-full rounded-lg object-cover" />}
      {section('Event Details', <>
        {row('Title', ev.title)}
        {row('Category', [cat?.name, sub?.name, ev.event_type].filter(Boolean).join(' › '))}
        {row('Languages', ev.languages)}
        {row('Format', ev.event_format === 'virtual' ? 'Virtual Event' : 'Live Event')}
        {row('Description', <span className="whitespace-pre-line">{ev.description}</span>)}
      </>)}
      {section('Artist & Content', <>
        {row('Artists', ev.artists.map((a) => `${a.name} (${a.role})`).join(', '))}
        {row('Hashtags', ev.hashtags.map((h) => `#${h}`).join(' '))}
      </>)}
      {section('Date & Venue', <>
        {row('Schedule', ev.schedule_type === 'single' ? 'Single event' : `Recurring · ${ev.repeat_mode || 'daily'}`)}
        {row('Dates', <ul className="space-y-0.5">{ev.slots.map((s) => <li key={s.id}>{slotLabel(s)}</li>)}</ul>)}
        {row('Venue', [ev.venue_name, ev.address, ev.city, ev.pincode].filter(Boolean).join(', '))}
        {ev.map_link && row('Google link', <a className="text-accent hover:underline" href={ev.map_link} target="_blank" rel="noreferrer">{ev.map_link}</a>)}
      </>)}
      {section('Seat Map & Ticket', <>
        {row('Seat map', `${ev.seat_mode === 'select' ? 'Select your seat' : 'General entry'}${seatMapNote(ev)}`)}
        {row('Tickets', (
          <ul className="space-y-1">
            {groupTickets(ev).filter((g) => g.types.length).map((g) => (
              <li key={g.slot?.id ?? 'all'}>
                <span className="text-xs font-medium text-gray-500">{g.slot ? slotLabel(g.slot) : 'All dates'}</span>
                <span className="block">{g.types.map((t) => `${t.name} · ${Number(t.price) ? inr(t.price) : 'Free'} × ${t.quantity}${t.eb_price ? ` (EB ${inr(t.eb_price)} × ${t.eb_quantity})` : ''}`).join('; ')}</span>
              </li>
            ))}
          </ul>
        ))}
      </>)}
      {section('Event Features', <>
        {row('Minimum age', ev.min_age == null ? '—' : ev.min_age ? `${ev.min_age} yrs & above` : 'All ages')}
        {guide.map((g) => <div key={g.q}>{row(g.q, g.o?.label)}</div>)}
        {row('Dress code', ev.dress_code)}
        {row('Event goal', ev.goal_seats || '')}
        {row('Event form', ev.attendee_form.map((f) => f.label).join(', '))}
      </>)}
      {section('Event Contact', <>
        {row('Name', ev.contact_name)}
        {row('Mobile', ev.contact_phone)}
        {row('Email', ev.contact_email)}
      </>)}
    </div>
  )
}
