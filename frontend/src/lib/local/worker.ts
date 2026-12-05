/// <reference lib="webworker" />
// Runs the Django backend inside the browser with Pyodide (WebAssembly).

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/'

type Manifest = { version: string; data_version: string; seed_date: string; wheels: string[] }
type Req = { id: number; method: string; path: string; query: string; headers: Record<string, string>; body: ArrayBuffer | null }

const ctx = self as unknown as DedicatedWorkerGlobalScope
let py: any
let handle: any
let syncTimer: ReturnType<typeof setTimeout> | undefined
let syncing = Promise.resolve()

const status = (stage: string, progress: number) => ctx.postMessage({ type: 'status', stage, progress })

function syncfs(populate: boolean) {
  return new Promise<void>((resolve) => py.FS.syncfs(populate, () => resolve()))
}

function scheduleSync() {
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => { syncing = syncing.then(() => syncfs(false)) }, 400)
}

function exists(p: string) {
  try { py.FS.stat(p); return true } catch { return false }
}

async function boot(base: string) {
  status('Loading runtime', 5)
  const { loadPyodide } = await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)
  py = await loadPyodide({ indexURL: PYODIDE_URL })
  status('Loading packages', 30)
  const manifestP = fetch(`${base}py/manifest.json`, { cache: 'no-cache' }).then((r) => r.json() as Promise<Manifest>)
  await py.loadPackage(['micropip', 'sqlite3', 'pillow', 'ssl', 'hashlib'])
  const manifest = await manifestP
  status('Installing Django', 50)
  py.globals.set('WHEELS', py.toPy(manifest.wheels.map((w) => `${base}py/wheels/${w}`)))
  await py.runPythonAsync('import micropip\nawait micropip.install(WHEELS, deps=False)')

  status('Preparing database', 70)
  py.FS.mkdirTree('/data')
  py.FS.mount(py.FS.filesystems.IDBFS, {}, '/data')
  await syncfs(true)
  const current = exists('/data/.version') ? py.FS.readFile('/data/.version', { encoding: 'utf8' }) : ''
  if (current !== manifest.data_version || !exists('/data/db.sqlite3')) {
    const db = new Uint8Array(await (await fetch(`${base}py/db.sqlite3?v=${manifest.version}`)).arrayBuffer())
    py.FS.writeFile('/data/db.sqlite3', db)
    py.FS.writeFile('/data/.anchor', manifest.seed_date)
    py.FS.writeFile('/data/.version', manifest.data_version)
  }
  const zip = await (await fetch(`${base}py/backend.zip?v=${manifest.version}`)).arrayBuffer()
  py.unpackArchive(zip, 'zip', { extractDir: '/app' })

  status('Starting server', 85)
  py.globals.set('STATIC_URL', `${base}django-static/`)
  await py.runPythonAsync(`
import sys
sys.path.insert(0, '/app')
from config.wasm import boot, handle
boot(STATIC_URL)
`)
  handle = py.globals.get('handle')
  await syncfs(false)
  status('Ready', 100)
}

let ready: Promise<void> | null = null

ctx.onmessage = async (e: MessageEvent) => {
  const msg = e.data
  if (msg.type === 'init') {
    ready ??= boot(msg.base).catch((err) => {
      console.error(err); ctx.postMessage({ type: 'fatal', error: String(err?.message || err) })
      throw err
    })
    return
  }
  if (msg.type !== 'request') return
  const req = msg as Req & { type: string }
  try {
    await ready
    const headers = py.toPy(req.headers)
    const body = py.toPy(new Uint8Array(req.body || new ArrayBuffer(0)))
    const result = handle(req.method, req.path, req.query, headers, body)
    headers.destroy(); body.destroy()
    const [st, hdrs, data] = result.toJs({ create_proxies: false })
    result.destroy()
    const bytes: Uint8Array = data instanceof Uint8Array ? data : new Uint8Array(data)
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    ctx.postMessage({ type: 'response', id: req.id, status: st, headers: hdrs, body: buf }, [buf])
    if (req.method !== 'GET' && req.method !== 'HEAD') scheduleSync()
  } catch (err: any) {
    ctx.postMessage({ type: 'response', id: req.id, status: 500, headers: [['Content-Type', 'application/json']], body: new TextEncoder().encode(JSON.stringify({ detail: `Server error: ${String(err?.message || err).slice(-300)}` })).buffer })
  }
}
