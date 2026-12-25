import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ArrowsAngleContract, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'react-bootstrap-icons'

/* Plan JSON as saved by the seat map editor (public/seat-editor). */
type Pt = { x: number; y: number }
type Seat = { id: string; seat_number: string; position: Pt; size?: number; border_radius?: number; category?: string }
type Row = { id: string; position?: Pt; row_number?: string; row_label?: string; row_number_position?: string; seats?: Seat[] }
type Area = {
  id: string; shape: string; position?: Pt; rotation?: number; color?: string; border_color?: string; text?: string
  text_size?: number; text_color?: string; text_position?: Pt
  rectangle?: { width: number; height: number }; stage?: { width: number; height: number; curve_depth?: number }
  circle?: { radius: number }; ellipse?: { radius: Pt }; polygon?: { points: Pt[] }
}
type Zone = { id: string; name?: string; position?: Pt; rows?: Row[]; areas?: Area[] }
/** `counts_as` (Wheelchair only): the ticket category wheelchair seats are sold in, at its price. */
type Category = { name: string; color: string; price?: string | number; note?: string; counts_as?: string }
export type SeatPlan = { name?: string; venue_name?: string; categories?: Category[]; zones?: Zone[] }

const WHEELCHAIR = '#003F87'
const RESERVED = '#E9E9E9'

export function isSeatPlan(v: unknown): v is SeatPlan {
  return !!v && typeof v === 'object' && Array.isArray((v as SeatPlan).zones)
}

export function seatCount(plan: SeatPlan) {
  let n = 0
  plan.zones?.forEach((z) => z.rows?.forEach((r) => r.seats?.forEach((s) => { if (s.category !== 'Reserved') n++ })))
  return n
}

function areaBounds(a: Area) {
  const px = a.position?.x || 0
  const py = a.position?.y || 0
  if (a.shape === 'rectangle' || a.shape === 'stage') {
    const w = (a.shape === 'stage' ? a.stage?.width : a.rectangle?.width) ?? (a.shape === 'stage' ? 240 : 100)
    const h = (a.shape === 'stage' ? a.stage?.height : a.rectangle?.height) ?? 60
    return { minX: px, minY: py, maxX: px + w, maxY: py + h, cx: px + w / 2, cy: py + h / 2 }
  }
  if (a.shape === 'circle') { const r = a.circle?.radius ?? 50; return { minX: px - r, minY: py - r, maxX: px + r, maxY: py + r, cx: px, cy: py } }
  if (a.shape === 'ellipse') {
    const rx = a.ellipse?.radius?.x ?? 70, ry = a.ellipse?.radius?.y ?? 45
    return { minX: px - rx, minY: py - ry, maxX: px + rx, maxY: py + ry, cx: px, cy: py }
  }
  if (a.shape === 'polygon' && a.polygon?.points?.length) {
    const xs = a.polygon.points.map((p) => px + p.x), ys = a.polygon.points.map((p) => py + p.y)
    const b = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
    return { ...b, cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2 }
  }
  const ts = a.text_size || 16, w = Math.max(24, (a.text || 'Text').length * ts * 0.62)
  return { minX: px - w / 2, minY: py - ts * 0.6, maxX: px + w / 2, maxY: py + ts * 0.6, cx: px, cy: py }
}

function stagePath(px: number, py: number, w: number, h: number, cd?: number) {
  const c = cd != null ? Math.max(0, Math.min(h - 2, cd)) : Math.round(h * 0.68)
  const side = h - c
  return `M ${px} ${py} H ${px + w} V ${py + side} Q ${px + w / 2} ${py + side + 2 * c} ${px} ${py + side} Z`
}

function AreaShape({ a }: { a: Area }) {
  const b = areaBounds(a)
  const px = a.position?.x || 0, py = a.position?.y || 0
  const paint = { fill: a.color || '#cccccc', stroke: a.border_color || '#000000', strokeWidth: 1.5 }
  let shape = null
  if (a.shape === 'rectangle') shape = <rect x={px} y={py} width={a.rectangle?.width ?? 100} height={a.rectangle?.height ?? 60} {...paint} />
  else if (a.shape === 'stage') shape = <path d={stagePath(px, py, a.stage?.width ?? 240, a.stage?.height ?? 60, a.stage?.curve_depth)} {...paint} strokeLinejoin="round" />
  else if (a.shape === 'circle') shape = <circle cx={px} cy={py} r={a.circle?.radius ?? 50} {...paint} />
  else if (a.shape === 'ellipse') shape = <ellipse cx={px} cy={py} rx={a.ellipse?.radius?.x ?? 70} ry={a.ellipse?.radius?.y ?? 45} {...paint} />
  else if (a.shape === 'polygon') shape = <polygon points={(a.polygon?.points || []).map((p) => `${px + p.x},${py + p.y}`).join(' ')} {...paint} />
  const tx = a.shape === 'text' ? px : b.cx + (a.text_position?.x || 0)
  const ty = a.shape === 'text' ? py : b.cy + (a.text_position?.y || 0)
  return (
    <g transform={a.rotation ? `rotate(${a.rotation} ${b.cx} ${b.cy})` : undefined}>
      {shape}
      {a.text && <text x={tx} y={ty} fontSize={a.text_size || 16} fill={a.text_color || '#333'} textAnchor="middle" dominantBaseline="central">{a.text}</text>}
    </g>
  )
}

type Hover = { x: number; y: number; text: string }

/** How a seat is written on a ticket: "<row>-<seat number>" (same as the backend's seat_label). */
export const seatKey = (row: { row_label?: string; row_number?: string }, seat: { seat_number: string }) => `${row.row_label || row.row_number || ''}-${seat.seat_number}`

/** Select your seat: which seats can be picked and what happens on a click. */
export type SeatPicking = {
  picked: string[]; taken: string[]
  /** Whether one more seat of this ticket category (Wheelchair → its `counts_as`) can be picked now. */
  canPick: (category: string) => boolean
  onToggle: (key: string, category: string) => void
}

/** Steps of the +/- buttons; the mouse wheel zooms smoothly between the first and the last. */
const ZOOMS = [1, 1.5, 2, 3]
const MAX_ZOOM = ZOOMS[ZOOMS.length - 1]
/** Mouse movement (px) before a press on the map is a drag and not a click on a seat. */
const DRAG_START = 4

/**
 * Seat map as attendees see it. Pointing at a seat shows its row,
 * number and category. With `picking` (Select your seat) free seats can be clicked.
 * The mouse wheel zooms at the pointer, +/- zoom at the centre; a zoomed map is moved by dragging it.
 */
export default function SeatMapView({ plan, prices, className = '', picking }: {
  plan: SeatPlan; prices?: Record<string, string>; className?: string; picking?: SeatPicking
}) {
  const box = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const view = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const zoomNow = useRef(1)
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const [dragging, setDragging] = useState(false)

  /** Zoom to `next`, keeping the point at (x, y) of the visible area (default: its centre) in place. */
  const zoomTo = (next: number, x?: number, y?: number) => {
    const el = view.current
    if (!el || next === zoomNow.current) return
    const px = x ?? el.clientWidth / 2, py = y ?? el.clientHeight / 2
    const k = next / zoomNow.current
    const left = (el.scrollLeft + px) * k - px, top = (el.scrollTop + py) * k - py
    zoomNow.current = next
    // The map must have its new size before it can be scrolled to the new place.
    flushSync(() => { setZoom(next); setHover(null) })
    el.scrollLeft = left
    el.scrollTop = top
  }

  // React's onWheel is passive, so it could not stop the page from scrolling.
  useEffect(() => {
    const el = view.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.deltaY) return
      const z = zoomNow.current
      // Fully zoomed out: scrolling down scrolls the page as usual.
      if (e.deltaY > 0 && z === 1 && !e.ctrlKey) return
      e.preventDefault()
      if (drag.current?.moved) return
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1)
      // A trackpad pinch arrives as ctrl + wheel with small deltas.
      const by = e.ctrlKey ? Math.max(-25, Math.min(25, px)) * 0.01 : Math.max(-150, Math.min(150, px)) * 0.002
      let next = Math.max(1, Math.min(MAX_ZOOM, z * Math.exp(-by)))
      if (by > 0 && next < 1.02) next = 1
      const r = el.getBoundingClientRect()
      zoomTo(next, e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Dragging is for the mouse; touch screens scroll the zoomed map natively.
  const onPointerDown = (e: React.PointerEvent) => {
    dragged.current = false
    const el = view.current
    if (!el || e.pointerType !== 'mouse' || e.button !== 0 || zoom === 1) return
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current, el = view.current
    if (!d || !el) return
    if (!(e.buttons & 1)) { endDrag(); return }
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved) {
      if (Math.hypot(dx, dy) < DRAG_START) return
      d.moved = dragged.current = true
      el.setPointerCapture(e.pointerId)
      setDragging(true)
      setHover(null)
    }
    el.scrollLeft = d.left - dx
    el.scrollTop = d.top - dy
  }
  const endDrag = () => { drag.current = null; setDragging(false) }
  const cats = useMemo(() => Object.fromEntries((plan.categories || []).map((c) => [c.name, c])), [plan])
  const viewBox = useMemo(() => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    const add = (x1: number, y1: number, x2: number, y2: number) => { minX = Math.min(minX, x1); minY = Math.min(minY, y1); maxX = Math.max(maxX, x2); maxY = Math.max(maxY, y2) }
    plan.zones?.forEach((z) => {
      const zx = z.position?.x || 0, zy = z.position?.y || 0
      z.areas?.forEach((a) => { const b = areaBounds(a); add(zx + b.minX, zy + b.minY, zx + b.maxX, zy + b.maxY) })
      z.rows?.forEach((r) => r.seats?.forEach((s) => {
        const h = (s.size || 20) / 2, x = zx + (r.position?.x || 0) + s.position.x, y = zy + (r.position?.y || 0) + s.position.y
        add(x - h - 24, y - h, x + h + 24, y + h)
      }))
    })
    if (minX === Infinity) return '0 0 400 200'
    const pad = 20
    return `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`
  }, [plan])
  const used = useMemo(() => {
    const counts: Record<string, number> = {}
    plan.zones?.forEach((z) => z.rows?.forEach((r) => r.seats?.forEach((s) => { const k = s.category || ''; counts[k] = (counts[k] || 0) + 1 })))
    return counts
  }, [plan])

  const show = (e: React.MouseEvent, text: string) => {
    const r = box.current?.getBoundingClientRect()
    if (r && !drag.current?.moved) setHover({ x: e.clientX - r.left, y: e.clientY - r.top, text })
  }
  const wheelAs = cats.Wheelchair?.counts_as || ''
  const price = (cat?: string) => {
    if (!cat) return ''
    const src = cat === 'Wheelchair' && wheelAs ? wheelAs : cat
    const p = prices?.[src] ?? cats[src]?.price
    return p !== undefined && p !== '' && p !== null ? ` · ₹${Number(p).toLocaleString('en-IN')}` : ''
  }

  return (
    <div className={className} data-testid="seat-map">
      <div ref={box} className="relative overflow-hidden rounded-lg border border-gray-200 bg-white" onMouseLeave={() => setHover(null)}>
        <div className="absolute right-2 top-2 z-10 flex gap-1" data-testid="seat-map-zoom">
          <button type="button" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => zoomTo(ZOOMS.find((z) => z > zoom) ?? MAX_ZOOM)} className="grid h-7 w-7 place-items-center rounded-md border border-gray-300 bg-white/90 text-gray-700 shadow-sm hover:text-accent disabled:opacity-40"><ZoomIn size={13} /></button>
          <button type="button" aria-label="Zoom out" disabled={zoom === 1} onClick={() => zoomTo(ZOOMS.findLast((z) => z < zoom) ?? 1)} className="grid h-7 w-7 place-items-center rounded-md border border-gray-300 bg-white/90 text-gray-700 shadow-sm hover:text-accent disabled:opacity-40"><ZoomOut size={13} /></button>
          {zoom > 1 && <button type="button" aria-label="Reset zoom" onClick={() => zoomTo(1)} className="grid h-7 w-7 place-items-center rounded-md border border-gray-300 bg-white/90 text-gray-700 shadow-sm hover:text-accent"><ArrowsAngleContract size={12} /></button>}
        </div>
        {/* The visible area keeps its size; the map inside grows with the zoom. */}
        <div ref={view} data-zoom={Math.round(zoom * 100) / 100}
          className={`relative max-h-[60vh] w-full select-none overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${zoom === 1 ? '' : dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{ aspectRatio: viewBox.split(' ').slice(2).join(' / ') }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
          onClickCapture={(e) => { if (dragged.current) { dragged.current = false; e.stopPropagation() } }}>
        <svg viewBox={viewBox} className="absolute left-0 top-0 block max-w-none" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }} role="img" aria-label={`Seat map${plan.venue_name ? ` of ${plan.venue_name}` : ''}`}>
          {plan.zones?.map((z) => (
            <g key={z.id} transform={`translate(${z.position?.x || 0}, ${z.position?.y || 0})`}>
              {z.areas?.map((a) => <AreaShape key={a.id} a={a} />)}
              {z.rows?.map((r) => {
                const seats = r.seats || []
                const rowName = r.row_label || r.row_number || ''
                const first = seats[0], last = seats[seats.length - 1]
                const labels = r.row_number_position !== 'none' && first
                return (
                  <g key={r.id} transform={`translate(${r.position?.x || 0}, ${r.position?.y || 0})`}>
                    {labels && (r.row_number_position === 'both' || r.row_number_position === 'start' || !r.row_number_position) && (
                      <text x={first.position.x - (first.size || 20) / 2 - 12} y={first.position.y} fontSize={12} fill="#6b7280" textAnchor="middle" dominantBaseline="central">{r.row_number}</text>
                    )}
                    {labels && (r.row_number_position === 'both' || r.row_number_position === 'end' || !r.row_number_position) && (
                      <text x={last.position.x + (last.size || 20) / 2 + 12} y={last.position.y} fontSize={12} fill="#6b7280" textAnchor="middle" dominantBaseline="central">{r.row_number}</text>
                    )}
                    {seats.map((s) => {
                      const size = s.size || 20
                      const br = Math.min(s.border_radius ?? 5, size / 2)
                      const reserved = s.category === 'Reserved'
                      const wheel = s.category === 'Wheelchair'
                      const color = wheel ? WHEELCHAIR : reserved ? '#b5b5b5' : cats[s.category || '']?.color || '#111827'
                      const key = seatKey(r, s)
                      const sellAs = wheel ? wheelAs : s.category || ''
                      const taken = !!picking?.taken.includes(key)
                      const picked = !!picking?.picked.includes(key)
                      const pickable = !!picking && !reserved && !!sellAs && !taken && (picked || picking.canPick(sellAs))
                      const state = picking ? (taken ? ' · Booked' : picked ? ' · Selected' : '') : ''
                      const label = `Row ${rowName} · Seat ${s.seat_number}${s.category ? ` · ${s.category}` : ''}${wheel && wheelAs ? ` (${wheelAs})` : ''}${reserved ? '' : price(s.category)}${state}`
                      return (
                        <g key={s.id} transform={`translate(${s.position.x}, ${s.position.y})`} data-seat={label} data-seat-key={key}
                          data-state={picking ? (taken ? 'taken' : picked ? 'picked' : pickable ? 'free' : 'off') : undefined}
                          onMouseEnter={(e) => show(e, label)} onMouseMove={(e) => show(e, label)}
                          onClick={() => pickable && picking?.onToggle(key, sellAs)}
                          style={{ cursor: pickable ? 'pointer' : zoom > 1 ? undefined : 'default', opacity: picking && !pickable && !picked && !reserved ? 0.35 : 1 }}>
                          <title>{label}</title>
                          <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={br} ry={br}
                            fill={picked ? color : taken ? '#d1d5db' : reserved ? RESERVED : '#fff'} stroke={color} strokeWidth={picked ? 2 : 1} />
                          {wheel ? (
                            <g transform={`translate(${-size / 2}, ${-size / 2}) scale(${size / 24})`} pointerEvents="none">
                              <circle cx={9.2} cy={4.4} r={2} fill={WHEELCHAIR} />
                              <path d="M 8.6 6.8 L 8.6 13.8 L 14.6 13.8 L 17.4 19.6 L 20.2 18.3" fill="none" stroke={WHEELCHAIR} strokeWidth={2.1} />
                              <path d="M 7.15 11.16 A 4.9 4.9 0 1 0 14.04 17.47" fill="none" stroke={WHEELCHAIR} strokeWidth={2.1} />
                            </g>
                          ) : (
                            <text y={0} dy=".34em" textAnchor="middle" fontSize={Math.max(8, Math.min(13, Math.round(size * 0.48)))} fill={picked ? '#fff' : reserved ? '#737373' : '#374151'} pointerEvents="none">{s.seat_number}</text>
                          )}
                        </g>
                      )
                    })}
                  </g>
                )
              })}
            </g>
          ))}
        </svg>
        </div>
        {hover && (
          <div role="tooltip" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1 text-xs text-white shadow-lg"
            style={{ left: hover.x, top: hover.y - 10 }}>{hover.text}</div>
        )}
      </div>
      <p className="mt-1.5 hidden text-right text-[11px] text-gray-400 pointer-fine:block">Scroll to zoom, drag to move the zoomed map</p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-600">
        {(plan.categories || []).filter((c) => used[c.name]).map((c) => (
          <span key={c.name} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border-[1.5px]" style={{ borderColor: c.name === 'Wheelchair' ? WHEELCHAIR : c.color, background: c.name === 'Reserved' ? RESERVED : '#fff' }} />
            {c.name}{c.name === 'Wheelchair' && wheelAs ? ` (${wheelAs})` : ''}{c.name !== 'Reserved' ? price(c.name) : ''} <span className="text-gray-400">({used[c.name]})</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export type DatedSeatMap = { key: string | number; label: string; plan: SeatPlan | null; prices?: Record<string, string> }

/**
 * One seat map per date & time: the date of the map on top and, for several dates, arrows below
 * to move between them. `empty` is shown for a date without a map.
 */
export function SeatMapDates({ maps, index, onIndex, empty }: {
  maps: DatedSeatMap[]; index?: number; onIndex?: (i: number) => void; empty?: (m: DatedSeatMap) => ReactNode
}) {
  const [own, setOwn] = useState(0)
  const i = Math.min(index ?? own, Math.max(0, maps.length - 1))
  const go = (n: number) => { const next = (n + maps.length) % maps.length; setOwn(next); onIndex?.(next) }
  const m = maps[i]
  if (!m) return null
  return (
    <div data-testid="seat-map-dates">
      <div className="mb-2 flex justify-end">
        <span className="rounded-md border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700" data-testid="seat-map-date">{m.label}</span>
      </div>
      {m.plan ? <SeatMapView plan={m.plan} prices={m.prices} /> : empty?.(m)}
      {maps.length > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3 text-xs text-gray-500">
          <button type="button" aria-label="Previous date" onClick={() => go(i - 1)} className="grid h-7 w-7 place-items-center rounded-full border border-gray-300 hover:border-accent hover:text-accent"><ChevronLeft size={12} /></button>
          <span>{i + 1} / {maps.length}</span>
          <button type="button" aria-label="Next date" onClick={() => go(i + 1)} className="grid h-7 w-7 place-items-center rounded-full border border-gray-300 hover:border-accent hover:text-accent"><ChevronRight size={12} /></button>
        </div>
      )}
    </div>
  )
}
