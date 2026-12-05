"""Staff check-in app API (access-code login, QR verification, live counts)."""
import datetime as dt

from django.core import signing
from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from config.utils import file_url
from orders.models import CheckinLog, CheckinStaff, Order, Ticket

SALT = "checkin-staff"


def _staff(request):
    token = request.headers.get("X-Staff-Token", "")
    try:
        data = signing.loads(token, salt=SALT, max_age=60 * 60 * 24)
    except signing.BadSignature:
        return None
    staff = CheckinStaff.objects.select_related("event", "gate").filter(pk=data.get("staff")).first()
    if staff:
        CheckinStaff.objects.filter(pk=staff.pk).update(last_seen=timezone.now())
    return staff


def staff_required(fn):
    def wrapper(request, *args, **kwargs):
        staff = _staff(request)
        if not staff:
            return Response({"detail": "Session expired. Enter your access code again."}, status=401)
        return fn(request, staff, *args, **kwargs)

    wrapper.__name__ = fn.__name__
    return wrapper


def allowed_types(staff):
    ids = set(staff.ticket_types.values_list("id", flat=True))
    if not ids and staff.gate:
        ids = set(staff.gate.ticket_types.values_list("id", flat=True))
    return ids


def event_tickets(staff):
    qs = Ticket.objects.filter(order__event=staff.event, order__status=Order.Status.PAID).exclude(status=Ticket.Status.CANCELLED)
    ids = allowed_types(staff)
    if ids:
        qs = qs.filter(ticket_type_id__in=ids)
    return qs.select_related("ticket_type", "order", "checked_in_gate")


def ticket_payload(t):
    slot = t.order.slot or t.order.event.first_slot
    return {
        "code": t.code,
        "name": t.attendee_name or "Guest",
        "ticket_type": t.ticket_type.name,
        "mode": "Offline Ticket" if t.is_offline else "Online Ticket",
        "event": t.order.event.title,
        "date": slot.date if slot else None,
        "time": slot.start_time if slot else None,
        "count": 1,
        "status": t.status,
        "checked_in_at": t.checked_in_at,
        "gate": t.checked_in_gate.name if t.checked_in_gate else None,
    }


def staff_payload(request, staff):
    ev = staff.event
    slot = ev.first_slot
    names = list(staff.ticket_types.values_list("name", flat=True)) or (
        list(staff.gate.ticket_types.values_list("name", flat=True)) if staff.gate else []
    ) or list(ev.ticket_types.values_list("name", flat=True))
    return {
        "staff": {"id": staff.id, "name": staff.name, "gate": staff.gate.name if staff.gate else "All gates"},
        "event": {
            "title": ev.title,
            "thumbnail": file_url(request, ev.thumbnail, ev.thumbnail_url) or file_url(request, ev.banner, ev.banner_url),
            "date": slot.date if slot else None,
            "time": slot.start_time if slot else None,
            "venue": ", ".join(filter(None, [ev.venue_name, ev.city.name if ev.city else ""])),
        },
        "access": names,
        "synced": event_tickets(staff).count(),
        "synced_at": timezone.now(),
    }


@api_view(["POST"])
def login(request):
    code = (request.data.get("code") or "").strip().upper()
    staff = CheckinStaff.objects.select_related("event", "gate").filter(login_code=code).first()
    if not staff:
        return Response({"detail": "Invalid access code."}, status=400)
    if not staff.code_is_active():
        return Response({"detail": "This access code is not active right now."}, status=400)
    staff.last_seen = timezone.now()
    staff.save(update_fields=["last_seen"])
    token = signing.dumps({"staff": staff.id}, salt=SALT)
    return Response({"token": token, **staff_payload(request, staff)})


@api_view(["GET"])
@staff_required
def me(request, staff):
    return Response(staff_payload(request, staff))


def _lookup(staff, code):
    code = (code or "").strip().upper()
    t = Ticket.objects.select_related("ticket_type", "order", "order__event", "checked_in_gate").filter(code=code).first()
    if not t or t.order.event_id != staff.event_id or t.order.status != Order.Status.PAID or t.status == Ticket.Status.CANCELLED:
        return code, None, "invalid"
    ids = allowed_types(staff)
    if ids and t.ticket_type_id not in ids:
        return code, t, "wrong_gate"
    if t.status == Ticket.Status.USED:
        return code, t, "already"
    return code, t, "valid"


@api_view(["POST"])
@staff_required
def verify(request, staff):
    code, t, result = _lookup(staff, request.data.get("code"))
    if result != "valid":
        CheckinLog.objects.create(event=staff.event, ticket=t, staff=staff, gate=staff.gate, code=code, result=result if result != "already" else "already")
    return Response({"result": result, "ticket": ticket_payload(t) if t else None})


@api_view(["POST"])
@staff_required
def admit(request, staff):
    code, t, result = _lookup(staff, request.data.get("code"))
    if result != "valid":
        return Response({"result": result, "ticket": ticket_payload(t) if t else None})
    t.status = Ticket.Status.USED
    t.checked_in_at = timezone.now()
    t.checked_in_gate = staff.gate
    t.checked_in_by = staff
    t.save()
    CheckinLog.objects.create(event=staff.event, ticket=t, staff=staff, gate=staff.gate, code=code, result="success")
    return Response({"result": "success", "ticket": ticket_payload(t)})


@api_view(["POST"])
@staff_required
def flag(request, staff):
    code, t, _ = _lookup(staff, request.data.get("code"))
    CheckinLog.objects.create(event=staff.event, ticket=t, staff=staff, gate=staff.gate, code=code, result="flagged")
    return Response({"ok": True, "detail": "Ticket flagged for the organizer."})


@api_view(["GET"])
@staff_required
def stats(request, staff):
    qs = event_tickets(staff)
    total = qs.count()
    checked = qs.filter(status=Ticket.Status.USED).count()
    by_type = []
    for tt in staff.event.ticket_types.all():
        n = qs.filter(ticket_type=tt).count()
        if not n:
            continue
        c = qs.filter(ticket_type=tt, status=Ticket.Status.USED).count()
        by_type.append({"name": tt.name, "total": n, "checked_in": c, "percent": round(c * 100 / n)})
    recent = qs.filter(status=Ticket.Status.USED).order_by("-checked_in_at")[:6]
    ten_min = timezone.now() - dt.timedelta(minutes=10)
    return Response({
        "total": total,
        "checked_in": checked,
        "remaining": total - checked,
        "percent": round(checked * 100 / total, 1) if total else 0,
        "by_type": by_type,
        "recent": [ticket_payload(t) for t in recent],
        "last_10_min": qs.filter(checked_in_at__gte=ten_min).count(),
        "gate_count": qs.filter(checked_in_gate=staff.gate).count() if staff.gate else checked,
    })


@api_view(["GET"])
@staff_required
def activity(request, staff):
    qs = event_tickets(staff)
    counts = {"all": qs.count(), "checked": qs.filter(status=Ticket.Status.USED).count()}
    counts["pending"] = counts["all"] - counts["checked"]
    f = request.query_params.get("filter")
    if f == "checked":
        qs = qs.filter(status=Ticket.Status.USED)
    elif f == "pending":
        qs = qs.filter(status=Ticket.Status.VALID)
    q = request.query_params.get("q", "").strip()
    if q:
        qs = qs.filter(Q(attendee_name__icontains=q) | Q(code__icontains=q))
    qs = qs.order_by("-checked_in_at", "attendee_name")[:100]
    ten_min = timezone.now() - dt.timedelta(minutes=10)
    return Response({
        "counts": counts,
        "results": [ticket_payload(t) for t in qs],
        "last_10_min": event_tickets(staff).filter(checked_in_at__gte=ten_min).count(),
        "gate": staff.gate.name if staff.gate else "All gates",
        "gate_count": event_tickets(staff).filter(checked_in_gate=staff.gate).count() if staff.gate else counts["checked"],
    })
