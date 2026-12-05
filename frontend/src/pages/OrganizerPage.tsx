import { useQuery } from '@tanstack/react-query'
import { Facebook, Globe, Instagram, Linkedin, Twitter } from 'react-bootstrap-icons'
import { useParams } from 'react-router-dom'
import EventCard from '../components/EventCard'
import { Avatar, EmptyBox, ErrorState, PageLoader } from '../components/ui'
import { api } from '../lib/api'
import type { EventCard as Ev, OrganizerPublic } from '../lib/types'

export default function OrganizerPage() {
  const { slug = '' } = useParams()
  const { data, isLoading, error } = useQuery({
    queryKey: ['organizer', slug],
    queryFn: () => api<{ organizer: OrganizerPublic; events: Ev[] }>(`/organizers/${slug}`),
  })
  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState message={(error as Error)?.message || 'Organizer not found'} />
  const o = data.organizer
  const links = [
    { href: o.website, icon: Globe, label: 'Website' }, { href: o.facebook, icon: Facebook, label: 'Facebook' },
    { href: o.twitter, icon: Twitter, label: 'Twitter' }, { href: o.linkedin, icon: Linkedin, label: 'LinkedIn' },
    { href: o.instagram, icon: Instagram, label: 'Instagram' },
  ].filter((l) => l.href)
  return (
    <div className="bg-page pb-16">
      <div className="bg-gradient-to-r from-brand to-primary">
        <div className="container-page flex flex-col items-center gap-5 py-10 text-center text-white md:flex-row md:text-left">
          <Avatar src={o.logo} name={o.name} size={96} className="!rounded-2xl border-4 border-white/30" />
          <div className="flex-1">
            <h1 className="text-2xl font-semibold md:text-3xl">{o.name}</h1>
            {o.about && <p className="mt-2 max-w-2xl text-sm text-white/85">{o.about}</p>}
            <div className="mt-3 flex justify-center gap-3 md:justify-start">
              {links.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noreferrer" aria-label={l.label} className="grid h-8 w-8 place-items-center rounded-full bg-white/15 hover:bg-white/25"><l.icon size={13} /></a>)}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 px-6 py-4 text-center"><p className="text-3xl font-semibold">{data.events.length}</p><p className="text-xs">upcoming events</p></div>
        </div>
      </div>
      <div className="container-page mt-8">
        <h2 className="mb-5 text-lg font-semibold">Upcoming events by {o.name}</h2>
        {data.events.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{data.events.map((e) => <EventCard key={e.id} ev={e} />)}</div>
        ) : <EmptyBox title="No upcoming events" text="Check back soon – new shows are announced regularly." />}
      </div>
    </div>
  )
}
