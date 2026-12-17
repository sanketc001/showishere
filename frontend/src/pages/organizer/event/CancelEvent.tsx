import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { CheckCircleFill, ChevronDown, CloudArrowUp, ExclamationCircleFill, Paperclip, XCircleFill, XLg } from 'react-bootstrap-icons'
import { Modal, Spinner } from '../../../components/ui'
import { api } from '../../../lib/api'
import { useMeta } from '../../../lib/city'
import { useToast } from '../../../lib/toast'
import { orgKeys } from '../shared'
import type { OrgEvent } from '../types'

type CancelRequest = { request_id: string; reason: string; description: string; status: 'pending' | 'approved' | 'rejected'; admin_note: string; created_at: string }
type CancelInfo = { request: CancelRequest | null; reasons: string[]; can_request: boolean }

export default function CancelEvent({ ev }: { ev: OrgEvent }) {
  const { data: meta } = useMeta()
  const { data: info } = useQuery({ queryKey: ['org', 'cancel', ev.id], queryFn: () => api<CancelInfo>(`/org/events/${ev.id}/cancel`) })
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [desc, setDesc] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const qc = useQueryClient()
  const reasons = meta?.cancellation_reasons || info?.reasons || []
  const submit = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('reason', reason)
      fd.append('description', desc)
      if (file) fd.append('attachment', file)
      return api<{ detail: string }>(`/org/events/${ev.id}/cancel`, { body: fd })
    },
    onSuccess: (r) => {
      toast(r.detail)
      setOpen(false); setReason(''); setDesc(''); setFile(null)
      qc.invalidateQueries({ queryKey: ['org', 'cancel', ev.id] })
      qc.invalidateQueries({ queryKey: orgKeys.event(ev.id) })
      qc.invalidateQueries({ queryKey: orgKeys.events })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })
  const pick = (f?: File | null) => {
    if (!f) return
    if (f.size > 5 * 1024 * 1024) return toast('Attachment must be under 5 MB.', 'error')
    if (!/\.(jpe?g|png|pdf)$/i.test(f.name)) return toast('Supported formats: JPG, PNG, PDF.', 'error')
    setFile(f)
  }
  const req = info?.request
  const canRequest = (info?.can_request ?? ev.status === 'live') && req?.status !== 'pending'
  const rid = req && <>Request ID: <b>{req.request_id}</b>.</>
  return (
    <div className="max-w-3xl">
      {!req && (
        <div className="flex flex-col gap-4 rounded-lg border border-red-200 bg-red-50/70 p-5 sm:flex-row sm:items-center">
          <XCircleFill size={32} className="shrink-0 text-red-500" />
          <div className="flex-1">
            <h3 className="text-[15px] font-semibold text-gray-900">Event Cancel</h3>
            <p className="mt-1 text-sm text-gray-600">If you need to cancel this event, please tell us the reason.<br className="hidden sm:block" /> This will help us process your request and keep your attendees informed.</p>
          </div>
          <button className="btn-brand" disabled={!canRequest} onClick={() => setOpen(true)}>Cancel Event</button>
        </div>
      )}
      {req?.status === 'pending' && (
        <div className="flex flex-col gap-4 rounded-lg border border-amber-300 bg-amber-50 p-5 sm:flex-row sm:items-center">
          <ExclamationCircleFill size={30} className="shrink-0 text-amber-500" />
          <div className="flex-1">
            <h3 className="text-[15px] font-semibold text-gray-900">Event Cancel</h3>
            <p className="mt-1 text-sm text-amber-800">Your cancellation request is under review.</p>
            <p className="text-sm text-amber-800">{rid}</p>
          </div>
          <button className="btn cursor-not-allowed bg-gray-200 text-gray-500" disabled>Request Pending</button>
        </div>
      )}
      {req?.status === 'rejected' && (
        <div className="flex flex-col gap-4 rounded-lg border border-red-300 bg-red-100/70 p-5 sm:flex-row sm:items-center">
          <XCircleFill size={30} className="shrink-0 text-red-500" />
          <div className="flex-1">
            <h3 className="text-[15px] font-semibold text-gray-900">Event Cancel</h3>
            <p className="mt-1 text-sm text-red-700">Your cancellation request is rejected.{req.admin_note ? ` Reason: ${req.admin_note}` : ''}</p>
            <p className="text-sm text-red-700">{rid}</p>
          </div>
          <button className="btn-brand" disabled={!canRequest} onClick={() => setOpen(true)}>Cancel Event</button>
        </div>
      )}
      {req?.status === 'approved' && (
        <div className="flex flex-col gap-4 rounded-lg border border-green-300 bg-green-50 p-5 sm:flex-row sm:items-center">
          <CheckCircleFill size={30} className="shrink-0 text-green-500" />
          <div className="flex-1">
            <h3 className="text-[15px] font-semibold text-gray-900">Event Cancel</h3>
            <p className="mt-1 text-sm text-green-800">Your cancellation request is approved. We will inform attendees and generate refund process.</p>
            <p className="text-sm text-green-800">{rid}</p>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Cancel Event" className="max-w-lg">
        <div className="space-y-5 p-5">
          <label className="block">
            <span className="mb-2 block text-sm font-medium">Reason for cancellation <span className="text-red-500">*</span></span>
            <div className="relative">
              <select className="input appearance-none py-3 pr-10" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">Select reason</option>
                {reasons.map((r) => <option key={r}>{r}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium">Description <span className="text-red-500">*</span></span>
            <textarea className="input min-h-28" maxLength={1000} placeholder="Please provide more details about the cancellation..." value={desc} onChange={(e) => setDesc(e.target.value)} />
            <span className="mt-1 block text-right text-xs text-gray-400">{desc.length}/1000</span>
          </label>
          <div>
            <span className="mb-2 block text-sm font-medium">Attachment <span className="font-normal text-gray-500">(optional)</span></span>
            {file ? (
              <div className="flex items-center justify-between rounded-lg border border-gray-200 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 truncate"><Paperclip /> {file.name}</span>
                <button aria-label="Remove attachment" onClick={() => setFile(null)} className="text-gray-500"><XLg /></button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]) }}
                className="flex w-full items-center justify-center gap-3 rounded-lg border-2 border-dashed border-gray-300 px-4 py-5 text-left hover:border-accent"
              >
                <CloudArrowUp size={26} className="text-accent" />
                <span className="text-xs text-accent">Drag and drop files here, or click to upload<br /><span className="text-[11px] text-gray-500">Supported formats: JPG, PNG, PDF (Max 5MB)</span></span>
              </button>
            )}
            <input ref={fileRef} type="file" hidden accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
            <button className="btn-ghost border border-gray-300 px-6" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-brand px-6" disabled={!reason || !desc.trim() || submit.isPending} onClick={() => submit.mutate()}>{submit.isPending ? <Spinner className="h-4 w-4" /> : 'Submit Request'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
