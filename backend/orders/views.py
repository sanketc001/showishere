import re

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from catalog.models import Event, EventSlot
from catalog.services import QuoteError, plan_seats, quote, quote_public, slot_plan, taken_seats

from .models import Notification, Order, Ticket
from .serializers import OrderSerializer
from .tickets import email_tickets, order_pdf

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _event(slug_or_id):
    lookup = {"id": slug_or_id} if str(slug_or_id).isdigit() else {"slug": slug_or_id}
    return get_object_or_404(Event, **lookup)


@api_view(["POST"])
def order_quote(request):
    event = _event(request.data.get("event"))
    slot = EventSlot.objects.filter(event=event, id=request.data.get("slot") or 0).first() if request.data.get("slot") else None
    try:
        q = quote(event, request.data.get("items") or [], request.data.get("coupon"), request.user, slot=slot)
    except QuoteError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(quote_public(q))


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def order_create(request):
    event = _event(request.data.get("event"))
    if event.status != Event.Status.LIVE or event.is_paused:
        return Response({"detail": "Bookings are closed for this event."}, status=400)
    slot = None
    if request.data.get("slot"):
        slot = EventSlot.objects.filter(event=event, id=request.data["slot"]).first()
    slot = slot or event.first_slot

    attendees = request.data.get("attendees") or []
    with transaction.atomic():
        try:
            q = quote(event, request.data.get("items") or [], request.data.get("coupon"), request.user, slot=slot)
        except QuoteError as e:
            return Response({"detail": str(e)}, status=400)
        if len(attendees) < q["quantity"]:
            # one attendee form per ticket; fill the rest with the first attendee
            if not attendees:
                return Response({"detail": "Attendee details are required."}, status=400)
            attendees = attendees + [attendees[0]] * (q["quantity"] - len(attendees))
        for a in attendees[: q["quantity"]]:
            if not (a.get("name") or "").strip():
                return Response({"detail": "Full name is required for every attendee."}, status=400)
            if not EMAIL_RE.match((a.get("email") or "").strip()):
                return Response({"detail": "A valid email is required for every attendee."}, status=400)
            if len(re.sub(r"\D", "", a.get("phone") or "")) < 10:
                return Response({"detail": "A valid contact number is required for every attendee."}, status=400)

        seats_for, seat_error = _pick_seats(event, slot, q, request.data.get("seats"))
        if seat_error:
            return Response({"detail": seat_error}, status=400)

        first = attendees[0]
        order = Order.objects.create(
            user=request.user, event=event, slot=slot,
            buyer_name=first["name"].strip(), buyer_email=first["email"].strip(), buyer_phone=first.get("phone", ""),
            subtotal=q["subtotal"], discount_amount=q["discount"], convenience_fee=q["fee_base"], gst=q["gst"],
            total=q["total"], discount=q["discount_obj"],
        )
        i = 0
        for line in q["lines"]:
            for _ in range(line["qty"]):
                a = attendees[i]
                i += 1
                Ticket.objects.create(
                    order=order, ticket_type=line["obj"], price=line["price"], is_early_bird=line["early_bird"],
                    seat=seats_for.get(line["name"], []).pop(0) if seats_for.get(line["name"]) else "",
                    attendee_name=a["name"].strip(), attendee_email=a["email"].strip(), attendee_phone=a.get("phone", ""),
                    form_answers=_form_answers(event, a.get("answers")),
                )
        if order.total == 0:
            order.mark_paid("FREE" if event.is_free or order.subtotal == 0 else "COUPON")
    if order.status == Order.Status.PAID:
        _after_paid(order)
    return Response(OrderSerializer(order, context={"request": request}).data, status=201)


def _pick_seats(event, slot, q, seats):
    """Select your seat: the buyer picks one free seat per ticket, in the ticket's category.
    Returns ({category: [seat labels]}, error)."""
    if event.seat_mode != Event.SeatMode.SELECT:
        return {}, ""
    plan = slot_plan(slot) if slot else None
    if not plan:
        return {}, ""
    seats = [str(x) for x in (seats or []) if str(x).strip()]
    if len(seats) != q["quantity"] or len(set(seats)) != len(seats):
        return {}, f"Pick {q['quantity']} seat(s) on the seat map – one for each ticket."
    bookable = plan_seats(plan)
    taken = set(taken_seats(event, slot).get(slot.id, []))
    need = {}
    for line in q["lines"]:
        need[line["name"]] = need.get(line["name"], 0) + line["qty"]
    out = {}
    for label in seats:
        cat = bookable.get(label)
        if not cat:
            return {}, f"Seat {label} can't be booked."
        if label in taken:
            return {}, f"Seat {label} was just booked by someone else – please pick another seat."
        out.setdefault(cat, []).append(label)
    for name, n in need.items():
        if len(out.get(name, [])) != n:
            return {}, f"Pick {n} {name} seat(s) – one for each {name} ticket."
    if set(out) - set(need):
        return {}, "Each seat must be in the category of one of your tickets."
    return out, ""


def _form_answers(event, answers):
    """Keep only answers to the event's attendee-form questions: [{label, answer}]."""
    labels = [str(q.get("label", "")) for q in (event.attendee_form or []) if isinstance(q, dict)]
    given = {}
    if isinstance(answers, dict):
        given = {str(k): v for k, v in answers.items()}
    elif isinstance(answers, list):
        given = {str(a.get("label", "")): a.get("answer", "") for a in answers if isinstance(a, dict)}
    return [{"label": l, "answer": str(given.get(l, "") or "")[:500]} for l in labels if l]


def _after_paid(order):
    email_tickets(order)
    if order.user:
        Notification.objects.create(
            user=order.user, title="Booking confirmed", body=f"{order.event.title} · Booking #{order.booking_id}",
            link="/account/orders",
        )
    Notification.objects.create(
        user=order.event.organizer.user, title="New booking",
        body=f"{order.tickets.count()} ticket(s) for {order.event.title}", link=f"/organizer/events/{order.event_id}/attendees",
    )


def _my_order(request, booking_id):
    return get_object_or_404(Order, booking_id=booking_id, user=request.user)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def order_pay(request, booking_id):
    order = _my_order(request, booking_id)
    if order.status == Order.Status.PAID:
        return Response(OrderSerializer(order, context={"request": request}).data)
    if order.status != Order.Status.PENDING:
        return Response({"detail": "This order can no longer be paid."}, status=400)
    method = request.data.get("method", "UPI")
    if method not in ("UPI", "CARD", "NETBANKING", "WALLET"):
        return Response({"detail": "Choose a payment method."}, status=400)
    if method == "UPI" and not re.match(r"^[\w.\-]{2,}@[a-zA-Z]{2,}$", request.data.get("upi_id", "")):
        return Response({"detail": "Enter a valid UPI ID (e.g. name@bank)."}, status=400)
    if method == "CARD":
        number = re.sub(r"\D", "", request.data.get("card_number", ""))
        if len(number) < 12:
            return Response({"detail": "Enter a valid card number."}, status=400)
    order.mark_paid(method)
    _after_paid(order)
    return Response(OrderSerializer(order, context={"request": request}).data)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def order_cancel(request, booking_id):
    order = _my_order(request, booking_id)
    if order.status == Order.Status.PENDING:
        order.status = Order.Status.CANCELLED
        order.save(update_fields=["status"])
    return Response(OrderSerializer(order, context={"request": request}).data)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def order_list(request):
    qs = request.user.orders.filter(status=Order.Status.PAID).select_related("event", "event__city", "slot").prefetch_related("tickets__ticket_type")
    return Response(OrderSerializer(qs, many=True, context={"request": request}).data)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def order_detail(request, booking_id):
    return Response(OrderSerializer(_my_order(request, booking_id), context={"request": request}).data)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def order_ticket_pdf(request, booking_id):
    order = get_object_or_404(Order, booking_id=booking_id)
    is_owner = order.user_id == request.user.id
    is_org = hasattr(request.user, "organizer") and order.event.organizer_id == request.user.organizer.id
    if not (is_owner or is_org or request.user.is_staff):
        return Response({"detail": "Not found."}, status=404)
    if order.status != Order.Status.PAID:
        return Response({"detail": "Tickets are available after payment."}, status=400)
    resp = HttpResponse(order_pdf(order), content_type="application/pdf")
    resp["Content-Disposition"] = f'attachment; filename="ticket-{order.booking_id}.pdf"'
    return resp


@api_view(["POST"])
def resend_tickets(request):
    value = (request.data.get("value") or "").strip()
    if not value:
        return Response({"detail": "Enter your email or booking ID."}, status=400)
    if "@" in value:
        orders = Order.objects.filter(status=Order.Status.PAID, buyer_email__iexact=value)[:10]
    else:
        orders = Order.objects.filter(status=Order.Status.PAID, booking_id=value.lstrip("#"))
    for o in orders:
        email_tickets(o)
    # Same answer either way so booking data can't be probed.
    return Response({"ok": True, "detail": "If we found bookings matching your details, the tickets are on their way to the booking email."})
