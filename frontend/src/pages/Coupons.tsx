import { useQuery } from '@tanstack/react-query'
import { Copy, Tag } from 'react-bootstrap-icons'
import { Link } from 'react-router-dom'
import { EmptyBox, PageLoader } from '../components/ui'
import { api, qs } from '../lib/api'
import { useCity } from '../lib/city'
import { inr } from '../lib/format'
import { useToast } from '../lib/toast'

type Coupon = { id: number; name: string; code: string; percent: string | null; amount: string | null; valid_till: string | null; event: { title: string; slug: string } }

export default function Coupons() {
  const { citySlug, city } = useCity()
  const toast = useToast()
  const { data, isLoading } = useQuery({ queryKey: ['coupons', citySlug], queryFn: () => api<Coupon[]>(`/coupons${qs({ city: citySlug })}`) })
  return (
    <div className="bg-page px-4 py-10 md:py-14">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-2xl font-semibold">Coupons &amp; Offers</h1>
        <p className="mt-1 text-sm text-muted">Save on your next experience in {city?.name || 'your city'}. Apply the code at checkout.</p>
        <div className="mt-6">
          {isLoading ? <PageLoader /> : !data?.length ? <EmptyBox title="No offers right now" text="New offers drop often – check back soon." /> : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.map((c) => (
                <div key={c.id} className="relative flex overflow-hidden rounded-xl bg-white shadow-card">
                  <div className="flex w-28 flex-col items-center justify-center bg-gradient-to-b from-primary to-brand p-3 text-center text-white">
                    <Tag size={18} />
                    <p className="mt-1 text-xl font-bold">{c.percent ? `${Number(c.percent)}%` : inr(c.amount)}</p>
                    <p className="text-[10px] uppercase tracking-wider">off</p>
                  </div>
                  <div className="flex-1 border-l-2 border-dashed border-gray-200 p-4">
                    <p className="font-medium">{c.name}</p>
                    <Link to={`/event/${c.event.slug}`} className="text-xs text-accent hover:underline">{c.event.title}</Link>
                    {c.valid_till && <p className="mt-1 text-[11px] text-muted">Valid till {new Date(c.valid_till).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
                    <button onClick={() => { navigator.clipboard?.writeText(c.code); toast(`Copied ${c.code}`) }} className="mt-3 inline-flex items-center gap-2 rounded-md border border-dashed border-accent px-3 py-1 text-sm font-semibold tracking-widest text-accent">
                      {c.code} <Copy size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
