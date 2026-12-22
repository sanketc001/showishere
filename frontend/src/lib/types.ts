export type City = { id: number; name: string; slug: string; state: string; is_popular: boolean }
export type EventTypeOption = { id: number; name: string }
export type SubCategory = { id: number; name: string; slug: string; section: Section; category: string; types?: EventTypeOption[] }
export type GuideQuestion = {
  id: number; text: string; category: number | null; subcategory: number | null; event_type: number | null
  options: { id: number; label: string; description: string }[]
}
export type FormFieldType = 'text' | 'checkbox' | 'dropdown' | 'calendar'
export type FormQuestion = {
  id: number; label: string; field_type: FormFieldType; options: string[]
  category: number | null; subcategory: number | null; event_type: number | null
}
export type AttendeeFormField = { label: string; type: FormFieldType; options: string[] }
export type Category = { id: number; name: string; slug: string; icon: string; subcategories: SubCategory[] }
export type Section = 'events' | 'dramas' | 'sports' | 'activities'

export type Meta = {
  cities: City[]
  categories: Category[]
  sections: { value: Section; label: string }[]
  subcategories: SubCategory[]
  languages: string[]
  cancellation_reasons: string[]
  event_languages?: string[]
  artist_roles?: string[]
  guide_questions?: GuideQuestion[]
  form_questions?: FormQuestion[]
}

export type SlotTime = { date: string; time: string; end_time: string | null }
export type Badges = { ribbon: 'promoted' | 'trending' | null; status: 'going_fast' | 'sales_end_soon' | null; sold: number; capacity: number }

export type EventCard = {
  id: number
  slug: string
  title: string
  thumbnail: string
  banner: string
  venue_name: string
  city: string
  category: string
  subcategory: string
  event_type: string
  start: SlotTime | null
  end: SlotTime | null
  min_price: string | null
  is_free: boolean
  badges: Badges
  setting: string
}

export type Artist = { id: number; name: string; role: string; photo: string; bio: string; instagram: string }
export type OrganizerPublic = {
  id: number; name: string; slug: string; logo: string; about: string; website: string
  facebook: string; twitter: string; linkedin: string; instagram: string; event_count: number
}
export type Slot = {
  id: number; date: string; start_time: string; end_time: string | null; end_date?: string | null; duration_minutes?: number | null
  seat_map_layout?: Record<string, unknown>
}
export type TicketTypePublic = {
  id: number; name: string; seats_label: string; description: string; price: string; regular_price: string
  early_bird: boolean; available: number; sold_out: boolean; fast_filling: boolean; max_per_order: number
  slot?: number | null; on_sale?: boolean; sale_start?: string | null; sale_end?: string | null
}

export type EventDetail = EventCard & {
  description: string; terms: string; hashtags: string[]; languages: string[]; tags: string[]
  duration_minutes: number; min_age: number | null; pet_friendly: boolean; id_required: boolean; dress_code: string
  kids_allowed: boolean; address: string; pincode: string; latitude: string | null; longitude: string | null
  map_url: string; organizer: OrganizerPublic; artists: Artist[]; slots: Slot[]; ticket_types: TicketTypePublic[]
  interest_count: number; interest_label: string; is_interested: boolean; seat_map: string
  contact_name: string; contact_email: string; contact_phone: string; status: string; schedule_type: string
  repeat_mode?: string; event_format?: 'live' | 'virtual'; seat_mode?: 'general' | 'select'
  seat_map_layout?: Record<string, unknown>
  guide?: { question: string; answer: string; description: string }[]; terms_list?: string[]
  attendee_form?: AttendeeFormField[]
  /** Tickets one account can book at once (1 for a free event on the Free package). */
  max_tickets?: number
  /** Select your seat: seats already booked, per date & time id. */
  taken_seats?: Record<string, string[]>
}

export type User = {
  id: number; email: string | null; phone: string | null; full_name: string; display_name: string; avatar: string
  address: string; city: string; state: string; pincode: string; country: string; website: string
  birthday: string | null; identity: string; email_verified: boolean; phone_verified: boolean
  signup_channel: string; last_login: string | null
  organizer: { id: number; name: string; kyc_status: KycStatus } | null
  unread_notifications: number; has_password: boolean; is_staff: boolean
}
export type KycStatus = 'not_submitted' | 'pending' | 'approved' | 'rejected' | 'resubmit'

export type Quote = {
  lines: { ticket_type: number; name: string; qty: number; price: number; total: number; early_bird: boolean }[]
  quantity: number; subtotal: number; discount: number; coupon: string | null
  convenience_fee: number; fee_base: number; gst: number; gst_rate: number; total: number
}

export type TicketItem = {
  id: number; code: string; ticket_type: string; seats_label: string; price: string; attendee_name: string
  attendee_email: string; attendee_phone: string; status: string; is_offline: boolean; checked_in_at: string | null
  is_early_bird: boolean; seat?: string
}
export type Order = {
  booking_id: string; status: string
  event: {
    id: number; slug: string; title: string; thumbnail: string; banner: string; venue_name: string; address: string
    city: string; category: string; subcategory: string; map_url: string; is_free: boolean; status: string
    organizer: { name: string; email: string; phone: string }
  }
  slot: Slot | null; buyer_name: string; buyer_email: string; buyer_phone: string; subtotal: string
  discount_amount: string; convenience_fee: string; gst: string; total: string; payment_method: string
  payment_ref: string; is_offline: boolean; created_at: string; paid_at: string | null; tickets: TicketItem[]
}

export type Attendee = { name: string; email: string; phone: string; answers?: Record<string, string> }
