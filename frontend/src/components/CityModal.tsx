import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { Crosshair, Search } from 'react-bootstrap-icons'
import { useCity, useMeta } from '../lib/city'
import { asset } from '../lib/format'
import { useToast } from '../lib/toast'
import { Modal } from './ui'

const ICONS: Record<string, string> = {
  mumbai: 'mumbai', delhi: 'delhi', bengaluru: 'bengaluru', hyderabad: 'hyderabad',
  ahmedabad: 'ahmedabad', pune: 'pune', chennai: 'chennai', kolkata: 'kolkata',
}

// Approximate city centres for "detect my location".
const COORDS: Record<string, [number, number]> = {
  mumbai: [19.076, 72.8777], delhi: [28.6139, 77.209], bengaluru: [12.9716, 77.5946], hyderabad: [17.385, 78.4867],
  ahmedabad: [23.0225, 72.5714], pune: [18.5204, 73.8567], chennai: [13.0827, 80.2707], kolkata: [22.5726, 88.3639],
  goa: [15.2993, 74.124], jaipur: [26.9124, 75.7873], lucknow: [26.8467, 80.9462], kochi: [9.9312, 76.2673],
}

export default function CityModal() {
  const { pickerOpen, closePicker, setCity, citySlug } = useCity()
  const { data } = useMeta()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(true)
  const cities = useMemo(() => data?.cities || [], [data])
  const popular = cities.filter((c) => c.is_popular)
  const others = useMemo(
    () => cities.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)),
    [cities, q],
  )

  const detect = () => {
    if (!navigator.geolocation) { toast('Location is not available on this device.', 'error'); return }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        let best = 'kolkata', dist = Infinity
        Object.entries(COORDS).forEach(([slug, [la, lo]]) => {
          const d = (la - latitude) ** 2 + (lo - longitude) ** 2
          if (d < dist && cities.some((c) => c.slug === slug)) { dist = d; best = slug }
        })
        setCity(best)
        toast(`Showing events in ${cities.find((c) => c.slug === best)?.name}`)
      },
      () => toast('Could not detect your location. Please pick a city.', 'error'),
    )
  }

  return (
    <Modal open={pickerOpen} onClose={closePicker} className="md:max-w-[620px]" hideClose>
      <div className="p-6 md:p-8">
        <div className="flex items-center rounded-md border border-gray-300 px-3">
          <Search size={14} className="text-gray-400" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for a city.." aria-label="Search city" className="h-10 flex-1 px-2 text-sm" />
          <button onClick={detect} aria-label="Detect my location" className="text-accent"><Crosshair size={18} /></button>
        </div>
        {!q && (
          <>
            <h3 className="mt-6 text-center text-[15px] tracking-wide">Popular Cities</h3>
            <div className="mt-5 grid grid-cols-4 gap-y-5">
              {popular.map((c) => (
                <button key={c.slug} onClick={() => setCity(c.slug)} className="group flex flex-col items-center gap-1.5">
                  {ICONS[c.slug] ? (
                    <img src={asset(`cities/${ICONS[c.slug]}.png`)} alt="" className="h-14 w-auto transition group-hover:scale-105" />
                  ) : (
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-tint text-lg font-semibold text-brand">{c.name[0]}</span>
                  )}
                  <span className={clsx('flex items-center gap-1 text-[12.5px]', c.slug === citySlug && 'font-medium text-ink')}>
                    {c.slug === citySlug && <span className="h-2 w-2 rounded-full bg-green-500" />}
                    {c.name}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        {showAll && (
          <>
            <h3 className="mt-6 border-t border-line pt-5 text-center text-[15px] tracking-wide">{q ? 'Matching Cities' : 'Other Cities'}</h3>
            <div className="mt-3 grid max-h-52 grid-cols-2 gap-x-6 gap-y-1 overflow-y-auto pr-2 md:grid-cols-3">
              {others.map((c) => (
                <button key={c.slug} onClick={() => setCity(c.slug)} className={clsx('py-1 text-left text-[14px] text-gray-700 hover:text-accent', c.slug === citySlug && 'font-medium text-accent')}>{c.name}</button>
              ))}
              {!others.length && <p className="col-span-full py-4 text-center text-sm text-muted">No city found.</p>}
            </div>
          </>
        )}
      </div>
      <button onClick={() => setShowAll((s) => !s)} className="w-full border-t border-line py-3 text-sm font-medium text-[#3b56b0]">
        {showAll ? 'Hide all cities' : 'View all cities'}
      </button>
    </Modal>
  )
}
