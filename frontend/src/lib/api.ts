import { bridgeFetch, LOCAL_ORIGIN } from './local/bridge'

const REMOTE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
/** No API URL configured: the Django backend runs inside the browser (WebAssembly). */
export const LOCAL_BACKEND = !REMOTE || REMOTE === 'local'
export const API_URL = LOCAL_BACKEND ? LOCAL_ORIGIN : REMOTE
if (!LOCAL_BACKEND) document.documentElement.dataset.backend = 'remote'
const http: (url: string, init?: RequestInit) => Promise<Response> = LOCAL_BACKEND ? bridgeFetch : (url, init) => fetch(url, init)
/** Where the Django admin lives: the in-app shell when local, the API host otherwise. */
export const ADMIN_URL = LOCAL_BACKEND ? `${import.meta.env.BASE_URL}admin/` : `${REMOTE}/admin/`
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

const ACCESS = 'sih_access'
const REFRESH = 'sih_refresh'
const STAFF = 'sih_staff_token'

export const tokens = {
  get access() { return localStorage.getItem(ACCESS) },
  get refresh() { return localStorage.getItem(REFRESH) },
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS, access)
    if (refresh) localStorage.setItem(REFRESH, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS)
    localStorage.removeItem(REFRESH)
  },
  get staff() { return localStorage.getItem(STAFF) },
  setStaff(t: string | null) { if (t) localStorage.setItem(STAFF, t); else localStorage.removeItem(STAFF) },
}

export class ApiError extends Error {
  status: number
  data: unknown
  constructor(message: string, status: number, data: unknown) {
    super(message)
    this.status = status
    this.data = data
  }
}

function messageFrom(data: unknown, fallback: string): string {
  if (!data) return fallback
  if (typeof data === 'string') return data
  if (typeof data === 'object') {
    const d = data as Record<string, unknown>
    if (typeof d.detail === 'string') return d.detail
    if (Array.isArray(d.non_field_errors)) return String(d.non_field_errors[0])
    const first = Object.entries(d)[0]
    if (first) {
      const [k, v] = first
      const msg = Array.isArray(v) ? v[0] : v
      return k === 'detail' ? String(msg) : `${k.replace(/_/g, ' ')}: ${String(msg)}`
    }
  }
  return fallback
}

let refreshing: Promise<boolean> | null = null
async function refreshAccess(): Promise<boolean> {
  const refresh = tokens.refresh
  if (!refresh) return false
  refreshing ??= http(`${API_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  })
    .then(async (r) => {
      if (!r.ok) return false
      const d = await r.json()
      tokens.set(d.access, d.refresh)
      return true
    })
    .catch(() => false)
    .finally(() => { setTimeout(() => { refreshing = null }, 0) })
  return refreshing
}

type Options = {
  method?: string
  body?: unknown
  staff?: boolean
  raw?: boolean
  signal?: AbortSignal
}

export async function api<T = any>(path: string, opts: Options = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = {}
  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData
  if (opts.body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (opts.staff) {
    if (tokens.staff) headers['X-Staff-Token'] = tokens.staff
  } else if (tokens.access) {
    headers.Authorization = `Bearer ${tokens.access}`
  }
  let res: Response
  try {
    res = await http(`${API_URL}/api${path}`, {
      method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
      signal: opts.signal,
    })
  } catch {
    throw new ApiError('Unable to reach the server. Please check your connection and try again.', 0, null)
  }
  if (res.status === 401 && !opts.staff && retry && tokens.refresh) {
    if (await refreshAccess()) return api<T>(path, opts, false)
    tokens.clear()
    window.dispatchEvent(new Event('sih:logout'))
  }
  if (opts.raw) {
    if (!res.ok) {
      let data: unknown = null
      try { data = await res.json() } catch { /* binary */ }
      throw new ApiError(messageFrom(data, 'Download failed.'), res.status, data)
    }
    return res as unknown as T
  }
  if (res.status === 204) return undefined as T
  let data: unknown = null
  try { data = await res.json() } catch { data = null }
  if (!res.ok) throw new ApiError(messageFrom(data, `Request failed (${res.status})`), res.status, data)
  return data as T
}

/** Download an authenticated file (PDF / XLSX / CSV). */
export async function download(path: string, filename: string, staff = false) {
  const res = await api<Response>(path, { raw: true, staff })
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function qs(params: Record<string, string | number | boolean | undefined | null | string[]>) {
  const p = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '' || v === false) return
    if (Array.isArray(v)) { if (v.length) p.set(k, v.join(',')) } else p.set(k, String(v))
  })
  const s = p.toString()
  return s ? `?${s}` : ''
}
