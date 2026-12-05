import type { Artist, KycStatus } from '../../lib/types'

export type OrgProfile = {
  id: number; name: string; slug: string; logo: string; about: string; website: string; country: string; state: string
  city: string; facebook: string; twitter: string; linkedin: string; instagram: string; is_individual: boolean
  pan_number: string; gst_number: string; gst_declaration: boolean; contact_name: string; contact_email: string
  contact_email_verified: boolean; contact_phone: string; bank_account_name: string; bank_account_number: string
  bank_ifsc: string; kyc_status: KycStatus; kyc_note: string; phone: string | null; email: string | null; member_since: string
}

export type OrgTicketType = {
  id: number; name: string; seats_label: string; description: string; price: string; quantity: number; max_per_order: number
  sale_start: string | null; sale_end: string | null; eb_price: string | null; eb_quantity: number; eb_start: string | null
  eb_end: string | null; is_paused: boolean; sort_order: number; sold: number; available: number
}

export type OrgEventStart = { date: string; time: string; end_time: string | null; last_date: string } | null

export type OrgEventListItem = {
  id: number; slug: string; title: string; description: string; thumbnail: string; category: string; subcategory: string
  venue_name: string; city: string; start: OrgEventStart; status: string; display_status: string; sold: number
  capacity: number; wizard_step: number; is_paused: boolean; created_at: string
}

export type OrgEvent = OrgEventListItem & {
  banner: string; thumbnail_image: string; seat_map: string; terms: string; category_id: number | null
  subcategory_id: number | null; city_id: number | null; event_type: string; hashtags: string[]; languages: string
  schedule_type: 'single' | 'recurring'; address: string; pincode: string; latitude: string | null; longitude: string | null
  duration_minutes: number; min_age: number; pet_friendly: boolean; id_required: boolean; dress_code: string
  setting: 'indoor' | 'outdoor' | 'online'; kids_allowed: boolean; is_free: boolean; contact_name: string
  contact_email: string; contact_phone: string; goal_seats: number
  slots: { id: number; date: string; start_time: string; end_time: string | null }[]
  ticket_types: OrgTicketType[]; artists: Artist[]; rejection_reason: string; views: number
}

export type Discount = {
  id: number; name: string; code: string; percent: string | null; amount: string | null; valid_from: string | null
  valid_till: string | null; ticket_types: number[]; ticket_type_names: string[]; loyalty_event: number | null
  loyalty_event_title: string; max_uses: number; is_active: boolean; is_public: boolean; uses: number
}

export type AttendeeRow = {
  id: number; code: string; booking_id: string; ticket_type: string; attendee_name: string; attendee_email: string
  attendee_phone: string; price: string; status: string; is_offline: boolean; checked_in_at: string | null
  registered_at: string; buyer_name: string; buyer_email: string; transferred_from: string
}

export type Gate = { id: number; name: string; ticket_types: number[]; ticket_type_names: string[] }
export type Staff = {
  id: number; name: string; phone: string; gate: number | null; gate_name: string; ticket_types: number[]
  ticket_type_names: string[]; login_code: string; valid_date: string | null; login_time: string | null
  logout_time: string | null; is_online: boolean; last_seen: string | null
}

export type PageMeta = { page: number; size: number; total: number; pages: number }
