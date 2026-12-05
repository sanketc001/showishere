const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Parse 'YYYY-MM-DD' as a local date (no TZ shift). */
export function parseDate(d: string): Date {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, day)
}

export function time12(t?: string | null, compact = false): string {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const hh = h % 12 || 12
  const s = `${compact ? hh : String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  return compact ? `${s}${ap}` : `${s} ${ap}`
}

export const dayShort = (d: string) => DAYS[parseDate(d).getDay()]
export const monthShort = (d: string) => MONTHS[parseDate(d).getMonth()]
export const monthLong = (d: string) => MONTHS_LONG[parseDate(d).getMonth()]
export const dayNum = (d: string) => parseDate(d).getDate()

/** 'Thu, 24 Sep' */
export function dateShort(d: string) {
  const x = parseDate(d)
  return `${DAYS[x.getDay()]}, ${x.getDate()} ${MONTHS[x.getMonth()]}`
}

/** 'Sat, 26 Sep, 2026' */
export function dateLong(d: string) {
  const x = parseDate(d)
  return `${DAYS[x.getDay()]}, ${x.getDate()} ${MONTHS[x.getMonth()]}, ${x.getFullYear()}`
}

/** 'Thu, 24 Sep - Sun, 4 Oct, 10:00AM' */
export function dateRange(start?: { date: string; time: string } | null, end?: { date: string } | null) {
  if (!start) return 'Date to be announced'
  const a = dateShort(start.date)
  const tail = `, ${time12(start.time, true)}`
  if (!end || end.date === start.date) return a + tail
  return `${a} - ${dateShort(end.date)}${tail}`
}

/** 'Sun, 6 Sep - 8 Sep 2026' */
export function dateRangeYear(start?: string, end?: string) {
  if (!start) return ''
  const a = parseDate(start)
  const head = `${DAYS[a.getDay()]}, ${a.getDate()} ${MONTHS[a.getMonth()]}`
  if (!end || end === start) return `${head} ${a.getFullYear()}`
  const b = parseDate(end)
  return `${head} - ${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`
}

export function dateTimeLabel(iso: string) {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} • ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function clockTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase()
}

export function inr(v: number | string | null | undefined, decimals = 0) {
  const n = Number(v || 0)
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

export function inr2(v: number | string | null | undefined) {
  return inr(v, 2)
}

export function duration(mins: number) {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return [h ? `${h} Hour${h > 1 ? 's' : ''}` : '', m ? `${m} Minute${m > 1 ? 's' : ''}` : ''].filter(Boolean).join(' ') || '—'
}

export function initials(name?: string | null) {
  return (name || 'G').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || 'G'
}

export function compact(n: number) {
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

export function todayISO(offset = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const asset = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`
