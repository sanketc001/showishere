import { Orders, Wishlist } from '../Account'
import { PageTitle } from './shared'

/** Tickets the organizer booked as a buyer (same account). */
export function MyTickets() {
  return (
    <div>
      <PageTitle>My tickets</PageTitle>
      <Orders />
    </div>
  )
}

/** Events the organizer liked (same account). */
export function Favorites() {
  return (
    <div>
      <PageTitle>My Favorites</PageTitle>
      <Wishlist />
    </div>
  )
}
