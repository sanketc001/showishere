import { useCallback, useEffect, useRef, useState } from 'react'
import { BoxArrowUpRight, ShieldLock } from 'react-bootstrap-icons'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import DocPreview from '../components/DocPreview'
import { Logo, Spinner } from '../components/ui'
import { ADMIN_URL, LOCAL_BACKEND } from '../lib/api'
import { bridgeFetch, LOCAL_ORIGIN } from '../lib/local/bridge'

/**
 * Hosts the Django admin when the backend runs in the browser: pages are
 * rendered into an iframe and every link click / form submit inside it is
 * routed back through the in-browser server.
 */
export default function AdminShell() {
  const loc = useLocation()
  const nav = useNavigate()
  const frame = useRef<HTMLIFrameElement>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [doc, setDoc] = useState<{ url: string; title: string } | null>(null)
  const requestRef = useRef<(path: string, init?: RequestInit, hops?: number) => Promise<void>>(async () => {})
  const djangoPath = () => `${loc.pathname.replace(/^\/admin/, '/admin') || '/admin/'}${loc.search}`

  const render = useCallback((html: string) => {
    const doc = html.replace(/<head([^>]*)>/i, `<head$1><base href="${LOCAL_ORIGIN}/">`)
    const el = frame.current
    if (!el) return
    el.onload = () => {
      const d = el.contentDocument
      if (!d) return
      d.addEventListener('click', (e) => {
        const a = (e.target as HTMLElement).closest('a') as HTMLAnchorElement | null
        if (!a || !a.href || a.href.startsWith('javascript:')) return
        // Uploaded files (KYC documents, agreements) are data: URLs, which browsers won't open
        // from a link – show them in a preview instead.
        if (a.href.startsWith('data:')) {
          e.preventDefault()
          setDoc({ url: a.href, title: (a.textContent || 'Document').trim() })
          return
        }
        if (a.target === '_blank') return
        const url = new URL(a.href)
        if (url.origin !== LOCAL_ORIGIN) return
        if (!url.pathname.startsWith('/admin')) {
          e.preventDefault()
          nav(url.pathname === '/' ? '/' : url.pathname)
          return
        }
        if (url.hash && url.pathname === new URL(d.baseURI).pathname) return
        e.preventDefault()
        nav(url.pathname + url.search)
      })
      d.addEventListener('submit', (e) => {
        e.preventDefault()
        const form = e.target as HTMLFormElement
        const submitter = (e as SubmitEvent).submitter as HTMLElement | null
        const fd = new FormData(form, submitter as HTMLButtonElement | null ?? undefined)
        const current = window.location.pathname.slice(import.meta.env.BASE_URL.length - 1) + window.location.search
        const action = new URL(form.getAttribute('action') ?? '', LOCAL_ORIGIN + current)
        if ((form.method || 'get').toLowerCase() === 'get') {
          const params = new URLSearchParams()
          fd.forEach((v, k) => typeof v === 'string' && params.append(k, v))
          nav(`${action.pathname}?${params}`)
        } else {
          void requestRef.current(action.pathname + action.search, { method: 'POST', body: fd })
        }
      })
    }
    el.srcdoc = doc
  }, [nav]) // eslint-disable-line react-hooks/exhaustive-deps

  const request = useCallback(async (path: string, init: RequestInit = {}, hops = 0): Promise<void> => {
    setLoading(true)
    setError('')
    try {
      const res = await bridgeFetch(path, { ...init, redirect: 'manual' })
      const location = res.headers.get('Location')
      if (res.status >= 300 && res.status < 400 && location && hops < 5) {
        const next = new URL(location, LOCAL_ORIGIN)
        if (!next.pathname.startsWith('/admin')) { nav(next.pathname); return }
        const target = next.pathname + next.search
        if (target !== djangoPath()) nav(target, { replace: init.method === 'POST' })
        else await requestRef.current(target, {}, hops + 1)
        return
      }
      const type = res.headers.get('Content-Type') || ''
      if (type.includes('text/html')) {
        let html = await res.text()
        // Scripts served by Django itself (e.g. the JS translation catalog) can't be
        // fetched by the iframe, so inline them.
        const local = Array.from(html.matchAll(/<script([^>]*)\ssrc="(\/[^"]+)"([^>]*)><\/script>/g))
        for (const m of local) {
          try {
            const js = await (await bridgeFetch(m[2])).text()
            const inline = `<script${m[1]}${m[3]}>${js.replace(/<\/script/gi, '<\\/script')}</script>`
            html = html.replace(m[0], () => inline)
          } catch { /* keep original tag */ }
        }
        render(html)
      } else {
        const blob = await res.blob()
        const name = /filename="?([^";]+)/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'download'
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = name
        a.click()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [render, nav]) // eslint-disable-line react-hooks/exhaustive-deps

  requestRef.current = request

  useEffect(() => {
    if (LOCAL_BACKEND) void request(djangoPath())
  }, [loc.pathname, loc.search]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!LOCAL_BACKEND) window.location.replace(ADMIN_URL)
  }, [])

  if (!LOCAL_BACKEND) return null

  return (
    <div className="flex h-screen flex-col bg-white">
      <div className="flex items-center gap-3 border-b border-line px-4 py-2 text-xs">
        <Link to="/"><Logo size="sm" /></Link>
        <span className="flex items-center gap-1.5 rounded-full bg-tint px-2.5 py-1 text-brand"><ShieldLock /> Admin</span>
        <span className="hidden text-muted md:inline">Sign in with your admin account to manage events, bookings, artists, organizers, KYC, coupons and payouts.</span>
        {loading && <Spinner className="ml-auto h-4 w-4 text-accent" />}
        <Link to="/" className={`${loading ? '' : 'ml-auto'} flex items-center gap-1 text-accent`}>Open site <BoxArrowUpRight size={10} /></Link>
      </div>
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-600">{error}</p>}
      <iframe ref={frame} title="ShowIsHere admin" className="w-full flex-1 border-0" />
      <DocPreview url={doc?.url || null} title={doc?.title || ''} onClose={() => setDoc(null)} />
    </div>
  )
}
