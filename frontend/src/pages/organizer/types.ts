import type { Artist, AttendeeFormField, KycStatus } from '../../lib/types'

export type OrgProfile = {
  id: number; name: string; slug: string; logo: string; about: string; website: string; country: string; state: string
  city: string; facebook: string; twitter: string; linkedin: string; instagram: string; is_individual: boolean
  pan_number: string; gst_number: string; gst_declaration: boolean; contact_name: string; contact_email: string
  contact_email_verified: boolean; contact_phone: string; bank_account_name: string; bank_account_number: string
  bank_ifsc: string; kyc_status: KycStatus; kyc_note: string; phone: string | null; email: string | null; member_since: string
  address: string; bank_account_type: '' | 'savings' | 'current'; bank_name: string; kyc_step: number; phone_verified: boolean
  pan_document: string; cheque_document: string; signature: string; agreement_signed_at: string | null; agreement_ip: string
  agreement_pdf: string; kyc_submitted_at: string | null; kyc_approved_at: string | null; kyc_valid_until: string | null
  kyc_active: boolean; kyc_expired: boolean
}

export type AgreementBlock =
  | { type: 'title' | 'h' | 'p'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'signature' }

export type AgreementSignatory = {
  for: string; email: string; name: string; signed_at: string; ip: string; signature: string; sih_name: string; sih_address: string
}

export type OrgTicketType = {
  id: number; slot: number | null; name: string; seats_label: string; description: string; price: string; quantity: number; max_per_order: number
  sale_start: string | null; sale_end: string | null; eb_price: string | null; eb_quantity: number; eb_start: string | null
  eb_end: string | null; is_paused: boolean; sort_order: number; sold: number; available: number
  /** Regular vs early-bird stock: the EB quantity is taken out of the total while the offer runs and the unsold part goes back after. */
  inventory?: TicketInventory
}

export type TicketInventory = {
  regular_quantity: number; regular_sold: number; regular_available: number
  eb_quantity: number; eb_sold: number; eb_available: number; eb_active: boolean; eb_returned: number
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
  duration_minutes: number; min_age: number | null; pet_friendly: boolean; id_required: boolean; dress_code: string
  setting: 'indoor' | 'outdoor' | 'online'; kids_allowed: boolean; is_free: boolean; contact_name: string
  /** Free events: the package picked (free = limited features, premium = ₹500 + GST, no limits). */
  package: '' | 'free' | 'premium'; package_payment: Partial<PackageFee & { method: string; paid_at: string; reference: string }>
  package_fee: PackageFee
  contact_email: string; contact_phone: string; goal_seats: number
  slots: OrgSlot[]
  ticket_types: OrgTicketType[]; artists: Artist[]; rejection_reason: string; views: number
  event_format: 'live' | 'virtual'; seat_mode: 'general' | 'select'; seat_map_layout: Record<string, unknown>
  repeat_mode: '' | 'daily' | 'weekly'; map_link: string; guide_answers: Record<string, number>
  attendee_form: AttendeeFormField[]; pending_changes: Record<string, unknown>; changes_submitted_at: string | null
  submitted_at: string | null
  pending_preview: Partial<{ title: string; description: string; min_age: number; guide_answers: Record<string, number>; contact_name: string; contact_email: string; contact_phone: string; banner: string; thumbnail: string; artists: Artist[] }>
}

export type PackageFee = {
  taxable: string; gst_type: 'CGST + SGST' | 'IGST'; cgst: string; sgst: string; igst: string; total: string; state: string
}

/** A free event on the Free package: limited features. */
export const isFreePackage = (ev: Pick<OrgEvent, 'is_free' | 'package'> | null | undefined) => !!ev?.is_free && ev.package === 'free'
export const FREE_PACKAGE_LIMIT = 100

export type OrgSlot = {
  id: number; date: string; start_time: string; end_date: string | null; end_time: string | null; duration_minutes: number | null
  /** Seat map of this date & time (empty object when none). */
  seat_map_layout?: Record<string, unknown>
}

export type Discount = {
  id: number; name: string; code: string; percent: string | null; amount: string | null; valid_from: string | null
  valid_till: string | null; ticket_types: number[]; ticket_type_names: string[]; loyalty_event: number | null
  loyalty_event_title: string; max_uses: number; max_per_user: number; is_active: boolean; is_public: boolean; uses: number
  state: 'active' | 'inactive' | 'expired' | 'used_up'
}

export type AttendeeRow = {
  id: number; code: string; booking_id: string; ticket_type: string; attendee_name: string; attendee_email: string
  attendee_phone: string; price: string; status: string; is_offline: boolean; checked_in_at: string | null
  registered_at: string; buyer_name: string; buyer_email: string; transferred_from: string
  form_answers: { label: string; answer: string | string[] }[]
}

export type Gate = { id: number; name: string; ticket_types: number[]; ticket_type_names: string[] }
export type Staff = {
  id: number; name: string; phone: string; gate: number | null; gate_name: string; ticket_types: number[]
  ticket_type_names: string[]; login_code: string; valid_date: string | null; login_time: string | null
  logout_time: string | null; is_online: boolean; last_seen: string | null
}

export type PageMeta = { page: number; size: number; total: number; pages: number }
