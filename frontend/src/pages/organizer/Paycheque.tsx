import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useRef, useState } from 'react'
import { ArrowClockwise, ArrowDownUp, CalendarCheck, ChevronDown, Download, QuestionCircle, Search } from 'react-bootstrap-icons'
import { Modal, PageLoader, Pagination, Spinner } from '../../components/ui'
import { api, download, qs } from '../../lib/api'
import { dateTimeLabel, inr } from '../../lib/format'
import { useToast } from '../../lib/toast'
import { Tabs, timeAgo, useOrgProfile } from './shared'
import type { PageMeta } from './types'

type Wallet = { total_balance: number; funds_available: number; in_progress: number; recent_payouts: { date: string; amount: number; status: string }[] }
type Txn = { id: number; date: string; category: string; txn_id: string; status: string; status_label: string; amount: string; note: string }
type TxnResp = { results: Txn[]; meta: PageMeta; months: string[]; updated_at: string }

const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function Help({ text }: { text: string }) {
  return <span title={text} className="cursor-help text-gray-500"><QuestionCircle size={14} /></span>
}

export default function Paycheque() {
  const toast = useToast()
  const qc = useQueryClient()
  const listRef = useRef<HTMLDivElement>(null)
  const { data: profile } = useOrgProfile()
  const [tab, setTab] = useState<'all' | 'sent' | 'received'>('all')
  const [q, setQ] = useState('')
  const [range, setRange] = useState('30')
  const [month, setMonth] = useState('')
  const [sort, setSort] = useState('-created_at')
  const [page, setPage] = useState(1)
  const [stmtMonth, setStmtMonth] = useState('')
  const [payOpen, setPayOpen] = useState(false)
  const [amount, setAmount] = useState('')

  const wallet = useQuery({ queryKey: ['org', 'wallet'], queryFn: () => api<Wallet>('/org/wallet') })
  const params = { tab: tab === 'all' ? '' : tab, q, range: month ? '' : range === 'all' ? '' : range, month, sort, page }
  const txns = useQuery({
    queryKey: ['org', 'txns', params],
    queryFn: () => api<TxnResp>(`/org/transactions${qs(params)}`),
    placeholderData: keepPreviousData,
  })
  const payout = useMutation({
    mutationFn: () => api<{ detail: string }>('/org/payouts', { body: { amount: Number(amount) } }),
    onSuccess: (r) => {
      toast(r.detail)
      setPayOpen(false)
      qc.invalidateQueries({ queryKey: ['org', 'wallet'] })
      qc.invalidateQueries({ queryKey: ['org', 'txns'] })
    },
    onError: (e: Error) => toast(e.message, 'error'),
  })

  const toggleSort = (field: string) => { setSort(sort === field ? `-${field}` : field); setPage(1) }
  const SortTh = ({ field, label, right }: { field: string; label: string; right?: boolean }) => (
    <th className={clsx('px-3 py-3 font-semibold', right && 'text-right')}>
      <button onClick={() => toggleSort(field)} className={clsx('inline-flex items-center gap-1.5', sort.replace('-', '') === field && 'text-accent')}>{label} <ArrowDownUp size={11} /></button>
    </th>
  )

  if (wallet.isLoading) return <PageLoader />
  const w = wallet.data
  const months = txns.data?.months || []
  return (
    <div>
      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr_1.2fr]">
        <div className="rounded-lg border border-blue-200 bg-tint p-7">
          <p className="flex items-center gap-2 text-lg text-gray-800">Total Balance <Help text="All earnings from paid bookings minus completed payouts and refunds." /></p>
          <p className="mt-2 text-4xl font-semibold tracking-tight text-gray-900">{inr(w?.total_balance, 2)}</p>
          <button className="mt-3 text-[15px] font-medium text-accent underline underline-offset-2" onClick={() => listRef.current?.scrollIntoView({ behavior: 'smooth' })}>View Transaction</button>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-7">
          <p className="flex items-center gap-2 text-lg text-gray-800">Funds Available <Help text="Balance you can withdraw now (excludes payouts in progress)." /></p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{inr(w?.funds_available, 2)}</p>
          <button
            className="mt-4 rounded-md bg-gray-700 px-5 py-2 text-sm text-white hover:bg-gray-800 disabled:opacity-50"
            disabled={!w?.funds_available}
            onClick={() => { setAmount(String(w?.funds_available || '')); setPayOpen(true) }}
          >Request Payment</button>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-7">
          <p className="flex items-center gap-2 text-lg text-gray-800">Recent Payouts <Help text="Latest transfers to your bank account." /></p>
          <div className="mt-3 divide-y divide-gray-200">
            {!w?.recent_payouts.length && <p className="py-3 text-sm text-gray-400">No payouts yet.</p>}
            {w?.recent_payouts.map((p, i) => (
              <div key={i} className="flex items-center justify-between py-3">
                <span className="text-sm text-gray-500">On {new Date(p.date).toLocaleDateString('en-GB').replace(/\//g, '.')}</span>
                <span className="text-lg font-semibold">{inr(p.amount, 2)}{p.status !== 'success' && <span className="ml-2 text-[10px] font-medium text-orange-500">In progress</span>}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div ref={listRef} className="mt-8 rounded-lg border border-gray-200 bg-white p-4 md:p-5">
        <h2 className="text-lg font-semibold">Transaction List</h2>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <Tabs
            value={tab}
            onChange={(v) => { setTab(v); setPage(1) }}
            tabs={[{ value: 'all', label: 'All Transaction' }, { value: 'sent', label: 'Money Sent' }, { value: 'received', label: 'Money Received' }]}
            className="border-b-0"
          />
          <button onClick={() => txns.refetch()} className="flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1.5 text-[11px] text-gray-500 hover:bg-gray-200">
            Last updated - {timeAgo(txns.data?.updated_at)} <ArrowClockwise className={clsx(txns.isFetching && 'animate-spin')} />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <label className="flex w-full items-center gap-2 rounded-md border border-gray-200 px-3 py-2 text-sm sm:w-56">
            <Search className="text-gray-400" />
            <input className="w-full text-xs outline-none" placeholder="Search Transaction ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          </label>
          <div className="relative">
            <select className="appearance-none rounded-md border border-gray-200 py-2 pl-3 pr-8 text-xs font-medium" value={range} onChange={(e) => { setRange(e.target.value); setMonth(''); setPage(1) }} aria-label="Date range">
              <option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="90">Last 90 Days</option><option value="all">All time</option>
            </select>
            <ChevronDown size={10} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
          <div className="relative">
            <CalendarCheck className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" size={13} />
            <select className="appearance-none rounded-md border border-accent/60 py-2 pl-8 pr-8 text-xs font-medium" value={month} onChange={(e) => { setMonth(e.target.value); setPage(1) }} aria-label="Select month">
              <option value="">Select Month</option>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            <ChevronDown size={10} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className={clsx('w-full min-w-[720px] text-left text-sm', txns.isFetching && 'opacity-60')}>
            <thead className="text-xs text-gray-800">
              <tr>
                <SortTh field="created_at" label="Transaction Date" />
                <SortTh field="category" label="Category" />
                <SortTh field="txn_id" label="Transaction ID" />
                <SortTh field="status" label="Status" />
                <SortTh field="amount" label="Amount" right />
              </tr>
            </thead>
            <tbody>
              {txns.data?.results.map((t) => (
                <tr key={t.id} className="border-t border-gray-100">
                  <td className="px-3 py-3 text-gray-500">{dateTimeLabel(t.date)}</td>
                  <td className="px-3 py-3 text-gray-700" title={t.note}>{t.category}</td>
                  <td className="px-3 py-3 text-gray-700">{t.txn_id}</td>
                  <td className="px-3 py-3">
                    <span className={clsx('rounded-md px-2 py-1 text-xs font-medium', t.status === 'success' ? 'bg-green-50 text-green-600' : t.status === 'failed' ? 'bg-red-50 text-red-500' : 'bg-orange-50 text-orange-500')}>{t.status_label}</span>
                  </td>
                  <td className={clsx('px-3 py-3 text-right font-medium', t.category.includes('Receive') || t.category.includes('Top') ? 'text-gray-800' : 'text-gray-600')}>
                    {t.category.includes('Receive') || t.category.includes('Top') ? '+' : '−'}{inr(t.amount, 2)}
                  </td>
                </tr>
              ))}
              {txns.data && !txns.data.results.length && <tr><td colSpan={5} className="py-10 text-center text-sm text-muted">No transactions for these filters.</td></tr>}
            </tbody>
          </table>
        </div>
        {txns.data && txns.data.meta.total > 0 && (
          <div className="mt-4"><Pagination page={txns.data.meta.page} pages={txns.data.meta.pages} total={txns.data.meta.total} size={txns.data.meta.size} onChange={setPage} /></div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          className="inline-flex items-center gap-3 rounded-md border-2 border-accent/50 bg-white px-5 py-2.5 text-[15px] font-semibold text-gray-800 hover:bg-tint"
          onClick={() => download(`/org/statement${qs({ month: stmtMonth, tab: tab === 'all' ? '' : tab })}`, `statement${stmtMonth ? '-' + stmtMonth : ''}.csv`).catch((e) => toast(e.message, 'error'))}
        >
          <Download size={18} /> Download Statement
        </button>
        <div className="relative">
          <CalendarCheck className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-700" />
          <select className="h-full appearance-none rounded-md border-2 border-accent/30 bg-white py-2.5 pl-9 pr-9 text-sm" value={stmtMonth} onChange={(e) => setStmtMonth(e.target.value)} aria-label="Statement month">
            <option value="">All months</option>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <ChevronDown size={12} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Request Payment" className="max-w-sm">
        <div className="space-y-4 p-5">
          {profile?.kyc_status !== 'approved' && <p className="rounded-md bg-amber-50 p-3 text-xs text-amber-700">Payouts are available once your KYC is approved.</p>}
          <p className="text-sm text-gray-600">Available: <b>{inr(w?.funds_available, 2)}</b></p>
          <label className="block"><span className="label">Amount (₹)</span>
            <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          </label>
          {profile && <p className="text-xs text-gray-500">To: {profile.bank_account_name || '—'} · A/c ••••{profile.bank_account_number.slice(-4)} · {profile.bank_ifsc}</p>}
          <button className="btn-accent w-full" disabled={!Number(amount) || Number(amount) > (w?.funds_available || 0) || payout.isPending} onClick={() => payout.mutate()}>
            {payout.isPending ? <Spinner className="h-4 w-4" /> : 'Request payout'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
