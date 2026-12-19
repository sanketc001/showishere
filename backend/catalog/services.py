import datetime as dt
from decimal import Decimal

from django.conf import settings
from django.db.models import Count, Max, Min, Q
from django.utils import timezone

from config.utils import money

from .models import Discount, Event, TicketType

GOING_FAST_PER_DAY = 10
SALES_END_SOON_RATIO = 0.8
TRENDING_TOP_N = 3


def public_events():
    """Live, not paused, with at least one upcoming (or today) slot."""
    today = timezone.localdate()
    return (
        Event.objects.filter(status=Event.Status.LIVE, is_paused=False)
        .annotate(last_date=Max("slots__date"), first_date=Min("slots__date"))
        .filter(last_date__gte=today)
        .select_related("city", "category", "subcategory", "organizer")
    )


def trending_ids(city=None):
    qs = public_events().filter(views__gt=0)
    if city:
        qs = qs.filter(city=city)
    return set(qs.order_by("-views").values_list("id", flat=True)[:TRENDING_TOP_N])


def badges(event, trending=frozenset()):
    ribbon = None
    if event.is_promoted:
        ribbon = "promoted"
    elif event.id in trending:
        ribbon = "trending"
    status = None
    capacity = event.capacity()
    sold = event.sold_count()
    if capacity and sold / capacity >= SALES_END_SOON_RATIO:
        status = "sales_end_soon"
    elif event.sold_last_24h() >= GOING_FAST_PER_DAY:
        status = "going_fast"
    return {"ribbon": ribbon, "status": status, "sold": sold, "capacity": capacity}


def apply_date_filter(qs, key, start=None, end=None):
    today = timezone.localdate()
    if key == "today":
        rng = (today, today)
    elif key == "tomorrow":
        t = today + dt.timedelta(days=1)
        rng = (t, t)
    elif key in ("week", "this_week"):
        rng = (today, today + dt.timedelta(days=6 - today.weekday()))
    elif key in ("weekend", "this_weekend"):
        sat = today + dt.timedelta(days=(5 - today.weekday()) % 7)
        if today.weekday() == 6:
            sat = today
        rng = (sat, today + dt.timedelta(days=6 - today.weekday()))
    elif key in ("month", "this_month"):
        nxt = (today.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
        rng = (today, nxt - dt.timedelta(days=1))
    elif key == "range" and start:
        rng = (start, end or start)
    else:
        return qs
    return qs.filter(slots__date__gte=rng[0], slots__date__lte=rng[1]).distinct()


def apply_price_filter(qs, keys):
    if not keys:
        return qs
    cond = Q()
    for key in keys:
        if key == "free":
            cond |= Q(is_free=True)
        elif key == "paid":
            cond |= Q(is_free=False)
        elif key == "0-500":
            cond |= Q(min_p__lte=500)
        elif key == "500-1000":
            cond |= Q(min_p__gte=500, min_p__lte=1000)
        elif key == "1000-2000":
            cond |= Q(min_p__gte=1000, min_p__lte=2000)
        elif key == "2000+":
            cond |= Q(min_p__gte=2000)
    return qs.annotate(min_p=Min("ticket_types__price", filter=Q(ticket_types__is_paused=False))).filter(cond)


def apply_more_filter(qs, keys):
    for key in keys:
        if key == "outdoor":
            qs = qs.filter(setting=Event.Setting.OUTDOOR)
        elif key == "online":
            qs = qs.filter(setting=Event.Setting.ONLINE)
        elif key == "kids":
            qs = qs.filter(kids_allowed=True)
        elif key == "fast":
            since = timezone.now() - dt.timedelta(hours=24)
            qs = qs.annotate(
                recent=Count("orders__tickets", filter=Q(orders__status="paid", orders__paid_at__gte=since))
            ).filter(recent__gte=GOING_FAST_PER_DAY)
    return qs


# ---- pricing --------------------------------------------------------------

class QuoteError(Exception):
    pass


def find_discount(event, code, user=None, ticket_type_ids=None):
    if not code:
        return None
    d = Discount.objects.filter(event=event, code__iexact=code.strip(), is_active=True).first()
    if not d:
        raise QuoteError("Invalid coupon code.")
    now = timezone.now()
    if d.valid_from and now < d.valid_from:
        raise QuoteError("This coupon is not active yet.")
    if d.valid_till and now > d.valid_till:
        raise QuoteError("This coupon has expired.")
    if d.max_uses and d.uses() >= d.max_uses:
        raise QuoteError("This coupon has been fully redeemed.")
    if d.max_per_user and user is not None and user.is_authenticated:
        if d.orders.filter(user=user, status="paid").count() >= d.max_per_user:
            raise QuoteError(f"You have already used this coupon {d.max_per_user} time{'s' if d.max_per_user > 1 else ''}.")
    if d.loyalty_event_id:
        if not user or not user.is_authenticated or not user.orders.filter(event_id=d.loyalty_event_id, status="paid").exists():
            raise QuoteError("This coupon is only for attendees of a previous event.")
    allowed = set(d.ticket_types.values_list("id", flat=True))
    if allowed and ticket_type_ids and not (allowed & set(ticket_type_ids)):
        raise QuoteError("Coupon not valid for the selected tickets.")
    return d


def quote(event, items, coupon=None, user=None, offline=False, slot=None):
    """items: list of {ticket_type: id, qty: n}. With `slot`, ticket types sold for
    another date & time are rejected."""
    if not items:
        raise QuoteError("Select at least one ticket.")
    lines, subtotal, total_qty = [], Decimal("0"), 0
    types = {t.id: t for t in TicketType.objects.filter(event=event, id__in=[i.get("ticket_type") for i in items])}
    for item in items:
        tt = types.get(int(item.get("ticket_type") or 0))
        qty = int(item.get("qty") or 0)
        if not tt or qty <= 0:
            continue
        if tt.is_paused and not offline:
            raise QuoteError(f"{tt.name} is not available right now.")
        if slot is not None and tt.slot_id and tt.slot_id != slot.id:
            raise QuoteError(f"{tt.name} is not sold for the selected date & time.")
        if not offline and not tt.on_sale():
            raise QuoteError(f"{tt.name} is not on sale right now.")
        if qty > tt.available():
            raise QuoteError(f"Only {tt.available()} {tt.name} tickets left.")
        price, is_eb = tt.current_price()
        if offline:
            price = Decimal("0")
        line_total = price * qty
        subtotal += line_total
        total_qty += qty
        lines.append({"ticket_type": tt.id, "name": tt.name, "qty": qty, "price": money(price), "total": money(line_total), "early_bird": is_eb, "obj": tt})
    if not lines:
        raise QuoteError("Select at least one ticket.")
    if total_qty > 10 and not offline:
        raise QuoteError("You can add up to 10 tickets only.")

    discount_amount = Decimal("0")
    discount = None
    if coupon and subtotal > 0:
        discount = find_discount(event, coupon, user, [l["ticket_type"] for l in lines])
        allowed = set(discount.ticket_types.values_list("id", flat=True))
        eligible = [l for l in lines if not allowed or l["ticket_type"] in allowed]
        for l in eligible:
            if discount.percent:
                discount_amount += l["total"] * discount.percent / 100
            elif discount.amount:
                discount_amount += min(discount.amount, l["price"]) * l["qty"]
        discount_amount = min(discount_amount, subtotal)

    taxable = subtotal - discount_amount
    fee = money(taxable * Decimal(str(settings.CONVENIENCE_FEE_RATE))) if taxable > 0 else Decimal("0")
    gst = money(fee * Decimal(str(settings.GST_RATE)))
    total = money(taxable + fee + gst)
    return {
        "lines": lines,
        "quantity": total_qty,
        "subtotal": money(subtotal),
        "discount": money(discount_amount),
        "discount_obj": discount,
        "coupon": discount.code if discount else None,
        "convenience_fee": money(fee + gst),
        "fee_base": fee,
        "gst": gst,
        "total": total,
    }


def quote_public(q):
    return {
        "lines": [{k: v for k, v in l.items() if k != "obj"} for l in q["lines"]],
        "quantity": q["quantity"],
        "subtotal": q["subtotal"],
        "discount": q["discount"],
        "coupon": q["coupon"],
        "convenience_fee": q["convenience_fee"],
        "fee_base": q["fee_base"],
        "gst": q["gst"],
        "gst_rate": int(settings.GST_RATE * 100),
        "total": q["total"],
    }


# ---- seat maps -------------------------------------------------------------------

WHEELCHAIR = "Wheelchair"
RESERVED = "Reserved"


def is_seat_plan(layout):
    return isinstance(layout, dict) and isinstance(layout.get("zones"), list)


def slot_ticket_types(slot):
    """Ticket types sold for a date & time: its own plus those sold for every date."""
    return TicketType.objects.filter(event_id=slot.event_id).filter(Q(slot=slot) | Q(slot__isnull=True))


def seat_category_counts(layout):
    """{category: seats} with wheelchair seats also counted in the ticket category they belong to
    (the Wheelchair category's `counts_as`). Reserved seats aren't sold, so they don't count."""
    counts = {}
    if not is_seat_plan(layout):
        return counts
    wheel_as = next((c.get("counts_as") or "" for c in layout.get("categories") or []
                     if isinstance(c, dict) and c.get("name") == WHEELCHAIR), "")
    for z in layout["zones"]:
        for r in (z or {}).get("rows") or []:
            for s in (r or {}).get("seats") or []:
                cat = (s or {}).get("category") or ""
                if not cat or cat == RESERVED:
                    continue
                counts[cat] = counts.get(cat, 0) + 1
                if cat == WHEELCHAIR and wheel_as:
                    counts[wheel_as] = counts.get(wheel_as, 0) + 1
    return counts


def seat_map_problems(layout, ticket_types):
    """Seat categories marked beyond their ticket quantity: ["VIP: 32 seats for 30 tickets", ...]."""
    qty = {}
    for t in ticket_types:
        qty[t.name] = qty.get(t.name, 0) + t.quantity
    counts = seat_category_counts(layout)
    return [f"{name}: {counts[name]} seats for {q} tickets" for name, q in qty.items() if counts.get(name, 0) > q]
