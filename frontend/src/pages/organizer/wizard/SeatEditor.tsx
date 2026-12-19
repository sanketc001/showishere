import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { XLg } from 'react-bootstrap-icons'
import { seatCount, type SeatPlan } from '../../../components/SeatMapView'
import { api } from '../../../lib/api'

export type SeatTemplate = { id: number; name: string; venue_name: string; city: string; seats: number; layout: SeatPlan }
/** A ticket type of the date being mapped: it becomes a seat category (name and price fixed, at most `quantity` seats). */
export type SeatTicketCategory = { name: string; price: number; quantity: number }

export const SEAT_EDITOR_URL = `${import.meta.env.BASE_URL}seat-editor/index.html?embed=1`

/**
 * The seat map editor (public/seat-editor, a standalone page) in a full-screen frame.
 * It talks to this page with postMessage:
 *   editor -> page  {source: 'sih-seat-editor', type: 'ready' | 'save' | 'close', plan?}
 *   page -> editor  {source: 'showishere', type: 'init', plan, venue, date, categories, templates}
 * The venue name and the date come from the event, the seat categories from the date's ticket types, and the
 * editor's Load button offers this event's other dates and the layouts kept on the server.
 */
export default function SeatEditor({ open, plan, venue, dateLabel = '', categories = [], otherMaps = [], onSave, onClose }: {
  open: boolean; plan: SeatPlan | null; venue: string; dateLabel?: string; categories?: SeatTicketCategory[]
  otherMaps?: { label: string; plan: SeatPlan }[]; onSave: (plan: SeatPlan) => void; onClose: () => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const { data: server = [] } = useQuery({ queryKey: ['org', 'seatmap-templates'], queryFn: () => api<SeatTemplate[]>('/org/seatmap-templates'), enabled: open })
  const templates = [
    ...otherMaps.map((m, i) => ({ id: -1 - i, name: `This event · ${m.label}`, venue_name: venue, city: '', seats: seatCount(m.plan), layout: m.plan })),
    ...server,
  ]
  const latest = useRef({ plan, venue, dateLabel, categories, templates, onSave, onClose })
  latest.current = { plan, venue, dateLabel, categories, templates, onSave, onClose }

  useEffect(() => {
    if (!open) return
    const send = () => {
      const { plan: p, venue: v, dateLabel: d, categories: c, templates: t } = latest.current
      frame.current?.contentWindow?.postMessage({ source: 'showishere', type: 'init', plan: p, venue: v, date: d, categories: c, templates: t }, window.location.origin)
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return
      const m = e.data as { source?: string; type?: string; plan?: SeatPlan }
      if (m?.source !== 'sih-seat-editor') return
      if (m.type === 'ready') send()
      else if (m.type === 'save' && m.plan) latest.current.onSave(m.plan)
      else if (m.type === 'close') latest.current.onClose()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [open])

  // Templates may arrive after the editor said it is ready.
  useEffect(() => {
    if (open && server.length) {
      frame.current?.contentWindow?.postMessage({ source: 'showishere', type: 'templates', templates: latest.current.templates }, window.location.origin)
    }
  }, [open, server])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-white" role="dialog" aria-modal="true" aria-label="Seat Map Creator">
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-2 text-sm">
        <span className="font-semibold text-gray-800">Seat Map Creator{venue ? <span className="font-normal text-gray-500"> · {venue}</span> : null}{dateLabel ? <span className="font-normal text-gray-500"> · {dateLabel}</span> : null}</span>
        <span className="flex items-center gap-3">
          <span className="hidden text-xs text-gray-500 md:inline">Draw the layout, then press “Use this seat map”.</span>
          <button type="button" aria-label="Close seat map creator" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100" onClick={onClose}><XLg /></button>
        </span>
      </div>
      <iframe ref={frame} title="Seat map editor" src={SEAT_EDITOR_URL} className="w-full flex-1 border-0" />
    </div>
  )
}
