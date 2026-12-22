"""QR codes, PDF tickets and ticket e-mails."""
import io
import logging

import qrcode
from django.conf import settings
from django.core.mail import EmailMessage
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

log = logging.getLogger(__name__)

BRAND = colors.HexColor("#0B4A9C")
INK = colors.HexColor("#1F2937")
MUTED = colors.HexColor("#6B7280")
TINT = colors.HexColor("#EEF4FD")


def qr_png(data, box=8):
    img = qrcode.make(data, box_size=box, border=2)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _fmt_slot(order):
    slot = order.slot or order.event.first_slot
    if not slot:
        return ""
    return f"{slot.date:%a, %d %b %Y} | {slot.start_time:%I:%M %p}"


def order_pdf(order):
    return tickets_pdf(list(order.tickets.select_related("ticket_type", "order", "order__event").exclude(status="cancelled")))


def tickets_pdf(tickets):
    """One page per ticket; tickets may come from different orders (e.g. all offline tickets of an event)."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    for i, t in enumerate(tickets):
        order = t.order
        event = order.event
        if i:
            c.showPage()
        # header band
        c.setFillColor(BRAND)
        c.rect(0, height - 32 * mm, width, 32 * mm, fill=1, stroke=0)
        c.setFillColor(colors.white)
        c.setFont("Helvetica-Bold", 22)
        c.drawString(20 * mm, height - 20 * mm, "showishere")
        c.setFont("Helvetica", 10)
        c.drawRightString(width - 20 * mm, height - 18 * mm, "M-Ticket")
        c.drawRightString(width - 20 * mm, height - 24 * mm, f"Booking ID: {order.booking_id}")

        # ticket card
        top = height - 45 * mm
        card_h = 105 * mm
        c.setFillColor(TINT)
        c.roundRect(15 * mm, top - card_h, width - 30 * mm, card_h, 6 * mm, fill=1, stroke=0)
        c.setStrokeColor(BRAND)
        c.setDash(3, 3)
        c.line(width - 75 * mm, top - 5 * mm, width - 75 * mm, top - card_h + 5 * mm)
        c.setDash()

        x = 22 * mm
        y = top - 14 * mm
        c.setFillColor(BRAND)
        c.setFont("Helvetica-Bold", 9)
        label = " · ".join(filter(None, [event.category.name if event.category else "", event.subcategory.name if event.subcategory else ""])).upper()
        c.drawString(x, y, label[:60])
        c.setFillColor(INK)
        c.setFont("Helvetica-Bold", 18)
        title = event.title if len(event.title) < 38 else event.title[:36] + "…"
        c.drawString(x, y - 10 * mm, title)
        c.setFont("Helvetica", 10)
        c.setFillColor(MUTED)
        c.drawString(x, y - 17 * mm, _fmt_slot(order))
        venue = ", ".join(filter(None, [event.venue_name, event.city.name if event.city else ""]))
        c.drawString(x, y - 23 * mm, venue[:70])

        rows = [
            ("Attendee", t.attendee_name or order.buyer_name or "Guest"),
            ("Ticket", f"{t.ticket_type.name}{' · ' + t.ticket_type.seats_label if t.ticket_type.seats_label else ''}"),
            *([("Seat", t.seat)] if t.seat else []),
            ("Ticket ID", t.code),
            ("Price", "Free" if not t.price else f"INR {t.price}"),
            ("Organizer", event.organizer.name),
        ]
        yy = y - 36 * mm
        for k, v in rows:
            c.setFillColor(MUTED)
            c.setFont("Helvetica", 9)
            c.drawString(x, yy, k.upper())
            c.setFillColor(INK)
            c.setFont("Helvetica-Bold", 11)
            c.drawString(x + 28 * mm, yy, str(v)[:48])
            yy -= 8 * mm

        qr = ImageReader(io.BytesIO(qr_png(t.code)))
        c.drawImage(qr, width - 68 * mm, top - 70 * mm, 48 * mm, 48 * mm)
        c.setFillColor(INK)
        c.setFont("Helvetica-Bold", 12)
        c.drawCentredString(width - 44 * mm, top - 78 * mm, t.code)
        c.setFont("Helvetica", 8)
        c.setFillColor(MUTED)
        c.drawCentredString(width - 44 * mm, top - 84 * mm, "Show this QR at the entry gate")

        # footer notes
        c.setFont("Helvetica", 8)
        c.setFillColor(MUTED)
        notes = [
            "Registrations/Tickets once booked cannot be exchanged, cancelled or refunded.",
            "Please carry a valid photo ID. Entry is subject to the venue's terms and conditions.",
            f"Need help? Write to showishereofficial@gmail.com · Ticket {i + 1} of {len(tickets)}",
        ]
        ny = top - card_h - 12 * mm
        for n in notes:
            c.drawString(20 * mm, ny, n)
            ny -= 5 * mm
    if not tickets:
        c.drawString(20 * mm, height - 30 * mm, "No active tickets.")
    c.save()
    return buf.getvalue()


def email_tickets(order, to=None):
    to = to or order.buyer_email
    if not to:
        return False
    try:
        msg = EmailMessage(
            subject=f"Your tickets for {order.event.title} (Booking #{order.booking_id})",
            body=(
                f"Hi {order.buyer_name or 'there'},\n\nThanks for booking with ShowIsHere. "
                f"Your M-Ticket for {order.event.title} ({_fmt_slot(order)}) is attached.\n\n"
                f"View your tickets anytime: {settings.FRONTEND_URL}/account/orders\n\nTeam ShowIsHere"
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[to],
        )
        msg.attach(f"ticket-{order.booking_id}.pdf", order_pdf(order), "application/pdf")
        msg.send(fail_silently=True)
        return True
    except Exception:
        log.exception("Ticket mail failed")
        return False
