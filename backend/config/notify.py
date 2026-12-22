"""Transactional emails (texts from ref_layout docs).

Every function fails silently: a mail problem must never block the action that
triggered it. With the console backend (default) mails are printed to stdout.
"""
import logging

from django.conf import settings
from django.core.mail import EmailMessage
from django.utils import timezone

log = logging.getLogger(__name__)


def _fmt_date(value):
    if not value:
        return "—"
    if hasattr(value, "tzinfo") and value.tzinfo is not None:
        value = timezone.localtime(value)
    return value.strftime("%d %b %Y, %I:%M %p") if hasattr(value, "hour") else value.strftime("%d %b %Y")


def send(subject, body, to, attachments=None, reply_to=None):
    to = [t for t in (to if isinstance(to, (list, tuple)) else [to]) if t]
    if not to:
        return False
    try:
        msg = EmailMessage(subject, body, settings.DEFAULT_FROM_EMAIL, to, reply_to=[reply_to] if reply_to else None)
        for name, content, mimetype in attachments or []:
            msg.attach(name, content, mimetype)
        msg.send(fail_silently=True)
        return True
    except Exception:  # pragma: no cover
        log.exception("email failed: %s", subject)
        return False


def admin_email():
    return getattr(settings, "ADMIN_NOTIFY_EMAIL", "") or settings.DEFAULT_FROM_EMAIL


def organizer_email(org):
    return org.contact_email or (org.user.email if org.user_id else "")


def event_date(ev):
    s = ev.first_slot
    return _fmt_date(s.starts_at) if s else "—"


# ---- KYC -----------------------------------------------------------------------

def kyc_submitted(org):
    body = f"""Dear Admin,

A new organizer has successfully created an account on ShowIsHere and submitted their KYC documents for verification.

New Organizer Details:
Organizer Name: {org.contact_name or '—'}
Organisation Name: {org.name or '—'}
Registered Email: {organizer_email(org) or '—'}
Contact Number: {org.contact_phone or (org.user.phone if org.user_id else '') or '—'}
Registration Date: {_fmt_date(org.created_at)}
KYC Submission Date: {_fmt_date(org.kyc_submitted_at)}
KYC Status: Pending Verification
Profile Status: Pending Approval

Action Required:
Please log in to the ShowIsHere Admin Panel and review the organizer's submitted KYC documents.
You can verify the submitted information and either approve or reject the organizer's KYC application.

Note: The organizer's profile will remain pending until the admin completes the KYC verification and approval process.

Regards,
ShowIsHere System Notification
www.showishere.com"""
    return send("New Organizer Registration & KYC Submitted – Action Required", body, admin_email())


def kyc_approved(org):
    body = f"""Dear {org.contact_name or org.name},

Congratulations!
Your KYC verification has been successfully completed and your ShowIsHere Organizer Profile is now ACTIVE.
Your profile is valid for 11 months from the date of approval.

Your Profile Details:
Organisation Name: {org.name}
KYC Status: Approved
Profile Status: Active
Approval Date: {_fmt_date(org.kyc_approved_at)}
Valid Until: {_fmt_date(org.kyc_valid_until)}

Please find your digitally signed Agreement PDF attached to this email for your records.
You can now access your ShowIsHere Organizer account and proceed with the available services.

Thank you for choosing ShowIsHere!

Regards,
Team ShowIsHere
www.showishere.com"""
    attachments = []
    if org.agreement_pdf:
        try:
            org.agreement_pdf.open("rb")
            attachments.append(("ShowIsHere-Agreement.pdf", org.agreement_pdf.read(), "application/pdf"))
            org.agreement_pdf.close()
        except Exception:  # pragma: no cover
            log.exception("could not attach agreement")
    return send("Congratulations! Your Organizer Profile is Now Active", body, organizer_email(org), attachments)


def kyc_returned(org, rejected=False):
    status = "rejected" if rejected else "sent back for changes"
    body = f"""Dear {org.contact_name or org.name},

Your ShowIsHere KYC application has been {status}.
{('Reason: ' + org.kyc_note) if org.kyc_note else ''}

Please log in to your organizer account, review your details and submit your KYC again.

Regards,
Team ShowIsHere
www.showishere.com"""
    return send(f"Your ShowIsHere KYC has been {status}", body, organizer_email(org))


# ---- events ----------------------------------------------------------------------

def event_submitted(ev):
    body = f"""Dear Admin,

A new event has been successfully submitted by an organizer and is awaiting your review and approval.

Event Details:
Event Title: {ev.title}
Organizer Name: {ev.organizer.name}
Event Category: {ev.category.name if ev.category_id else '—'}
Event Date: {event_date(ev)}
Venue: {ev.venue_name or '—'}
Submission Date: {_fmt_date(ev.submitted_at or timezone.now())}
Current Status: Pending Approval

Please log in to the Admin Panel to review the event details and take the necessary action.

Available Actions:
Approve Event
Reject Event

Please review the submitted information and approve or reject the event accordingly.

Thank you.

Best Regards,
Event Management System
Automated Notification"""
    return send(f"New Event Submitted for Approval – {ev.id} {ev.title}", body, admin_email())


def event_changes_submitted(ev):
    body = f"""Dear Admin,

The organizer of the live event "{ev.title}" (ID {ev.id}) has submitted changes: {', '.join(sorted((ev.pending_changes or {}).keys())) or '—'}.
Please review and approve them in the Admin Panel. The live event is unchanged until approval.

Event Management System"""
    return send(f"Live Event Changes Submitted – {ev.id} {ev.title}", body, admin_email())


def event_live(ev):
    body = f"""Dear {ev.organizer.contact_name or ev.organizer.name},

Congratulations!
Your event has been successfully approved and is now LIVE on our platform.
Attendees can now discover your event, view event details, and book tickets.

Event Details:
Event Title: {ev.title}
Event Date: {event_date(ev)}
Venue: {ev.venue_name or '—'}
Event Status: Live

You can log in to your organizer account to view your live event, manage ticket sales, and track bookings.

Thank you for choosing our platform. We wish you a successful event!

Best Regards,
ShowIsHere Team"""
    return send(f"Your Event Is Now Live – {ev.title}", body, organizer_email(ev.organizer))


def event_rejected(ev):
    body = f"""Dear {ev.organizer.contact_name or ev.organizer.name},

Your event "{ev.title}" was not approved.
{('Reason: ' + ev.rejection_reason) if ev.rejection_reason else ''}

You can edit the event and submit it again from your organizer account.

Best Regards,
ShowIsHere Team"""
    return send(f"Your Event Was Not Approved – {ev.title}", body, organizer_email(ev.organizer))


# ---- cancellation ------------------------------------------------------------------

def cancellation_requested(cr):
    ev = cr.event
    body = f"""Dear Admin,

I would like to request the cancellation of my event. Due to unavoidable circumstances, I am unable to proceed with the event as planned.
Kindly review my cancellation request and approve it at your earliest convenience.

Please find the event details below:
Event ID: {ev.id}
Event Name: {ev.title}
Event Date: {event_date(ev)}
Cancellation Reason: {cr.reason}
{cr.description}

I would appreciate your confirmation once the request has been reviewed.
Thank you for your support.

Best regards,
{ev.organizer.contact_name or ev.organizer.name}
Event Organiser"""
    attachments = []
    if cr.attachment:
        try:
            cr.attachment.open("rb")
            attachments.append((cr.attachment.name.rsplit("/", 1)[-1], cr.attachment.read(), "application/octet-stream"))
            cr.attachment.close()
        except Exception:  # pragma: no cover
            pass
    return send(f"Request for Event Cancellation {cr.request_id}", body, admin_email(), attachments,
                reply_to=organizer_email(ev.organizer) or None)


def cancellation_decided(cr):
    ev = cr.event
    name = ev.organizer.contact_name or ev.organizer.name
    if cr.status == "approved":
        subject = f"Confirmation: Your Event Cancellation Request {cr.request_id} Has Been Approved"
        body = f"""Dear {name},

We are pleased to inform you that your event cancellation request has been reviewed and approved by the administration.
Your event has been approved for cancellation. The attendees will be notified about the cancellation, and the refund process will be initiated accordingly.

Request Details:
Event Name: {ev.title}
Request ID: {cr.request_id}
Status: Approved

Please note that the refund process may take some time to complete.
Thank you for your cooperation and understanding.

Best regards,
ShowIsHere Admin Team"""
    else:
        subject = f"Update: Your Event Cancellation Request {cr.request_id} Has Been Rejected"
        body = f"""Dear {name},

We regret to inform you that your event cancellation request has been reviewed and rejected by the administration.
Your event is therefore not approved for cancellation and will remain scheduled as originally planned.

Request Details:
Event Name: {ev.title}
Request ID: {cr.request_id}
Status: Rejected
Reason: {cr.admin_note or '—'}

If you have any questions or would like further clarification, please contact the administration team.
Thank you for your understanding.

Best regards,
ShowIsHere Admin Team"""
    return send(subject, body, organizer_email(ev.organizer))


def event_cancelled_to_buyers(ev):
    """Cancellation alert e-mailed to every buyer. Not on the Free package (free events)."""
    if ev.free_package:
        return 0
    sent = 0
    for order in ev.orders.filter(status="paid").exclude(buyer_email=""):
        body = f"""Dear {order.buyer_name or 'Guest'},

We are sorry to inform you that {ev.title} has been cancelled by the organizer.
Booking ID: {order.booking_id}

{'Your refund will be processed to the original payment method.' if order.total else 'No payment was taken for this registration.'}

Best regards,
ShowIsHere Team"""
        sent += send(f"Event cancelled: {ev.title}", body, order.buyer_email)
    return sent


# ---- contact organizer --------------------------------------------------------------

def contact_query(q):
    ev = q.event
    to = ev.contact_email or organizer_email(ev.organizer)
    body = f"""Dear {ev.contact_name or ev.organizer.name},

You have received a new contact query from a ticket buyer regarding your event, {ev.title}.
The buyer has submitted a query through the Contact Organizer form on our platform.

Please find the buyer's details below:
Name: {q.name}
Email: {q.email}
Phone Number: {q.phone or '—'}
Message: {q.message}

Please review the query and respond directly to the buyer using the contact details provided above.
We recommend responding as soon as possible to ensure a smooth experience for your ticket buyers.

Thank you for using our platform.

Best Regards,
Team Showishere"""
    return send(f"New Contact Query Received – {ev.title}", body, to, reply_to=q.email)
