import { useState } from 'react'
import { Envelope, GeoAlt, Telephone } from 'react-bootstrap-icons'
import { Link, useParams } from 'react-router-dom'
import { PartnerModal } from '../components/layout/Footer'
import NotFound from './NotFound'

type Page = { title: string; lead: string; sections: { h: string; p: string }[] }

const PAGES: Record<string, Page> = {
  'our-story': {
    title: 'Our Story',
    lead: 'ShowIsHere started with a simple belief: every show deserves an audience, and every audience deserves a great show.',
    sections: [
      { h: 'Where it began', p: 'We are a small team of music lovers, theatre regulars and weekend runners who were tired of discovering great events after they were over. We built ShowIsHere so organizers of every size can publish an event in minutes and fans can find it just as fast.' },
      { h: 'What we stand for', p: 'Transparent pricing, honest seat availability, quick payouts for organizers and a booking experience that just works on any phone.' },
      { h: 'Where we are going', p: 'From Kolkata to every corner of India – one stage, one city and one community at a time.' },
    ],
  },
  'how-it-works': {
    title: 'The Way It Works',
    lead: 'Discover, book and walk in – it really is that simple.',
    sections: [
      { h: '1. Discover', p: 'Pick your city, browse recommendations or filter by category, date, language and price.' },
      { h: '2. Book', p: 'Choose your date and ticket type, add attendee details and pay securely with UPI, card, netbanking or wallets. Free events need just a quick registration.' },
      { h: '3. Get your M-Ticket', p: 'Tickets arrive instantly by email and live in Your Orders. Download the PDF any time.' },
      { h: '4. Walk in', p: 'Show the QR code at the gate. Our staff check-in app verifies it in a second.' },
      { h: 'For organizers', p: 'Sign up with your mobile number, complete KYC, create your event in six simple steps and track sales, attendees and payouts from your dashboard.' },
    ],
  },
  'check-in': {
    title: 'Check-in',
    lead: 'Fast, contact-less entry for attendees and a simple scanner for event staff.',
    sections: [
      { h: 'For attendees', p: 'Keep your M-Ticket QR code ready (on screen or printed). Each ticket can be scanned once.' },
      { h: 'For event staff', p: 'Organizers create gates, assign ticket types and add staff. Each staff member gets a unique access code to open the ShowIsHere check-in app on their phone.' },
    ],
  },
  blog: {
    title: 'Blog',
    lead: 'Stories from stages across the country.',
    sections: [
      { h: '5 tips to sell out your first event', p: 'Start early, price in tiers, use early-bird discounts, share the event link everywhere and keep attendees updated.' },
      { h: 'Why QR check-in beats paper lists', p: 'Faster queues, zero duplicates and live attendance numbers you can act on.' },
      { h: 'The rise of indie music festivals', p: 'Smaller line-ups, bigger hearts – why fans are choosing intimate festivals over arena shows.' },
    ],
  },
  contact: { title: 'Contact', lead: 'We usually reply within one working day.', sections: [] },
  terms: {
    title: 'Terms of Use',
    lead: 'By using ShowIsHere you agree to the following terms.',
    sections: [
      { h: 'Bookings', p: 'Tickets are issued by the event organizer. ShowIsHere acts as a ticketing platform and collects payment on the organizer’s behalf.' },
      { h: 'Entry', p: 'The organizer and venue reserve the right of admission. Carry a valid photo ID and your M-Ticket.' },
      { h: 'Fees', p: 'A convenience fee and applicable GST are shown before payment and are non-refundable.' },
      { h: 'Accounts', p: 'Keep your login details safe. You are responsible for activity on your account.' },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    lead: 'We collect only what we need to run your bookings.',
    sections: [
      { h: 'What we collect', p: 'Name, contact details, booking history and payment status. Card details are never stored by us.' },
      { h: 'How we use it', p: 'To issue tickets, send updates about events you booked and, with your consent, newsletters.' },
      { h: 'Sharing', p: 'Attendee details are shared with the organizer of the event you book, for event-related purposes only.' },
    ],
  },
  refund: {
    title: 'Refund Policy',
    lead: 'Registrations/Tickets once booked cannot be exchanged, cancelled or refunded – except as below.',
    sections: [
      { h: 'Event cancelled', p: 'If an organizer cancels an event, the ticket amount is refunded to the original payment method within 7–10 working days.' },
      { h: 'Event rescheduled', p: 'Tickets remain valid for the new date. If you cannot attend, contact the organizer through the event page.' },
    ],
  },
}

export default function InfoPage() {
  const { slug = '' } = useParams()
  const [open, setOpen] = useState(false)
  const page = PAGES[slug]
  if (!page) return <NotFound />
  return (
    <div className="bg-page px-4 py-10 md:py-16">
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-6 shadow-card md:p-10">
        <h1 className="text-3xl font-semibold">{page.title}</h1>
        <p className="mt-3 text-[15px] text-gray-700">{page.lead}</p>
        <div className="mt-8 space-y-6">
          {page.sections.map((s) => (
            <section key={s.h}>
              <h2 className="font-semibold">{s.h}</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">{s.p}</p>
            </section>
          ))}
        </div>
        {slug === 'contact' && (
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <a href="tel:+919432326900" className="flex items-center gap-3 rounded-xl border border-line p-4 text-sm hover:border-accent"><Telephone className="text-accent" /> 94323 26900</a>
            <a href="mailto:showishereofficial@gmail.com" className="flex items-center gap-3 rounded-xl border border-line p-4 text-sm hover:border-accent"><Envelope className="text-accent" /> Email us</a>
            <span className="flex items-center gap-3 rounded-xl border border-line p-4 text-sm"><GeoAlt className="text-accent" /> Kolkata, India</span>
            <button onClick={() => setOpen(true)} className="btn-accent md:col-span-3">Send us a message</button>
          </div>
        )}
        <p className="mt-10 text-xs text-muted">Have an event to list? <Link to="/organizer" className="text-accent">Start here</Link>.</p>
      </article>
      <PartnerModal open={open} onClose={() => setOpen(false)} kind="contact" />
    </div>
  )
}
