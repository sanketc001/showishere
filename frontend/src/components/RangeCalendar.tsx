import clsx from 'clsx'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'react-bootstrap-icons'
import { parseDate } from '../lib/format'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function RangeCalendar({ from, to, onDone, onClear }: { from?: string; to?: string; onDone: (from: string, to: string) => void; onClear: () => void }) {
  const init = from ? parseDate(from) : new Date()
  const [view, setView] = useState(new Date(init.getFullYear(), init.getMonth(), 1))
  const [a, setA] = useState<string | undefined>(from)
  const [b, setB] = useState<string | undefined>(to)
  const today = iso(new Date())
  const start = new Date(view)
  start.setDate(1 - ((view.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })

  const pick = (d: string) => {
    if (!a || (a && b)) { setA(d); setB(undefined) }
    else if (d < a) { setB(a); setA(d) }
    else setB(d)
  }
  return (
    <div className="w-[260px] rounded-lg border border-line bg-white p-3 shadow-lift">
      <div className="mb-2 flex items-center justify-between text-xs font-medium">
        <button aria-label="Previous month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} className="rounded p-1 hover:bg-gray-100"><ChevronLeft size={12} /></button>
        {MONTHS[view.getMonth()]} {view.getFullYear()}
        <button aria-label="Next month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))} className="rounded p-1 hover:bg-gray-100"><ChevronRight size={12} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] text-gray-400">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="py-1">{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[11px]">
        {days.map((d) => {
          const s = iso(d)
          const inMonth = d.getMonth() === view.getMonth()
          const past = s < today
          const isEnd = s === a || s === b
          const inRange = a && b && s > a && s < b
          return (
            <button
              key={s}
              disabled={past}
              onClick={() => pick(s)}
              className={clsx(
                'mx-auto h-7 w-7 rounded-md',
                !inMonth && 'text-gray-300',
                past && 'text-gray-300',
                isEnd && 'bg-primary text-white',
                inRange && 'bg-tint text-primary',
                !isEnd && !inRange && !past && 'hover:bg-gray-100',
              )}
            >
              {d.getDate()}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <button onClick={() => { setA(undefined); setB(undefined); onClear() }} className="text-xs text-gray-600 hover:text-ink">Clear</button>
        <button disabled={!a} onClick={() => a && onDone(a, b || a)} className="rounded-md bg-primary px-4 py-1.5 text-xs text-white disabled:opacity-50">Done</button>
      </div>
    </div>
  )
}
