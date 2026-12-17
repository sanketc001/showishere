// Main-thread side of the in-browser backend: turns fetch-style calls into
// messages for the Pyodide worker and keeps a cookie jar for Django sessions.

export const LOCAL_ORIGIN = 'http://showishere.local'

type Status = { stage: string; progress: number; error?: string }
type Pending = { resolve: (r: Response) => void; reject: (e: Error) => void }

let worker: Worker | null = null
let seq = 0
const pending = new Map<number, Pending>()
let status: Status = { stage: 'Starting', progress: 0 }
const listeners = new Set<(s: Status) => void>()
const JAR_KEY = 'sih_cookies'

function emit(s: Status) {
  status = s
  // Read by the end-to-end tests to know when the in-browser server can take requests.
  document.documentElement.dataset.backend = s.error ? 'error' : s.progress >= 100 ? 'ready' : 'booting'
  listeners.forEach((l) => l(s))
}

export function onStatus(fn: (s: Status) => void) {
  listeners.add(fn)
  fn(status)
  return () => { listeners.delete(fn) }
}

function jar(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(JAR_KEY) || '{}') } catch { return {} }
}

function storeCookies(headers: [string, string][]) {
  const j = jar()
  let changed = false
  headers.filter(([k]) => k.toLowerCase() === 'set-cookie').forEach(([, v]) => {
    const [pair, ...attrs] = v.split(';')
    const idx = pair.indexOf('=')
    const name = pair.slice(0, idx).trim()
    const value = pair.slice(idx + 1).trim()
    const expired = attrs.some((a) => {
      const [k, val] = a.trim().split('=')
      if (k.toLowerCase() === 'max-age') return Number(val) <= 0
      if (k.toLowerCase() === 'expires') return new Date(val).getTime() < Date.now()
      return false
    })
    if (expired || value === '""' || value === '') delete j[name]
    else j[name] = value
    changed = true
  })
  if (changed) localStorage.setItem(JAR_KEY, JSON.stringify(j))
}

export function startLocalBackend() {
  if (worker) return
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data
    if (m.type === 'status') emit({ stage: m.stage, progress: m.progress })
    else if (m.type === 'fatal') {
      emit({ stage: 'Failed to start', progress: 0, error: m.error })
      pending.forEach((p) => p.reject(new Error('The in-browser server failed to start. Please refresh the page.')))
      pending.clear()
    } else if (m.type === 'response') {
      const p = pending.get(m.id)
      if (!p) return
      pending.delete(m.id)
      const headers = m.headers as [string, string][]
      storeCookies(headers)
      const h = new Headers()
      headers.forEach(([k, v]) => { if (k.toLowerCase() !== 'set-cookie') h.append(k, v) })
      const nullBody = [101, 204, 205, 304].includes(m.status)
      p.resolve(new Response(nullBody ? null : m.body, { status: m.status, headers: h }))
    }
  }
  const base = new URL(import.meta.env.BASE_URL, window.location.origin).href
  worker.postMessage({ type: 'init', base })
}

export async function bridgeFetch(input: string, init: RequestInit = {}): Promise<Response> {
  startLocalBackend()
  if (status.error) throw new Error('The in-browser server failed to start. Please refresh the page.')
  const url = new URL(input, LOCAL_ORIGIN)
  const req = new Request(url.href, init)
  const body = ['GET', 'HEAD'].includes(req.method) ? null : await req.arrayBuffer()
  const headers: Record<string, string> = {}
  req.headers.forEach((v, k) => { headers[k] = v })
  const cookies = Object.entries(jar()).map(([k, v]) => `${k}=${v}`).join('; ')
  if (cookies) headers.cookie = cookies
  const id = ++seq
  return new Promise<Response>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker!.postMessage(
      { type: 'request', id, method: req.method, path: decodeURIComponent(url.pathname), query: url.search.slice(1), headers, body },
      body ? [body] : [],
    )
  })
}
