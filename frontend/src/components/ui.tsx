import clsx from 'clsx'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, XLg } from 'react-bootstrap-icons'
import { Link } from 'react-router-dom'
import { asset, initials } from '../lib/format'

export function Logo({ className = '', invert = false, text = true, size = 'md' }: { className?: string; invert?: boolean; text?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const h = size === 'sm' ? 'h-6' : size === 'lg' ? 'h-10' : 'h-8'
  return (
    <span className={clsx('inline-flex items-center gap-2', className)}>
      <img src={asset(invert ? 'brand/logo-invert.png' : 'brand/logo.png')} alt="" className={clsx(h, 'w-auto')} />
      {text && (
        <span className={clsx('font-medium tracking-tight', invert ? 'text-white' : 'text-ink', size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-[19px]')}>
          showishere
        </span>
      )}
    </span>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={clsx('inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent', className)} aria-label="Loading" />
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-muted">
      <Spinner className="h-8 w-8 text-accent" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex min-h-[30vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm text-red-600">{message}</p>
      {onRetry && <button className="btn-outline" onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function Modal({
  open, onClose, children, className = '', title, sheet = false, hideClose = false,
}: { open: boolean; onClose: () => void; children: ReactNode; className?: string; title?: ReactNode; sheet?: boolean; hideClose?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className={clsx('animate-fade fixed inset-0 z-[80] flex bg-black/45', sheet ? 'items-end justify-center md:items-center' : 'items-center justify-center p-4')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        className={clsx(
          'animate-slide-up relative max-h-[92vh] w-full overflow-y-auto bg-white shadow-lift',
          // A width passed in className replaces the default one (both classes together would let
          // the CSS order decide, and max-w-lg won – wide dialogs stayed 512px).
          sheet ? 'rounded-t-2xl md:max-w-md md:rounded-2xl' : clsx('rounded-xl', !/(^|\s)max-w-/.test(className) && 'max-w-lg'),
          className,
        )}
      >
        {(title || !hideClose) && (
          <div className={clsx('flex items-center justify-between', title ? 'border-b border-line px-5 py-4' : 'absolute right-3 top-3 z-10')}>
            {title && <h3 className="text-lg font-semibold">{title}</h3>}
            {!hideClose && (
              <button aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100">
                <XLg size={16} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

export function Avatar({ src, name, size = 40, className = '' }: { src?: string | null; name?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return <img src={src} alt={name || ''} onError={() => setFailed(true)} style={{ width: size, height: size }} className={clsx('rounded-full object-cover', className)} />
  }
  return (
    <span style={{ width: size, height: size, fontSize: size * 0.38 }} className={clsx('inline-flex items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-600', className)}>
      {initials(name)}
    </span>
  )
}

export function OtpInput({ value, onChange, length = 6, autoFocus = true }: { value: string; onChange: (v: string) => void; length?: number; autoFocus?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => { if (autoFocus) refs.current[0]?.focus() }, [autoFocus])
  const set = (i: number, ch: string) => {
    const arr = value.padEnd(length, ' ').split('')
    arr[i] = ch || ' '
    onChange(arr.join('').replace(/\s+$/, '').replace(/ /g, ''))
  }
  return (
    <div className="flex justify-between gap-2" onPaste={(e) => {
      const t = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
      if (t) { e.preventDefault(); onChange(t); refs.current[Math.min(t.length, length - 1)]?.focus() }
    }}>
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el }}
          inputMode="numeric"
          aria-label={`Digit ${i + 1}`}
          maxLength={1}
          value={value[i] || ''}
          onChange={(e) => {
            const ch = e.target.value.replace(/\D/g, '').slice(-1)
            set(i, ch)
            if (ch && i < length - 1) refs.current[i + 1]?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i] && i > 0) refs.current[i - 1]?.focus()
          }}
          className="h-11 w-10 rounded-md border border-gray-300 text-center text-lg font-semibold focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
      ))}
    </div>
  )
}

export function Pagination({ page, pages, onChange, total, size }: { page: number; pages: number; onChange: (p: number) => void; total?: number; size?: number }) {
  if (pages <= 1 && !total) return null
  const nums: (number | '…')[] = []
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i)
    else if (nums[nums.length - 1] !== '…') nums.push('…')
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 text-sm">
      <button className="grid h-8 w-8 place-items-center rounded-md border border-line disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <ChevronLeft size={12} />
      </button>
      {nums.map((n, i) => n === '…' ? <span key={`e${i}`} className="px-1 text-muted">…</span> : (
        <button key={n} onClick={() => onChange(n)} className={clsx('h-8 min-w-8 rounded-md border px-2', n === page ? 'border-accent bg-accent text-white' : 'border-line hover:bg-gray-50')}>{n}</button>
      ))}
      <button className="grid h-8 w-8 place-items-center rounded-md border border-line disabled:opacity-40" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
        <ChevronRight size={12} />
      </button>
      {total !== undefined && size && <span className="ml-2 text-xs text-muted">{Math.min(total, (page - 1) * size + 1)} - {Math.min(total, page * size)} of {total}</span>}
    </div>
  )
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    paid: 'bg-green-50 text-green-600', success: 'bg-green-50 text-green-600', live: 'bg-green-50 text-green-600',
    cancelled: 'bg-red-50 text-red-500', failed: 'bg-red-50 text-red-500', rejected: 'bg-red-50 text-red-500',
    pending: 'bg-orange-50 text-orange-500', progress: 'bg-orange-50 text-orange-500', refunded: 'bg-gray-100 text-gray-600',
  }
  const label: Record<string, string> = { progress: 'In Progress' }
  return <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize', map[status] || 'bg-gray-100 text-gray-600')}>• {label[status] || status}</span>
}

export function EmptyBox({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action}
    </div>
  )
}

export function BackLink({ to, label }: { to: string; label?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
      <ChevronLeft size={14} /> {label || 'Back'}
    </Link>
  )
}

export function Field({ label, required, hint, children, className = '' }: { label: string; required?: boolean; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      <span className="label">
        {label} {hint && <span className="font-normal text-gray-400">({hint})</span>} {required && <span className="text-red-500">*</span>}
      </span>
      {children}
    </label>
  )
}

export function IndiaFlag({ className = 'h-3 w-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 20" className={clsx('inline-block shrink-0 rounded-[2px] shadow-[0_0_0_0.5px_rgba(0,0,0,.15)]', className)} aria-hidden="true">
      <rect width="30" height="20" fill="#fff" />
      <rect width="30" height="6.67" fill="#ff9933" />
      <rect y="13.33" width="30" height="6.67" fill="#138808" />
      <circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" strokeWidth="0.6" />
      <circle cx="15" cy="10" r="0.6" fill="#000080" />
    </svg>
  )
}
