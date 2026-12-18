import { useEffect, useMemo, useState } from 'react'
import { BoxArrowUpRight, Download } from 'react-bootstrap-icons'
import { Modal } from './ui'

/** A blob: URL for a data: URL (browsers refuse to open data: URLs in a new tab or a PDF frame). */
export function blobUrl(url: string) {
  if (!url.startsWith('data:')) return url
  const [head, body] = url.split(',', 2)
  const mime = /data:([^;,]+)/.exec(head)?.[1] || 'application/octet-stream'
  const bin = head.includes(';base64') ? atob(body) : decodeURIComponent(body)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: mime }))
}

export function isPdf(url: string, name = '') {
  return /^data:application\/pdf/i.test(url) || /\.pdf(\?|#|$)/i.test(url) || /\.pdf$/i.test(name)
}

/** Shows an uploaded document (image or PDF) in a dialog, with open-in-new-tab and download. */
export default function DocPreview({ url, title, fileName, onClose }: { url: string | null; title: string; fileName?: string; onClose: () => void }) {
  const src = useMemo(() => (url ? blobUrl(url) : ''), [url])
  const [failedUrl, setFailedUrl] = useState('')
  const failed = !!url && failedUrl === url
  useEffect(() => () => { if (src.startsWith('blob:')) URL.revokeObjectURL(src) }, [src])
  const pdf = !!url && isPdf(url, fileName)
  const name = fileName || (pdf ? 'document.pdf' : 'document.jpg')
  return (
    <Modal open={!!url} onClose={onClose} title={title} className="max-w-4xl">
      {url && (
        <div className="p-4" data-testid="doc-preview">
          <div className="mb-3 flex justify-end gap-2 text-xs">
            <a href={src} target="_blank" rel="noreferrer" className="btn-outline py-1.5 text-xs"><BoxArrowUpRight size={11} /> Open in new tab</a>
            <a href={src} download={name} className="btn-outline py-1.5 text-xs"><Download size={11} /> Download</a>
          </div>
          {pdf ? (
            <iframe title={title} src={src} className="h-[70vh] w-full rounded-md border border-gray-200" />
          ) : failed ? (
            <p className="rounded-md bg-gray-50 p-8 text-center text-sm text-gray-500">This file can't be previewed – download it to view.</p>
          ) : (
            <img src={src} alt={title} onError={() => setFailedUrl(url)} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-md border border-gray-200 object-contain" />
          )}
        </div>
      )}
    </Modal>
  )
}
