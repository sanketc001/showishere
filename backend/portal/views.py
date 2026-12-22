import csv
import datetime as dt
import io
from collections import OrderedDict
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from openpyxl import Workbook
from rest_framework import permissions
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from accounts.models import OTP
from catalog.models import Artist, CancellationRequest, Discount, Event, EventSlot, Organizer, TicketType
from catalog.serializers import ArtistSerializer
from catalog.services import free_package_problems, is_seat_plan, package_fee, seat_map_problems, slot_ticket_types
from config.utils import money
from orders.models import CheckinLog, CheckinStaff, Gate, Notification, Order, PayoutRequest, Ticket, Transaction
from orders.tickets import email_tickets

from .serializers import (
    AttendeeSerializer, DiscountSerializer, EventOrgDetailSerializer, EventOrgListSerializer, EventWriteSerializer,
    GateSerializer, OrganizerProfileSerializer, StaffSerializer, TicketTypeOrgSerializer,
)

PARSERS = [JSONParser, MultiPartParser, FormParser]


class IsOrganizer(permissions.BasePermission):
    message = "Organizer account required."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and hasattr(request.user, "organizer"))


def org_api(methods, parsers=None):
    def deco(fn):
        fn = permission_classes([IsOrganizer])(fn)
        if parsers:
            fn = parser_classes(parsers)(fn)
        return api_view(methods)(fn)

    return deco


def my_event(request, event_id):
    return get_object_or_404(Event, pk=event_id, organizer=request.user.organizer)


def event_mode(ev):
    """draft | pending | live | closed – mirrors eventMode() in the organizer frontend."""
    if ev.status in (Event.Status.DRAFT, Event.Status.REJECTED):
        return "draft"
    if ev.status == Event.Status.PENDING:
        return "pending"
    if ev.status == Event.Status.LIVE:
        last = ev.last_slot
        if last and (last.end_date or last.date) < timezone.localdate():
            return "closed"
        return "live"
    return "closed"


FROZEN_MSG = {
    "pending": "This event is awaiting admin approval – changes are locked until it is approved.",
    "closed": "This event has ended or was cancelled – only the attendee list can be downloaded.",
    "draft": "This action is available once the event is live.",
    "live": "This action is not available for a live event.",
}


def frozen(ev, allowed=("draft", "live")):
    """Response(400) if the event's mode is not in `allowed`, else None."""
    mode = event_mode(ev)
    if mode in allowed:
        return None
    return Response({"detail": FROZEN_MSG[mode], "mode": mode}, status=400)


FREE_PACKAGE_MSG = "Not available on the Free package."


def free_blocked(ev, what=FREE_PACKAGE_MSG):
    """Response(400) for features the Free package doesn't include, else None."""
    if ev.free_package:
        return Response({"detail": what, "package": "free"}, status=400)
    return None


def page(qs, request, size=10):
    try:
        p = max(1, int(request.query_params.get("page", 1)))
        size = min(100, max(1, int(request.query_params.get("size", size))))
    except ValueError:
        p = 1
    total = qs.count()
    return qs[(p - 1) * size: p * size], {"page": p, "size": size, "total": total, "pages": max(1, -(-total // size))}


def paid_tickets(org=None, event=None):
    qs = Ticket.objects.filter(order__status=Order.Status.PAID).exclude(status=Ticket.Status.CANCELLED)
    if org:
        qs = qs.filter(order__event__organizer=org)
    if event:
        qs = qs.filter(order__event=event)
    return qs


def pct_change(curr, prev):
    if not prev:
        return 100.0 if curr else 0.0
    return round((curr - prev) * 100.0 / prev, 1)


# ---- profile & KYC ----------------------------------------------------------

@org_api(["GET", "PATCH"], PARSERS)
def profile(request):
    org = request.user.organizer
    if request.method == "PATCH":
        ser = OrganizerProfileSerializer(org, data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        ser.save()
        if "logo" in request.FILES:
            org.logo = request.FILES["logo"]
            org.save()
    return Response(OrganizerProfileSerializer(org, context={"request": request}).data)


@org_api(["POST"])
def verify_contact_email(request):
    org = request.user.organizer
    email = (request.data.get("email") or "").strip().lower()
    ok, err = OTP.validate_code(email, request.data.get("code", ""), "verify")
    if not ok:
        return Response({"detail": err}, status=400)
    org.contact_email, org.contact_email_verified = email, True
    org.save()
    return Response(OrganizerProfileSerializer(org, context={"request": request}).data)


KYC_DOC_TYPES = (".jpg", ".jpeg", ".pdf")
KYC_DOC_MAX = 2 * 1024 * 1024


def _kyc_editable(org):
    return org.kyc_status not in (Organizer.KYC.PENDING, Organizer.KYC.APPROVED)


@org_api(["POST", "DELETE"], PARSERS)
def kyc_documents(request):
    org = request.user.organizer
    if not _kyc_editable(org):
        return Response({"detail": "Your KYC is already submitted."}, status=400)
    if request.method == "DELETE":
        field = request.query_params.get("field")
        if field in ("pan_document", "cheque_document"):
            setattr(org, field, None)
            org.save()
        return Response(OrganizerProfileSerializer(org, context={"request": request}).data)
    changed = False
    for field in ("pan_document", "cheque_document"):
        f = request.FILES.get(field)
        if not f:
            continue
        if not f.name.lower().endswith(KYC_DOC_TYPES):
            return Response({"detail": "Upload a .jpg or .pdf file only."}, status=400)
        if f.size > KYC_DOC_MAX:
            return Response({"detail": "File size should not be greater than 2 MB."}, status=400)
        setattr(org, field, f)
        changed = True
    if not changed:
        return Response({"detail": "Choose a file to upload."}, status=400)
    org.kyc_step = max(org.kyc_step, 2)
    org.save()
    return Response(OrganizerProfileSerializer(org, context={"request": request}).data)


def _client_ip(request):
    fwd = (request.META.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
    ip = fwd or request.META.get("REMOTE_ADDR", "")
    local = not ip or ip.startswith(("127.", "10.", "192.168.", "::1", "0.")) or ip == "localhost"
    if local:
        given = str(request.data.get("client_ip") or "").strip()[:64]
        if given:
            return given
    return ip or "unknown"


@org_api(["GET"])
def kyc_agreement(request):
    from .agreement import agreement_blocks, signatory

    org = request.user.organizer
    return Response({"blocks": agreement_blocks(org), "signatory": signatory(org), "valid_months": Organizer.VALIDITY_MONTHS})


@org_api(["POST", "DELETE"])
def kyc_sign(request):
    org = request.user.organizer
    if not _kyc_editable(org):
        return Response({"detail": "Your KYC is already submitted."}, status=400)
    if request.method == "DELETE":
        org.signature, org.agreement_signed_at, org.agreement_ip = "", None, ""
        org.save()
        return Response(OrganizerProfileSerializer(org, context={"request": request}).data)
    sig = str(request.data.get("signature") or "")
    if not sig.startswith("data:image/") or len(sig) > 1_500_000:
        return Response({"detail": "Draw or upload your signature (image under 1 MB)."}, status=400)
    org.signature = sig
    org.agreement_signed_at = timezone.now()
    org.agreement_ip = _client_ip(request)
    org.kyc_step = 3
    org.save()
    return Response(OrganizerProfileSerializer(org, context={"request": request}).data)


def kyc_missing(org):
    missing = [
        label for field, label in [
            ("name", "Organization name"), ("pan_number", "PAN number"), ("state", "State"), ("address", "Address"),
            ("contact_name", "Contact person name"), ("contact_email", "Contact email"),
            ("contact_phone", "Contact mobile"), ("bank_account_name", "Account holder name"),
            ("bank_account_type", "Type of account"), ("bank_name", "Bank name"),
            ("bank_account_number", "Account number"), ("bank_ifsc", "IFSC"),
            ("pan_document", "PAN card upload"), ("cheque_document", "Cancelled cheque / passbook upload"),
            ("signature", "Signed agreement"),
        ] if not getattr(org, field)
    ]
    if not org.contact_email_verified:
        missing.append("verified contact email")
    if not org.gst_number and not org.gst_declaration:
        missing.append("GST number or GST declaration")
    return missing


@org_api(["POST"])
def submit_kyc(request):
    from django.core.files.base import ContentFile

    from config import notify

    from .agreement import agreement_pdf

    org = request.user.organizer
    if not _kyc_editable(org):
        return Response({"detail": "Your KYC is already submitted."}, status=400)
    if request.data:
        ser = OrganizerProfileSerializer(org, data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        ser.save()
        org.refresh_from_db()
    missing = kyc_missing(org)
    if missing:
        return Response({"detail": "Please complete: " + ", ".join(missing) + "."}, status=400)
    org.kyc_status = Organizer.KYC.PENDING
    org.kyc_submitted_at = timezone.now()
    org.kyc_step = 3
    org.kyc_note = ""
    org.agreement_pdf.save(f"agreement-{org.pk}.pdf", ContentFile(agreement_pdf(org)), save=False)
    org.save()
    Notification.objects.create(
        user=request.user, title="KYC submitted",
        body="Your KYC details and documents have been submitted. You will receive an email once they are verified.",
        link="/organizer/profile",
    )
    notify.kyc_submitted(org)
    return Response(OrganizerProfileSerializer(org, context={"request": request}).data)


@org_api(["GET"])
def kyc_agreement_pdf(request):
    from .agreement import agreement_pdf

    org = request.user.organizer
    if org.agreement_pdf and not _kyc_editable(org):
        org.agreement_pdf.open("rb")
        data = org.agreement_pdf.read()
        org.agreement_pdf.close()
    else:
        data = agreement_pdf(org)
    resp = HttpResponse(data, content_type="application/pdf")
    resp["Content-Disposition"] = 'attachment; filename="ShowIsHere-Agreement.pdf"'
    return resp


# ---- dashboard ------------------------------------------------------------------

@org_api(["GET"])
def dashboard(request):
    org = request.user.organizer
    today = timezone.localdate()
    now = timezone.now()
    events = Event.objects.filter(organizer=org)
    tickets = paid_tickets(org)
    week_ago, two_weeks = now - dt.timedelta(days=7), now - dt.timedelta(days=14)

    capacity = TicketType.objects.filter(event__organizer=org).exclude(event__status__in=["cancelled", "rejected"]).aggregate(s=Sum("quantity"))["s"] or 0
    sold = tickets.count()
    revenue = Order.objects.filter(event__organizer=org, status="paid").aggregate(s=Sum("subtotal"))["s"] or Decimal(0)
    discounts = Order.objects.filter(event__organizer=org, status="paid").aggregate(s=Sum("discount_amount"))["s"] or Decimal(0)
    sold_week = tickets.filter(order__paid_at__gte=week_ago).count()
    sold_prev = tickets.filter(order__paid_at__gte=two_weeks, order__paid_at__lt=week_ago).count()
    rev_week = Order.objects.filter(event__organizer=org, status="paid", paid_at__gte=week_ago).aggregate(s=Sum("subtotal"))["s"] or 0
    rev_prev = Order.objects.filter(event__organizer=org, status="paid", paid_at__gte=two_weeks, paid_at__lt=week_ago).aggregate(s=Sum("subtotal"))["s"] or 0
    cap_added = TicketType.objects.filter(event__organizer=org, event__created_at__gte=week_ago).aggregate(s=Sum("quantity"))["s"] or 0

    # Every active (live, not yet ended) event – the dashboard shows them as a slider.
    live = [e for e in events.filter(status=Event.Status.LIVE).order_by("-created_at") if event_mode(e) == "live"]
    completion = []
    for e in live:
        cap = e.capacity()
        s = e.sold_count()
        buyers = list(Order.objects.filter(event=e, status="paid").order_by("-paid_at").values_list("buyer_name", flat=True)[:4])
        completion.append({
            "id": e.id, "title": e.title, "percent": round(s * 100 / cap) if cap else 0,
            "buyers": [b or "Guest" for b in buyers], "buyer_count": Order.objects.filter(event=e, status="paid").count(),
        })

    per_event = list(
        tickets.values("order__event__title").annotate(n=Count("id")).order_by("-n")[:4]
    )
    donut = [{"name": r["order__event__title"], "value": r["n"]} for r in per_event]

    start = today - dt.timedelta(days=6)
    top_types = list(tickets.values("ticket_type__name").annotate(n=Count("id")).order_by("-n").values_list("ticket_type__name", flat=True)[:3])
    daily = (
        tickets.filter(order__paid_at__date__gte=start)
        .annotate(d=TruncDate("order__paid_at"))
        .values("d", "ticket_type__name").annotate(n=Count("id"))
    )
    series = OrderedDict()
    for i in range(7):
        d = start + dt.timedelta(days=i)
        series[d] = {"day": d.strftime("%a"), **{t: 0 for t in top_types}}
    for row in daily:
        if row["d"] in series and row["ticket_type__name"] in top_types:
            series[row["d"]][row["ticket_type__name"]] = row["n"]

    slots = (
        EventSlot.objects.filter(event__organizer=org, date__gte=today)
        .exclude(event__status__in=["cancelled", "rejected", "draft"])
        .select_related("event").order_by("date", "start_time")[:8]
    )
    calendar = [
        {"title": s.event.title, "date": s.date, "start": s.start_time, "end": s.end_time, "venue": s.event.venue_name}
        for s in slots
    ]
    return Response({
        "organizer": {"name": org.name, "kyc_status": org.kyc_status},
        "wallet": wallet_numbers(org)["total_balance"],
        "kpis": {
            "total_tickets": capacity, "total_tickets_added": cap_added,
            "tickets_sold": sold, "sold_change": pct_change(sold_week, sold_prev),
            "revenue": money(revenue - discounts), "revenue_change": pct_change(float(rev_week), float(rev_prev)),
        },
        "completion": completion,
        "donut": {"sold": sold, "available": max(0, capacity - sold), "events": donut},
        "sales_by_day": {"types": top_types, "days": list(series.values())},
        "calendar": calendar,
        "counts": {s: events.filter(status=s).count() for s in Event.Status.values},
    })


@org_api(["GET"])
def buyers(request):
    org = request.user.organizer
    qs = Ticket.objects.filter(order__event__organizer=org).exclude(order__status="pending").select_related("order", "ticket_type", "order__event")
    q = request.query_params.get("q", "").strip()
    if q:
        qs = qs.filter(Q(code__icontains=q) | Q(attendee_name__icontains=q) | Q(attendee_email__icontains=q) | Q(ticket_type__name__icontains=q) | Q(attendee_phone__icontains=q))
    status = request.query_params.get("status")
    if status:
        qs = qs.filter(order__status=status)
    ttype = request.query_params.get("ticket_type")
    if ttype:
        qs = qs.filter(ticket_type__name=ttype)
    month = request.query_params.get("month")
    if month:
        try:
            y, m = map(int, month.split("-"))
            qs = qs.filter(order__created_at__year=y, order__created_at__month=m)
        except ValueError:
            pass
    qs = qs.order_by("-order__created_at")
    items, meta = page(qs, request, 12)
    data = [
        {
            "code": t.code, "name": t.attendee_name, "email": t.attendee_email, "phone": t.attendee_phone,
            "ticket_type": t.ticket_type.name, "event": t.order.event.title, "date": t.order.created_at,
            "status": "cancelled" if t.status == "cancelled" or t.order.status == "cancelled" else ("paid" if t.order.status == "paid" else t.order.status),
        }
        for t in items
    ]
    types = sorted(set(TicketType.objects.filter(event__organizer=org).values_list("name", flat=True)))
    return Response({"results": data, "meta": meta, "ticket_types": types})


@org_api(["GET"])
def queries(request):
    org = request.user.organizer
    from catalog.models import OrganizerQuery

    qs = OrganizerQuery.objects.filter(event__organizer=org).select_related("event")[:50]
    return Response([
        {"id": q.id, "event": q.event.title, "name": q.name, "email": q.email, "phone": q.phone, "message": q.message, "created_at": q.created_at}
        for q in qs
    ])


# ---- events -------------------------------------------------------------------

@org_api(["GET", "POST"], PARSERS)
def events(request):
    org = request.user.organizer
    if request.method == "POST":
        blocked = create_event_block(org)
        if blocked:
            return Response({"detail": blocked}, status=403)
        ser = EventWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ev = ser.save(organizer=org, status=Event.Status.DRAFT)
        _save_images(ev, request)
        return Response(EventOrgDetailSerializer(ev, context={"request": request}).data, status=201)
    qs = Event.objects.filter(organizer=org).select_related("category", "subcategory", "city")
    q = request.query_params.get("q", "").strip()
    if q:
        qs = qs.filter(title__icontains=q)
    status = request.query_params.get("status")
    if status:
        qs = qs.filter(status=status)
    return Response(EventOrgListSerializer(qs, many=True, context={"request": request}).data)


def create_event_block(org):
    """Same rule as canCreateEvent() in the frontend; returns an error message or ''."""
    if org.kyc_status == Organizer.KYC.APPROVED:
        return "Your KYC has expired, please renew." if org.kyc_expired else ""
    if org.kyc_status == Organizer.KYC.PENDING:
        return "" if not org.events.exists() else "While your KYC is being verified you can create only one event."
    return "Complete your KYC to create events."


def _save_images(ev, request):
    changed = False
    for field in ("banner", "thumbnail", "seat_map"):
        f = request.FILES.get(field)
        if f:
            if f.size > 8 * 1024 * 1024:
                continue
            setattr(ev, field, f)
            if field in ("banner", "thumbnail"):
                setattr(ev, f"{field}_url", "")
            changed = True
    if changed:
        ev.save()


@org_api(["GET", "PATCH", "DELETE"], PARSERS)
def event_detail(request, event_id):
    ev = my_event(request, event_id)
    if request.method == "DELETE":
        if ev.status != Event.Status.DRAFT:
            return Response({"detail": "Only drafts can be deleted. Request a cancellation instead."}, status=400)
        ev.delete()
        return Response(status=204)
    if request.method == "PATCH":
        blocked = frozen(ev)
        if blocked:
            return blocked
        data = _json_fields(request.data)
        if event_mode(ev) == "live":
            return _live_edit(request, ev, data)
        ser = EventWriteSerializer(ev, data=data, partial=True)
        ser.is_valid(raise_exception=True)
        is_free = ser.validated_data.get("is_free", ev.is_free)
        package = ser.validated_data.get("package", ev.package) if is_free else ""
        seat_mode = ser.validated_data.get("seat_mode", ev.seat_mode)
        if is_free and package == Event.Package.FREE and seat_mode == Event.SeatMode.SELECT:
            return Response({"detail": "The Free package has general entry only – \"Select Your Seat\" needs the Premium package."}, status=400)
        ev = ser.save(package=package)
        if not ev.is_free and ev.package_payment:
            ev.package_payment = {}
            ev.save(update_fields=["package_payment"])
        if ev.is_free:
            # A free event's tickets are free.
            ev.ticket_types.exclude(price=0, eb_price=None).update(price=0, eb_price=None, eb_quantity=0)
        _save_images(ev, request)
    return Response(EventOrgDetailSerializer(ev, context={"request": request}).data)


JSON_FIELDS = ("hashtags", "guide_answers", "attendee_form", "seat_map_layout")


def _json_fields(raw):
    """Multipart bodies carry JSON fields as strings – decode them."""
    import json

    data = raw.copy() if hasattr(raw, "copy") else dict(raw)
    if hasattr(raw, "getlist"):
        data = {k: raw.get(k) for k in raw.keys() if k not in raw.FILES} if hasattr(raw, "FILES") else {k: raw.get(k) for k in raw.keys()}
        for k in JSON_FIELDS:
            if k in data and isinstance(data[k], str):
                try:
                    data[k] = json.loads(data[k])
                except ValueError:
                    data[k] = [h for h in data[k].split(",") if h] if k == "hashtags" else {}
    return data


LIVE_FIELDS = ("title", "description", "min_age", "guide_answers", "contact_name", "contact_email", "contact_phone")


def _live_edit(request, ev, data):
    """Edits to a live event are queued in pending_changes until an admin approves them."""
    from django.core.files.storage import default_storage

    data = {k: v for k, v in data.items() if k not in ("wizard_step",) and k not in request.FILES}
    extra = [k for k in data if k not in LIVE_FIELDS]
    if extra:
        return Response({"detail": "For a live event only the title, description, artists, banner, minimum age, event guide and contact details can be changed."}, status=400)
    ser = EventWriteSerializer(ev, data=data, partial=True)
    ser.is_valid(raise_exception=True)
    changes = dict(ev.pending_changes or {})
    for k, v in ser.validated_data.items():
        if getattr(ev, k) != v:
            changes[k] = v
        else:
            changes.pop(k, None)
    for field in ("banner", "thumbnail"):
        f = request.FILES.get(field)
        if f:
            if f.size > 8 * 1024 * 1024:
                return Response({"detail": "Images must be under 8 MB."}, status=400)
            changes[field] = default_storage.save(f"events/pending/{ev.id}-{field}-{f.name}", f)
    if request.FILES.get("seat_map"):
        return Response({"detail": "The seat map of a live event can't be changed."}, status=400)
    _queue_changes(request, ev, changes)
    return Response(EventOrgDetailSerializer(ev, context={"request": request}).data)


def _queue_changes(request, ev, changes):
    from config import notify

    ev.pending_changes = changes
    ev.changes_submitted_at = timezone.now() if changes else None
    ev.save(update_fields=["pending_changes", "changes_submitted_at", "updated_at"])
    if changes:
        notify.event_changes_submitted(ev)
        Notification.objects.create(user=request.user, title="Changes sent for approval", body=f"Your changes to {ev.title} will appear after admin approval.", link=f"/organizer/events/{ev.id}/details")


@org_api(["PUT"])
def event_slots(request, event_id):
    ev = my_event(request, event_id)
    blocked = frozen(ev, ("draft",))
    if blocked:
        return blocked
    schedule = request.data.get("schedule_type") or ev.schedule_type
    repeat = request.data.get("repeat_mode") or ""
    if repeat not in ("", "daily", "weekly"):
        return Response({"detail": "Invalid repeat mode."}, status=400)
    slots = request.data.get("slots") or []
    parsed = []
    for s in slots:
        try:
            d = dt.date.fromisoformat(s["date"])
            st = dt.time.fromisoformat(s["start_time"][:5])
            et = dt.time.fromisoformat(s["end_time"][:5]) if s.get("end_time") else None
            ed = dt.date.fromisoformat(s["end_date"]) if s.get("end_date") else None
        except (KeyError, ValueError, TypeError):
            return Response({"detail": "Each date needs a valid date and start time."}, status=400)
        if ed and ed == d:
            ed = None
        if ed and ed < d:
            return Response({"detail": "End date can't be before the start date."}, status=400)
        # The duration is end time minus start time whatever the dates, so the end time must be later.
        if et and et <= st:
            return Response({"detail": "End time must be after start time."}, status=400)
        parsed.append((d, st, ed, et))
    if not parsed:
        return Response({"detail": "Add at least one date."}, status=400)
    if schedule == "single" and len(parsed) > 1:
        return Response({"detail": "A single event has one date & time."}, status=400)
    if len(set((d, st) for d, st, _, _ in parsed)) != len(parsed):
        return Response({"detail": "The same date & start time is added twice."}, status=400)
    if repeat == "weekly":
        first = min(d for d, _, _, _ in parsed)
        if any((d - first).days > 6 for d, _, _, _ in parsed):
            return Response({"detail": "Weekly shows can only be added for 7 days from the first date."}, status=400)
    parsed.sort(key=lambda x: (x[0], x[1]))
    with transaction.atomic():
        keep = []
        existing = list(ev.slots.all())
        for i, (d, st, ed, et) in enumerate(parsed):
            if i < len(existing):
                slot = existing[i]
                slot.date, slot.start_time, slot.end_date, slot.end_time = d, st, ed, et
                slot.save()
            else:
                slot = EventSlot.objects.create(event=ev, date=d, start_time=st, end_date=ed, end_time=et)
            keep.append(slot.id)
        ev.slots.exclude(id__in=keep).filter(orders__isnull=True).delete()
        ev.schedule_type = schedule if schedule in ("single", "recurring") else ev.schedule_type
        ev.repeat_mode = repeat if ev.schedule_type == "recurring" else ""
        first = ev.first_slot
        if first and first.duration_minutes:
            ev.duration_minutes = first.duration_minutes
        ev.save(update_fields=["schedule_type", "repeat_mode", "duration_minutes", "updated_at"])
    return Response(EventOrgDetailSerializer(ev, context={"request": request}).data)


@org_api(["PUT"])
def slot_seat_map(request, slot_id):
    """Seat map of one date & time. Its categories are the ticket types of that date; seats marked
    in a category can't outnumber that ticket's quantity (wheelchair seats count in the category
    they belong to). The event's own seat_map_layout keeps the first date's map."""
    slot = get_object_or_404(EventSlot, pk=slot_id, event__organizer=request.user.organizer)
    ev = slot.event
    blocked = frozen(ev, ("draft",))
    if blocked:
        return blocked
    layout = request.data.get("layout") or {}
    if layout and not is_seat_plan(layout):
        return Response({"detail": "That is not a seat map from the seat map creator."}, status=400)
    problems = seat_map_problems(layout, slot_ticket_types(slot))
    if problems:
        return Response({"detail": "More seats than tickets – " + "; ".join(problems) + "."}, status=400)
    slot.seat_map_layout = layout
    slot.save(update_fields=["seat_map_layout"])
    first = ev.first_slot
    ev.seat_map_layout = first.seat_map_layout if first else {}
    ev.save(update_fields=["seat_map_layout", "updated_at"])
    return Response(EventOrgDetailSerializer(ev, context={"request": request}).data)


@org_api(["PUT"])
def event_artists(request, event_id):
    ev = my_event(request, event_id)
    blocked = frozen(ev)
    if blocked:
        return blocked
    ids = list(Artist.objects.filter(id__in=request.data.get("ids") or []).values_list("id", flat=True))
    if event_mode(ev) == "live":
        changes = dict(ev.pending_changes or {})
        if set(ids) != set(ev.artists.values_list("id", flat=True)):
            changes["artists"] = ids
        else:
            changes.pop("artists", None)
        _queue_changes(request, ev, changes)
    else:
        ev.artists.set(ids)
    return Response(EventOrgDetailSerializer(ev, context={"request": request}).data)


def validate_for_submit(ev):
    errors = []
    if not ev.title:
        errors.append("event title")
    if not ev.category_id:
        errors.append("event category")
    if not (ev.banner or ev.banner_url):
        errors.append("banner image")
    if not ev.slots.exists():
        errors.append("date & time")
    if not ev.venue_name or not ev.city_id:
        errors.append("venue and city")
    if not ev.ticket_types.exists():
        errors.append("at least one ticket type")
    elif ev.slots.count() > 1:
        missing = ev.slots.exclude(ticket_types__isnull=False)
        if missing.exists() and not ev.ticket_types.filter(slot__isnull=True).exists():
            errors.append("tickets for every date & time")
    if not [h for h in (ev.hashtags or []) if h]:
        errors.append("at least one hashtag")
    if ev.seat_mode == Event.SeatMode.SELECT:
        slots = list(ev.slots.all())
        legacy = len(slots) == 1 and is_seat_plan(ev.seat_map_layout)
        if not slots or (not legacy and any(not is_seat_plan(s.seat_map_layout) for s in slots)):
            errors.append("a seat map for every date & time (Select your seat)" if len(slots) > 1 else "a seat map (Select your seat)")
    if not ev.description.strip():
        errors.append("the full description")
    if ev.min_age is None:
        errors.append("the minimum age limit")
    if ev.is_free and not ev.package:
        errors.append("a package for the free event (Free or Premium)")
    if ev.free_package:
        errors.extend(free_package_problems(ev))
    if len(ev.title) > Event.TITLE_MAX:
        errors.append(f"a title within {Event.TITLE_MAX} characters")
    if not (ev.contact_name and ev.contact_phone):
        errors.append("contact name and mobile")
    return errors


@org_api(["POST"])
def event_submit(request, event_id):
    ev = my_event(request, event_id)
    org = request.user.organizer
    if ev.status not in (Event.Status.DRAFT, Event.Status.REJECTED):
        return Response({"detail": "This event was already submitted."}, status=400)
    if org.kyc_status not in (Organizer.KYC.APPROVED, Organizer.KYC.PENDING):
        return Response({"detail": "Complete your KYC before submitting events."}, status=400)
    errors = validate_for_submit(ev)
    if errors:
        return Response({"detail": "Please add: " + ", ".join(errors) + "."}, status=400)
    if ev.needs_package_payment:
        return Response({"detail": "Pay the Premium package fee to submit this event.", "payment_required": True}, status=402)
    from config import notify

    ev.status = Event.Status.PENDING
    ev.rejection_reason = ""
    ev.submitted_at = timezone.now()
    ev.save()
    notify.event_submitted(ev)
    Notification.objects.create(user=request.user, title="Event submitted", body=f"{ev.title} is pending approval.", link="/organizer/events")
    return Response(EventOrgDetailSerializer(ev, context={"request": request}).data)


PAY_METHODS = ("UPI", "CARD", "NETBANKING", "WALLET")


@org_api(["GET", "POST"])
def package_payment(request, event_id):
    """Premium package (free events): ₹500 + 18% GST, paid by the organizer before submitting."""
    import re

    ev = my_event(request, event_id)
    org = request.user.organizer
    if request.method == "GET":
        return Response({"fee": package_fee(org), "payment": ev.package_payment or None, "required": ev.needs_package_payment})
    if not (ev.is_free and ev.package == Event.Package.PREMIUM):
        return Response({"detail": "Only a free event on the Premium package has a package fee."}, status=400)
    if not ev.needs_package_payment:
        return Response({"detail": "The Premium package is already paid."}, status=400)
    if ev.status not in (Event.Status.DRAFT, Event.Status.REJECTED):
        return Response({"detail": "This event was already submitted."}, status=400)
    method = request.data.get("method", "UPI")
    if method not in PAY_METHODS:
        return Response({"detail": "Choose a payment method."}, status=400)
    if method == "UPI" and not re.match(r"^[\w.\-]{2,}@[a-zA-Z]{2,}$", request.data.get("upi_id", "")):
        return Response({"detail": "Enter a valid UPI ID (e.g. name@bank)."}, status=400)
    if method == "CARD" and len(re.sub(r"\D", "", request.data.get("card_number", ""))) < 12:
        return Response({"detail": "Enter a valid card number."}, status=400)
    ev.package_payment = {**package_fee(org), "method": method, "paid_at": timezone.now().isoformat(),
                          "reference": f"PKG{ev.id}{timezone.now().strftime('%y%m%d%H%M%S')}"}
    ev.save(update_fields=["package_payment", "updated_at"])
    Notification.objects.create(user=request.user, title="Premium package paid",
                                body=f"₹{ev.package_payment['total']} for {ev.title}.", link=f"/organizer/events/{ev.id}/edit")
    return Response(EventOrgDetailSerializer(ev, context={"request": request}).data)


@org_api(["POST"])
def event_duplicate(request, event_id):
    src = my_event(request, event_id)
    blocked = create_event_block(request.user.organizer)
    if blocked:
        return Response({"detail": blocked}, status=403)
    with transaction.atomic():
        artists = list(src.artists.all())
        slots = list(src.slots.all())
        types = list(src.ticket_types.all())
        ev = Event.objects.get(pk=src.pk)
        ev.pk = None
        ev.id = None
        ev.slug = ""
        ev.title = f"{src.title} (Copy)"
        ev.status = Event.Status.DRAFT
        ev.views = 0
        ev.published_at = None
        ev.is_promoted = ev.is_featured = False
        ev.package_payment = {}
        ev.save()
        ev.artists.set(artists)
        for s in slots:
            EventSlot.objects.create(event=ev, date=s.date, start_time=s.start_time, end_date=s.end_date, end_time=s.end_time,
                                     seat_map_layout=s.seat_map_layout)
        for t in types:
            t.pk = None
            t.id = None
            t.event = ev
            t.is_paused = False
            t.save()
    return Response(EventOrgListSerializer(ev, context={"request": request}).data, status=201)


def _cancel_info(r):
    if not r:
        return None
    return {
        "request_id": r.request_id, "reason": r.reason, "description": r.description, "status": r.status,
        "admin_note": r.admin_note, "created_at": r.created_at, "decided_at": r.decided_at,
    }


@org_api(["GET", "POST"], PARSERS)
def event_cancel(request, event_id):
    from config import notify

    ev = my_event(request, event_id)
    if request.method == "GET":
        return Response({
            "request": _cancel_info(ev.cancellation_requests.first()), "reasons": CancellationRequest.REASONS,
            "can_request": event_mode(ev) == "live",
        })
    if event_mode(ev) != "live":
        return Response({"detail": "Only live events can be cancelled."}, status=400)
    reason = (request.data.get("reason") or "").strip()
    desc = (request.data.get("description") or "").strip()
    if not reason or not desc:
        return Response({"detail": "Reason and description are required."}, status=400)
    if ev.cancellation_requests.filter(status="pending").exists():
        return Response({"detail": "A cancellation request is already under review."}, status=400)
    f = request.FILES.get("attachment")
    if f and f.size > 5 * 1024 * 1024:
        return Response({"detail": "Attachment must be under 5 MB."}, status=400)
    r = CancellationRequest.objects.create(event=ev, reason=reason[:80], description=desc[:1000], attachment=f)
    notify.cancellation_requested(r)
    return Response({
        "ok": True, "request": _cancel_info(r),
        "detail": f"Cancellation request {r.request_id} submitted. Our team will get back to you.",
    })


# ---- tickets -------------------------------------------------------------------

@org_api(["GET", "POST"])
def ticket_types(request, event_id):
    ev = my_event(request, event_id)
    if request.method == "POST":
        # New ticket types only while drafting; a live event changes the existing ones.
        blocked = frozen(ev, ("draft",))
        if blocked:
            return blocked
        data = request.data.copy() if hasattr(request.data, "copy") else dict(request.data)
        copy_all = str(data.pop("copy_to_all", "")).lower() in ("1", "true", "yes")
        slot_id = data.get("slot") or None
        slots = list(ev.slots.all())
        if slot_id and not any(s.id == int(slot_id) for s in slots):
            return Response({"detail": "Invalid date & time."}, status=400)
        if not slot_id and len(slots) == 1:
            slot_id = slots[0].id
        targets = [s.id for s in slots] if copy_all and slots else [int(slot_id) if slot_id else None]
        if not slot_id and not copy_all and len(slots) > 1:
            return Response({"detail": "Choose the date & time for this ticket."}, status=400)
        if ev.free_package:
            try:
                qty = int(data.get("quantity") or 0)
            except (TypeError, ValueError):
                qty = 0
            if qty > Event.FREE_PACKAGE_LIMIT:
                return Response({"detail": f"The Free package allows up to {Event.FREE_PACKAGE_LIMIT} registrations per ticket."}, status=400)
            taken = ev.ticket_types.filter(slot__isnull=True).exists() or ev.ticket_types.filter(slot_id__in=[t for t in targets if t]).exists()
            if taken or (copy_all and ev.ticket_types.exists()):
                return Response({"detail": "The Free package allows only 1 ticket type per date & time."}, status=400)
        with transaction.atomic():
            for sid in targets:
                ser = TicketTypeOrgSerializer(data={**data, "slot": sid}, context={"event": ev})
                ser.is_valid(raise_exception=True)
                if ev.is_free:
                    ser.save(event=ev, price=0, eb_price=None, eb_quantity=0)
                else:
                    ser.save(event=ev)
    return Response(TicketTypeOrgSerializer(ev.ticket_types.select_related("slot"), many=True).data)


LIVE_TICKET_FIELDS = ("quantity", "eb_price", "eb_quantity", "eb_start", "eb_end", "is_paused", "sale_end")


@org_api(["PATCH", "DELETE"])
def ticket_type_detail(request, ticket_id):
    tt = get_object_or_404(TicketType, pk=ticket_id, event__organizer=request.user.organizer)
    mode = event_mode(tt.event)
    if request.method == "DELETE":
        if mode != "draft":
            return Response({"detail": "Tickets of a submitted event can't be deleted. Pause it instead."}, status=400)
        if tt.tickets.exists():
            return Response({"detail": "Tickets were already sold. Pause this ticket instead."}, status=400)
        tt.delete()
        return Response(status=204)
    blocked = frozen(tt.event)
    if blocked:
        return blocked
    if tt.event.free_package and mode == "live":
        return Response({"detail": "On the Free package a live event's tickets can't be paused or edited."}, status=400)
    data = dict(request.data)
    if tt.event.free_package and "quantity" in data and int(data["quantity"] or 0) > Event.FREE_PACKAGE_LIMIT:
        return Response({"detail": f"The Free package allows up to {Event.FREE_PACKAGE_LIMIT} registrations per ticket."}, status=400)
    if mode == "live":
        data.pop("slot", None)
        if "name" in data and str(data["name"]).strip() != tt.name:
            return Response({"detail": "Ticket name can't be changed for a live event."}, status=400)
        if "price" in data and data["price"] not in (None, "") and Decimal(str(data["price"])) != tt.price:
            return Response({"detail": "Ticket price can't be changed for a live event."}, status=400)
        data = {k: v for k, v in data.items() if k in LIVE_TICKET_FIELDS}
    ser = TicketTypeOrgSerializer(tt, data=data, partial=True)
    ser.is_valid(raise_exception=True)
    if "quantity" in ser.validated_data and ser.validated_data["quantity"] < tt.sold():
        return Response({"detail": f"Quantity can't be lower than tickets sold ({tt.sold()})."}, status=400)
    if tt.event.is_free:
        ser.save(price=0, eb_price=None, eb_quantity=0)
    else:
        ser.save()
    return Response(TicketTypeOrgSerializer(tt).data)


# ---- discounts -----------------------------------------------------------------

@org_api(["GET", "POST"])
def discounts(request, event_id):
    ev = my_event(request, event_id)
    if request.method == "POST":
        blocked = frozen(ev) or free_blocked(ev, "Discounts are not available on the Free package.")
        if blocked:
            return blocked
        ser = DiscountSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        code = (ser.validated_data.get("code") or "").upper()
        if code and Discount.objects.filter(event=ev, code=code).exists():
            return Response({"detail": "This coupon code already exists for the event."}, status=400)
        types = [t for t in ser.validated_data.get("ticket_types", []) if t.event_id == ev.id]
        d = ser.save(event=ev)
        d.ticket_types.set(types)
    past = Event.objects.filter(organizer=request.user.organizer).exclude(pk=ev.pk).filter(orders__status="paid").distinct()
    return Response({
        "results": DiscountSerializer(ev.discounts.all(), many=True).data,
        "past_events": [{"id": e.id, "title": e.title} for e in past],
    })


@org_api(["PATCH", "DELETE"])
def discount_detail(request, discount_id):
    d = get_object_or_404(Discount, pk=discount_id, event__organizer=request.user.organizer)
    blocked = frozen(d.event) or free_blocked(d.event, "Discounts are not available on the Free package.")
    if blocked:
        return blocked
    if request.method == "DELETE":
        d.delete()
        return Response(status=204)
    ser = DiscountSerializer(d, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    ser.save()
    return Response(DiscountSerializer(d).data)


# ---- artists ------------------------------------------------------------------

@org_api(["GET", "POST"], PARSERS)
def artists(request):
    if request.method == "POST":
        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"detail": "Artist name is required."}, status=400)
        a = Artist.objects.create(
            name=name[:120], role=(request.data.get("role") or "Artist")[:60], bio=request.data.get("bio", ""),
            photo=request.FILES.get("photo"), created_by=request.user.organizer,
        )
        return Response(ArtistSerializer(a, context={"request": request}).data, status=201)
    q = request.query_params.get("q", "").strip()
    qs = Artist.objects.all()
    if q:
        qs = qs.filter(name__icontains=q)
    return Response(ArtistSerializer(qs[:20], many=True, context={"request": request}).data)


@org_api(["GET"])
def seatmap_templates(request):
    """Seat map layouts saved on the server, offered by the seat map editor's Load button."""
    from catalog.models import SeatMapTemplate

    return Response([
        {"id": t.id, "name": t.name, "venue_name": t.venue_name, "city": t.city.name if t.city else "", "seats": t.seat_count(), "layout": t.layout}
        for t in SeatMapTemplate.objects.filter(is_active=True).select_related("city")
    ])


# ---- per-event analytics ----------------------------------------------------------

@org_api(["GET"])
def event_overview(request, event_id):
    ev = my_event(request, event_id)
    today = timezone.localdate()
    orders = Order.objects.filter(event=ev, status="paid")
    tickets = paid_tickets(event=ev)

    def rev_between(a, b):
        return float(orders.filter(paid_at__date__gte=a, paid_at__date__lte=b).aggregate(s=Sum("subtotal"))["s"] or 0)

    week_start = today - dt.timedelta(days=6)
    days = []
    for i in range(7):
        d = week_start + dt.timedelta(days=i)
        days.append({
            "day": d.strftime("%a"),
            "this": rev_between(d, d),
            "prev": rev_between(d - dt.timedelta(days=7), d - dt.timedelta(days=7)),
            "tickets": tickets.filter(order__paid_at__date=d).count(),
            "prev_tickets": tickets.filter(order__paid_at__date=d - dt.timedelta(days=7)).count(),
        })
    cap = ev.capacity()
    sold = tickets.count()
    eb = tickets.filter(is_early_bird=True)
    recent = orders.order_by("-paid_at").prefetch_related("tickets__ticket_type")[:5]
    first = ev.first_slot
    return Response({
        "event": {"id": ev.id, "title": ev.title, "status": ev.status, "city": ev.city.name if ev.city else "", "venue": ev.venue_name},
        "progress": round(sold * 100 / cap) if cap else 0,
        "sale_trend": {"this_week": sum(d["this"] for d in days), "prev_week": sum(d["prev"] for d in days), "days": days},
        "earlybird": {"sold": eb.count() or sold, "total": cap, "gross": float(orders.aggregate(s=Sum("subtotal"))["s"] or 0), "is_eb": eb.exists()},
        "gross": float((orders.aggregate(s=Sum("subtotal"))["s"] or 0) - (orders.aggregate(s=Sum("discount_amount"))["s"] or 0)),
        "category": {"sold": sold, "online": tickets.filter(is_offline=False).count(), "offline": tickets.filter(is_offline=True).count()},
        "recent": [
            {
                "name": o.buyer_name, "city": o.buyer_email, "amount": float(o.total),
                "label": ", ".join(f"{t.ticket_type.name[:3].upper()} x{1}" for t in o.tickets.all()[:1]) + (f" x{o.tickets.count()}" if o.tickets.count() > 1 else ""),
                "qty": o.tickets.count(), "type": o.tickets.first().ticket_type.name if o.tickets.exists() else "",
            }
            for o in recent
        ],
        "recent_week": tickets.filter(order__paid_at__date__gte=week_start).count(),
        "recent_prev_week": tickets.filter(order__paid_at__date__gte=week_start - dt.timedelta(days=7), order__paid_at__date__lt=week_start).count(),
        "goal": {"goal": ev.goal_seats or cap, "sold": sold},
        "starts_at": first.starts_at if first else None,
    })


def _slot_label(slot):
    if not slot:
        return "All dates"
    end = f" to {slot.end_time:%I:%M %p}" if slot.end_time else ""
    return f"{slot.date:%a, %d %b} · {slot.start_time:%I:%M %p}{end}"


@org_api(["GET"])
def attendees(request, event_id):
    ev = my_event(request, event_id)
    base = Ticket.objects.filter(order__event=ev, order__status="paid").select_related("ticket_type", "order")
    q = request.query_params.get("q", "").strip()
    if q:
        base = base.filter(Q(attendee_name__icontains=q) | Q(attendee_email__icontains=q) | Q(code__icontains=q))
    tt = request.query_params.get("ticket_type")
    if tt:
        base = base.filter(ticket_type_id=tt)
    order = "-order__created_at" if request.query_params.get("sort") != "oldest" else "order__created_at"
    online = base.filter(is_offline=False).order_by(order)
    offline = base.filter(is_offline=True).exclude(status=Ticket.Status.CANCELLED).order_by(order)
    online_page, online_meta = page(online, request, 8)
    labels = []
    for t in online_page:
        for a in t.form_answers or []:
            if a.get("label") and a["label"] not in labels:
                labels.append(a["label"])
    slots = list(ev.slots.all())
    return Response({
        "mode": event_mode(ev),
        "total": base.exclude(status="cancelled").count(),
        "online": AttendeeSerializer(online_page, many=True).data,
        "online_meta": online_meta,
        "form_labels": labels,
        "offline": AttendeeSerializer(offline[:200], many=True).data,
        "offline_count": offline.count(),
        "slots": [{"id": s.id, "label": _slot_label(s)} for s in slots],
        "ticket_types": [
            {"id": t.id, "name": t.name, "price": str(t.price), "available": t.breakdown()["regular_available"], "slot": t.slot_id}
            for t in ev.ticket_types.all()
        ],
    })


@org_api(["POST"])
def add_offline(request, event_id):
    ev = my_event(request, event_id)
    blocked = frozen(ev, ("live",)) or free_blocked(ev, "Offline tickets are not available on the Free package.")
    if blocked:
        return blocked
    tt = get_object_or_404(TicketType, pk=request.data.get("ticket_type"), event=ev)
    slots = list(ev.slots.all())
    slot = None
    if request.data.get("slot"):
        slot = next((s for s in slots if str(s.id) == str(request.data["slot"])), None)
        if not slot:
            return Response({"detail": "Select a valid event date."}, status=400)
    elif len(slots) == 1:
        slot = slots[0]
    elif tt.slot_id:
        slot = tt.slot
    else:
        return Response({"detail": "Select the event date."}, status=400)
    if tt.slot_id and slot and tt.slot_id != slot.id:
        return Response({"detail": "This ticket type is not sold for the selected date."}, status=400)
    try:
        qty = int(request.data.get("qty", 1))
    except (TypeError, ValueError):
        qty = 0
    if qty < 1 or qty > 500:
        return Response({"detail": "Quantity must be between 1 and 500."}, status=400)
    # Offline tickets have their own quantity: they never take from (or add to) the online
    # inventory. Each one carries the category's regular price – never the early-bird price.
    with transaction.atomic():
        order = Order.objects.create(event=ev, slot=slot, buyer_name="Offline", status=Order.Status.PAID, payment_method="OFFLINE", is_offline=True, paid_at=timezone.now())
        for _ in range(qty):
            Ticket.objects.create(order=order, ticket_type=tt, price=tt.price, is_offline=True, attendee_name="Guest")
    return Response({"ok": True, "detail": f"{qty} offline ticket(s) added."}, status=201)


def _org_ticket(request, code):
    return get_object_or_404(Ticket.objects.select_related("order", "order__event"), code=code, order__event__organizer=request.user.organizer)


@org_api(["DELETE"])
def ticket_delete(request, code):
    t = _org_ticket(request, code)
    if not t.is_offline:
        return Response({"detail": "Online tickets can't be deleted."}, status=400)
    blocked = frozen(t.order.event, ("live",))
    if blocked:
        return blocked
    t.status = Ticket.Status.CANCELLED
    t.save(update_fields=["status"])
    return Response(status=204)


@org_api(["GET"])
def ticket_pdf(request, code):
    from orders.tickets import tickets_pdf

    t = _org_ticket(request, code)
    if t.status == Ticket.Status.CANCELLED:
        return Response({"detail": "This ticket was deleted."}, status=400)
    resp = HttpResponse(tickets_pdf([t]), content_type="application/pdf")
    resp["Content-Disposition"] = f'attachment; filename="e-ticket-{t.code}.pdf"'
    return resp


@org_api(["GET"])
def offline_tickets_pdf(request, event_id):
    from orders.tickets import tickets_pdf

    ev = my_event(request, event_id)
    tickets = list(
        Ticket.objects.filter(order__event=ev, order__status="paid", is_offline=True)
        .exclude(status=Ticket.Status.CANCELLED).select_related("ticket_type", "order", "order__event", "order__slot")
    )
    if not tickets:
        return Response({"detail": "No offline tickets yet."}, status=400)
    resp = HttpResponse(tickets_pdf(tickets), content_type="application/pdf")
    resp["Content-Disposition"] = f'attachment; filename="offline-e-tickets-{ev.slug}.pdf"'
    return resp


@org_api(["POST"])
def ticket_resend(request, code):
    t = _org_ticket(request, code)
    blocked = frozen(t.order.event, ("live",)) or free_blocked(t.order.event, "Resending tickets is not available on the Free package.")
    if blocked:
        return blocked
    sent = email_tickets(t.order, t.attendee_email or t.order.buyer_email)
    return Response({"ok": sent, "detail": "Ticket sent to the booking email." if sent else "No email on this booking."})


@org_api(["POST"])
def ticket_transfer(request, code):
    t = _org_ticket(request, code)
    blocked = frozen(t.order.event, ("live",))
    if blocked:
        return blocked
    name = (request.data.get("name") or "").strip()
    email = (request.data.get("email") or "").strip()
    if not name or "@" not in email:
        return Response({"detail": "Enter the new attendee's name and email."}, status=400)
    t.transferred_from = f"{t.attendee_name} <{t.attendee_email}>"
    t.attendee_name, t.attendee_email = name, email
    t.save()
    email_tickets(t.order, email)
    return Response(AttendeeSerializer(t).data)


@org_api(["POST"])
def ticket_message(request, code):
    t = _org_ticket(request, code)
    blocked = frozen(t.order.event, ("live",))
    if blocked:
        return blocked
    msg = (request.data.get("message") or "").strip()
    if not msg:
        return Response({"detail": "Write a message."}, status=400)
    from django.core.mail import send_mail
    from django.conf import settings

    to = t.attendee_email or t.order.buyer_email
    if to:
        send_mail(f"Message from {t.order.event.organizer.name}", msg, settings.DEFAULT_FROM_EMAIL, [to], fail_silently=True)
    if t.order.user:
        Notification.objects.create(user=t.order.user, title=f"Message from {t.order.event.organizer.name}", body=msg[:300])
    return Response({"ok": True, "detail": "Message sent."})


@org_api(["GET"])
def attendees_export(request, event_id):
    ev = my_event(request, event_id)
    wb = Workbook()
    ws = wb.active
    ws.title = "Online"
    base = Ticket.objects.filter(order__event=ev, order__status="paid").select_related("ticket_type", "order")
    online = list(base.filter(is_offline=False))
    labels = []
    for t in online:
        for a in t.form_answers or []:
            if a.get("label") and a["label"] not in labels:
                labels.append(a["label"])
    # Attendee-form answers follow the registration time.
    ws.append(["Ticket ID", "Booking ID", "Name", "Email", "Phone", "Ticket Type", "Price", "Status", "Registered", *labels, "Checked in"])
    for t in online:
        answers = {a.get("label"): a.get("answer", "") for a in t.form_answers or []}
        ws.append([
            t.code, t.order.booking_id, t.attendee_name, t.attendee_email, t.attendee_phone, t.ticket_type.name, float(t.price),
            t.get_status_display(), timezone.localtime(t.order.created_at).strftime("%d %b %Y %I:%M %p"),
            *[", ".join(map(str, v)) if isinstance(v, list) else str(v or "") for v in (answers.get(l, "") for l in labels)],
            timezone.localtime(t.checked_in_at).strftime("%d %b %Y %I:%M %p") if t.checked_in_at else "",
        ])
    ws2 = wb.create_sheet("Offline")
    ws2.append(["Ticket ID", "Ticket Type", "Price", "Status", "Added On"])
    for t in base.filter(is_offline=True):
        ws2.append([t.code, t.ticket_type.name, 0, t.get_status_display(), timezone.localtime(t.created_at).strftime("%d %b %Y %I:%M %p")])
    buf = io.BytesIO()
    wb.save(buf)
    resp = HttpResponse(buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = f'attachment; filename="attendees-{ev.slug}.xlsx"'
    return resp


# ---- check-in setup ----------------------------------------------------------------

@org_api(["GET", "POST"])
def gates(request, event_id):
    ev = my_event(request, event_id)
    if request.method == "POST":
        blocked = frozen(ev)
        if blocked:
            return blocked
        name = (request.data.get("name") or "").strip()
        if ev.free_package:
            if ev.gates.exists():
                return Response({"detail": "The Free package has 1 gate only."}, status=400)
            name = Event.FREE_PACKAGE_GATE
        if not name:
            return Response({"detail": "Gate name is required."}, status=400)
        if ev.gates.filter(name__iexact=name).exists():
            return Response({"detail": "A gate with this name already exists."}, status=400)
        g = Gate.objects.create(event=ev, name=name[:60])
        g.ticket_types.set(ev.ticket_types.filter(id__in=request.data.get("ticket_types") or []))
    return Response(GateSerializer(ev.gates.prefetch_related("ticket_types"), many=True).data)


@org_api(["PATCH", "DELETE"])
def gate_detail(request, gate_id):
    g = get_object_or_404(Gate, pk=gate_id, event__organizer=request.user.organizer)
    blocked = frozen(g.event)
    if blocked:
        return blocked
    if request.method == "DELETE":
        g.delete()
        return Response(status=204)
    if "name" in request.data and not g.event.free_package:
        g.name = request.data["name"][:60]
        g.save()
    if "ticket_types" in request.data:
        g.ticket_types.set(g.event.ticket_types.filter(id__in=request.data["ticket_types"]))
    return Response(GateSerializer(g).data)


@org_api(["GET", "POST"])
def staff(request, event_id):
    ev = my_event(request, event_id)
    if request.method == "POST":
        blocked = frozen(ev)
        if blocked:
            return blocked
        if ev.free_package and ev.staff.exists():
            return Response({"detail": "The Free package has 1 check-in staff only."}, status=400)
        ser = StaffSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        gate = ser.validated_data.get("gate")
        if gate and gate.event_id != ev.id:
            return Response({"detail": "Invalid gate."}, status=400)
        s = ser.save(event=ev)
        s.ticket_types.set([t for t in ser.validated_data.get("ticket_types", []) if t.event_id == ev.id])
    return Response(StaffSerializer(ev.staff.select_related("gate").prefetch_related("ticket_types"), many=True).data)


@org_api(["PATCH", "DELETE"])
def staff_detail(request, staff_id):
    s = get_object_or_404(CheckinStaff, pk=staff_id, event__organizer=request.user.organizer)
    blocked = frozen(s.event)
    if blocked:
        return blocked
    if request.method == "DELETE":
        s.delete()
        return Response(status=204)
    ser = StaffSerializer(s, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    ser.save()
    return Response(StaffSerializer(s).data)


def checkin_stats(ev):
    tickets = paid_tickets(event=ev)
    total = tickets.count()
    checked = tickets.filter(status=Ticket.Status.USED)
    hour_ago = timezone.now() - dt.timedelta(hours=1)
    gates_data = []
    for g in ev.gates.prefetch_related("ticket_types", "staff"):
        ids = list(g.ticket_types.values_list("id", flat=True))
        assigned = tickets.filter(ticket_type_id__in=ids).count() if ids else 0
        done = checked.filter(checked_in_gate=g).count()
        staff_list = list(g.staff.all())
        gates_data.append({
            "id": g.id, "name": g.name, "assigned": assigned, "checked_in": done,
            "percent": round(done * 100 / assigned) if assigned else 0,
            "staff": len(staff_list), "active": sum(1 for s in staff_list if s.is_online),
            "online": any(s.is_online for s in staff_list),
        })
    by_type = []
    for tt in ev.ticket_types.all():
        n = tickets.filter(ticket_type=tt).count()
        c = checked.filter(ticket_type=tt).count()
        by_type.append({"name": tt.name, "total": n, "checked_in": c, "percent": round(c * 100 / n) if n else 0})
    return {
        "total": total,
        "checked_in": checked.count(),
        "percent": round(checked.count() * 100 / total, 1) if total else 0,
        "last_hour": checked.filter(checked_in_at__gte=hour_ago).count(),
        "remaining": total - checked.count(),
        "online": tickets.filter(is_offline=False).count(),
        "offline": tickets.filter(is_offline=True).count(),
        "gates": gates_data,
        "by_type": by_type,
    }


@org_api(["GET"])
def checkin_overview(request, event_id):
    ev = my_event(request, event_id)
    logs = CheckinLog.objects.filter(event=ev, result="success").select_related("ticket", "ticket__ticket_type", "staff", "gate")[:20]
    return Response({
        "mode": event_mode(ev),
        "stats": checkin_stats(ev),
        "live": [
            {
                "time": l.created_at, "name": l.ticket.attendee_name if l.ticket else "", "phone": l.ticket.attendee_phone if l.ticket else "",
                "gate": l.gate.name if l.gate else "", "staff": l.staff.name if l.staff else "",
                "ticket_type": l.ticket.ticket_type.name if l.ticket else "", "mode": "offline" if l.ticket and l.ticket.is_offline else "online",
            }
            for l in logs
        ],
        "staff": StaffSerializer(ev.staff.select_related("gate"), many=True).data,
        "synced_at": timezone.now(),
    })


# ---- paycheque -------------------------------------------------------------------

def wallet_numbers(org):
    txns = Transaction.objects.filter(organizer=org)
    received = txns.filter(category__in=["receive", "topup"], status="success").aggregate(s=Sum("amount"))["s"] or Decimal(0)
    sent = txns.filter(category__in=["send", "refund"], status="success").aggregate(s=Sum("amount"))["s"] or Decimal(0)
    in_progress = txns.filter(category="send", status="progress").aggregate(s=Sum("amount"))["s"] or Decimal(0)
    total = received - sent
    return {"total_balance": money(total), "funds_available": money(max(Decimal(0), total - in_progress)), "in_progress": money(in_progress)}


@org_api(["GET"])
def wallet(request):
    org = request.user.organizer
    data = wallet_numbers(org)
    recent = Transaction.objects.filter(organizer=org, category="send").exclude(status="failed")[:2]
    data["recent_payouts"] = [{"date": t.created_at, "amount": t.amount, "status": t.status} for t in recent]
    return Response(data)


def _txn_qs(request):
    org = request.user.organizer
    qs = Transaction.objects.filter(organizer=org)
    tab = request.query_params.get("tab")
    if tab == "sent":
        qs = qs.filter(category__in=["send", "refund"])
    elif tab == "received":
        qs = qs.filter(category__in=["receive", "topup"])
    q = request.query_params.get("q", "").strip()
    if q:
        qs = qs.filter(txn_id__icontains=q)
    rng = request.query_params.get("range")
    if rng and rng.isdigit():
        qs = qs.filter(created_at__gte=timezone.now() - dt.timedelta(days=int(rng)))
    month = request.query_params.get("month")
    if month:
        try:
            y, m = map(int, month.split("-"))
            qs = qs.filter(created_at__year=y, created_at__month=m)
        except ValueError:
            pass
    sort = request.query_params.get("sort", "-created_at")
    if sort.lstrip("-") in ("created_at", "amount", "status", "category", "txn_id"):
        qs = qs.order_by(sort)
    return qs


@org_api(["GET"])
def transactions(request):
    qs = _txn_qs(request)
    items, meta = page(qs, request, 10)
    months = Transaction.objects.filter(organizer=request.user.organizer).dates("created_at", "month", order="DESC")
    return Response({
        "results": [
            {"id": t.id, "date": t.created_at, "category": t.get_category_display(), "txn_id": t.txn_id, "status": t.status, "status_label": t.get_status_display(), "amount": t.amount, "note": t.note}
            for t in items
        ],
        "meta": meta,
        "months": [d.strftime("%Y-%m") for d in months],
        "updated_at": timezone.now(),
    })


@org_api(["GET"])
def statement(request):
    qs = _txn_qs(request)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date", "Category", "Transaction ID", "Status", "Amount (INR)", "Note"])
    for t in qs:
        w.writerow([timezone.localtime(t.created_at).strftime("%d %b %Y %H:%M"), t.get_category_display(), t.txn_id, t.get_status_display(), t.amount, t.note])
    resp = HttpResponse(buf.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="statement.csv"'
    return resp


@org_api(["POST"])
def request_payout(request):
    org = request.user.organizer
    if not org.kyc_active:
        return Response({"detail": "Payouts are available once your KYC is approved and active."}, status=400)
    available = wallet_numbers(org)["funds_available"]
    try:
        amount = money(request.data.get("amount") or available)
    except Exception:
        return Response({"detail": "Enter a valid amount."}, status=400)
    if amount <= 0 or amount > available:
        return Response({"detail": f"You can request up to ₹{available}."}, status=400)
    with transaction.atomic():
        t = Transaction.objects.create(organizer=org, category="send", amount=amount, status="progress", note="Payout to bank account")
        PayoutRequest.objects.create(organizer=org, amount=amount, transaction=t)
    return Response({"ok": True, "detail": f"Payout of ₹{amount} requested.", **wallet_numbers(org)})


# ---- report -------------------------------------------------------------------

def report_data(request):
    org = request.user.organizer
    orders = Order.objects.filter(event__organizer=org, status="paid")
    event_id = request.query_params.get("event")
    if event_id and event_id != "all":
        orders = orders.filter(event_id=event_id)
    rng = request.query_params.get("range", "all")
    if rng.isdigit():
        orders = orders.filter(paid_at__gte=timezone.now() - dt.timedelta(days=int(rng)))
    tickets = Ticket.objects.filter(order__in=orders)
    valid = tickets.exclude(status="cancelled")
    online = valid.filter(is_offline=False)
    offline = valid.filter(is_offline=True)
    online_amt = online.aggregate(s=Sum("price"))["s"] or Decimal(0)
    offline_amt = offline.aggregate(s=Sum("price"))["s"] or Decimal(0)
    disc_amt = orders.aggregate(s=Sum("discount_amount"))["s"] or Decimal(0)
    disc_qty = orders.filter(discount_amount__gt=0).count()
    refunds = Order.objects.filter(event__organizer=org, status="refunded")
    if event_id and event_id != "all":
        refunds = refunds.filter(event_id=event_id)
    refund_amt = refunds.aggregate(s=Sum("subtotal"))["s"] or Decimal(0)
    net_sales = online_amt + offline_amt - disc_amt
    by_type = list(valid.values("ticket_type__name").annotate(n=Count("id"), amt=Sum("price")).order_by("-n"))
    return {
        "cards": {"net_sales": money(net_sales), "net_earnings": money(net_sales - refund_amt), "refunds": money(refund_amt), "registrations": valid.count()},
        "summary": [
            {"item": "Online Tickets Sales", "qty": online.count(), "amount": money(online_amt)},
            {"item": "Offline Tickets Sales", "qty": offline.count(), "amount": money(offline_amt)},
            {"item": "Discounts", "qty": disc_qty, "amount": money(disc_amt)},
            {"item": "Net Sales", "qty": valid.count(), "amount": money(net_sales), "bold": True},
            {"item": "Refunds & Cancellations", "qty": refunds.count(), "amount": money(refund_amt)},
            {"item": "Platform Fee (paid by buyer)", "qty": None, "amount": money(0)},
            {"item": "Tax on Platform Fee", "qty": None, "amount": money(0)},
            {"item": "Net Earnings", "qty": None, "amount": money(net_sales - refund_amt), "bold": True},
        ],
        "by_mode": {"online": {"qty": online.count(), "amount": money(online_amt)}, "offline": {"qty": offline.count(), "amount": money(offline_amt)}},
        "by_type": [{"name": r["ticket_type__name"], "qty": r["n"], "amount": money(r["amt"] or 0)} for r in by_type],
        "events": [{"id": e.id, "title": e.title} for e in Event.objects.filter(organizer=org).exclude(status="draft")],
    }


@org_api(["GET"])
def report(request):
    return Response(report_data(request))


@org_api(["GET"])
def report_export(request):
    data = report_data(request)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Item", "Quantity", "Amount (INR)"])
    for r in data["summary"]:
        w.writerow([r["item"], "" if r["qty"] is None else r["qty"], r["amount"]])
    w.writerow([])
    w.writerow(["Ticket Category", "Quantity", "Amount (INR)"])
    for r in data["by_type"]:
        w.writerow([r["name"], r["qty"], r["amount"]])
    resp = HttpResponse(buf.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="sales-report.csv"'
    return resp
