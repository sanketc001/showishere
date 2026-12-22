import datetime as dt
import os
import random
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify

from accounts.models import User
from catalog.models import (
    Artist, Category, City, Discount, Event, EventSlot, EventType, FormQuestion, GuideOption, GuideQuestion, Interest,
    Organizer, SeatMapTemplate, SubCategory, TicketType,
)
from orders.models import CheckinStaff, Gate, Order, Ticket, Transaction

from . import seed_data as D

FIRST = ["Aarav", "Diya", "Rohit", "Sneha", "Arjun", "Ananya", "Kunal", "Priya", "Rahul", "Ishita", "Sourav", "Megha",
         "Abdul", "Ibrar", "Koel", "Torsha", "Suchismita", "Premananda", "Riya", "Vivek", "Nandini", "Amit", "Pooja", "Sayan"]
LAST = ["Sharma", "Das", "Ghosh", "Banerjee", "Rao", "Iyer", "Mannan", "Ahmad", "Dutta", "Biswas", "Mullick", "Sen",
        "Paul", "Roy", "Mukherjee", "Nair", "Gupta", "Bose"]


def seat_plan(name, venue, rows, per_row, size=20, gap=26, bands=None, wheelchair_as=""):
    """A plan in the seat map editor's format: a stage and `rows` straight rows split into categories.
    `bands`: [(category, colour, rows)] from the stage back; default VIP / Gold / Regular."""
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    cats = [("VIP", "#e03400"), ("Gold", "#1075da"), ("Regular", "#00819e")]
    if bands:
        cats = [(n, c) for n, c, _ in bands]
    width = (per_row - 1) * gap
    out_rows = []

    def band(r):
        if not bands:
            return cats[0][0] if r < 2 else cats[1][0] if r < rows // 2 + 1 else cats[2][0]
        upto = 0
        for n, _, k in bands:
            upto += k
            if r < upto:
                return n
        return bands[-1][0]

    for r in range(rows):
        cat = band(r)
        seats = [{
            "id": f"s-{r}-{n}", "seat_guid": f"g-{r}-{n}", "seat_number": str(n + 1), "position": {"x": n * gap, "y": 0},
            "size": size, "border_radius": 5, "category": "Wheelchair" if (r == rows - 1 and n in (0, per_row - 1)) else cat,
        } for n in range(per_row)]
        out_rows.append({
            "id": f"r-{r}", "position": {"x": 0, "y": 90 + r * gap}, "row_number": letters[r], "row_label": "",
            "row_number_position": "both", "seat_numbering": "numeric", "seat_start_at": 1, "seat_reversed": False,
            "seat_label": "", "seats": seats,
        })
    stage = {"id": "stage", "shape": "stage", "position": {"x": width / 2 - 120, "y": 0}, "rotation": 0,
             "stage": {"width": 240, "height": 50}, "color": "#e5e7eb", "border_color": "#6b7280", "text": "STAGE",
             "text_size": 16, "text_color": "#374151", "text_position": {"x": 0, "y": -6}}
    return {
        "name": name, "venue_name": venue, "defaultSeatSize": size, "defaultBorderRadius": 5,
        "categories": [{"name": n, "color": c, "price": "", "note": "", "fixed": False} for n, c in cats] + [
            {"name": "Wheelchair", "color": "#003F87", "price": "", "note": "", "fixed": True, "icon": "wheelchair",
             **({"counts_as": wheelchair_as} if wheelchair_as else {})},
            {"name": "Reserved", "color": "#E9E9E9", "fixed": True, "frozen": True},
        ],
        "zones": [{"id": "zone-1", "name": "Ground floor", "locked": False, "position": {"x": 0, "y": 0}, "rows": out_rows, "areas": [stage]}],
    }


class Command(BaseCommand):
    help = "Load demo data (cities, categories, organizers, artists, events, bookings). Safe to re-run."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete events/orders and reseed")

    @transaction.atomic
    def handle(self, *args, **opts):
        rnd = random.Random(42)
        if opts["reset"]:
            Ticket.objects.all().delete()
            Order.objects.all().delete()
            Transaction.objects.all().delete()
            Event.objects.all().delete()
        self._admin()
        cities = self._cities()
        subs = self._categories()
        orgs = self._organizers()
        artists = self._artists()
        if Event.objects.exists():
            self.stdout.write("Events already present – skipping event seed (use --reset to reseed).")
            return
        guest = self._guest()
        today = timezone.localdate()
        for spec in D.EVENTS:
            self._event(spec, cities, subs, orgs, artists, today, rnd, guest)
        for spec in D.EXTRA_EVENTS:
            self._event(spec, cities, subs, orgs, artists, today, rnd, guest)
        # Events at a venue with a saved layout get that seat map (shown by "View Seat Map").
        for t in SeatMapTemplate.objects.all():
            Event.objects.filter(venue_name=t.venue_name, status=Event.Status.LIVE).update(seat_map_layout=t.layout)
        self._select_seat_event()
        self.stdout.write(self.style.SUCCESS(f"Seeded {Event.objects.count()} events, {Order.objects.count()} orders."))

    def _select_seat_event(self):
        """Raktakarabi sells "Select your seat": a seat map per date whose categories are its tickets
        (Balcony rows A–C, Stalls D–J), and the seeded bookings sit in seats."""
        from catalog.services import plan_seats

        ev = Event.objects.filter(title__startswith="Raktakarabi").first()
        if not ev:
            return
        bands = [("Balcony", "#e03400", 3), ("Stalls", "#1075da", 7)]
        first = None
        for slot in ev.slots.order_by("date", "start_time"):
            plan = seat_plan("Rabindra Sadan – Auditorium", ev.venue_name, 10, 16, bands=bands, wheelchair_as="Stalls")
            plan["categories"][0]["price"] = "400"
            plan["categories"][1]["price"] = "700"
            slot.seat_map_layout = plan
            slot.save(update_fields=["seat_map_layout"])
            first = first or plan
            free = {}
            for label, cat in plan_seats(plan).items():
                free.setdefault(cat, []).append(label)
            for t in Ticket.objects.filter(order__event=ev, order__slot=slot, is_offline=False).select_related("ticket_type"):
                pool = free.get(t.ticket_type.name) or []
                if pool:
                    t.seat = pool.pop(len(pool) - 1)  # from the back rows, so the front stays free
                    t.save(update_fields=["seat"])
        ev.seat_mode = Event.SeatMode.SELECT
        ev.seat_map_layout = first or {}
        ev.save(update_fields=["seat_mode", "seat_map_layout"])

    # ---------------------------------------------------------------
    def _admin(self):
        username = os.environ.get("ADMIN_USERNAME", "admin")
        if not User.objects.filter(username=username).exists():
            u = User.objects.create_superuser(
                username=username, email=os.environ.get("ADMIN_EMAIL", "admin@showishere.com"),
                password=os.environ.get("ADMIN_PASSWORD", "ShowIsHere@2026"),
            )
            u.full_name = "Site Admin"
            u.save()
            self.stdout.write(f"Created superuser '{username}'.")

    def _cities(self):
        out = {}
        for i, (name, state, popular) in enumerate(D.CITIES):
            c, _ = City.objects.get_or_create(name=name, defaults={"state": state, "is_popular": popular, "sort_order": i})
            out[name] = c
        known = set(City.objects.values_list("name", flat=True))
        for name in D.ALL_CITIES:
            if name not in known:
                City.objects.create(name=name, sort_order=1000)
        return out

    def _categories(self):
        out = {}
        for i, (name, icon, subs) in enumerate(D.CATEGORIES):
            cat, _ = Category.objects.get_or_create(name=name, defaults={"icon": icon, "sort_order": i})
            for j, (section, sub) in enumerate(subs):
                sc, _ = SubCategory.objects.get_or_create(category=cat, section=section, name=sub, defaults={"sort_order": j})
                out[(section, sub)] = sc
                for k, t in enumerate(D.EVENT_TYPES.get(sub, [])):
                    EventType.objects.get_or_create(subcategory=sc, name=t, defaults={"sort_order": k})
        if not GuideQuestion.objects.exists():
            for i, (text, options) in enumerate(D.GUIDE_QUESTIONS):
                q = GuideQuestion.objects.create(text=text, sort_order=i)
                for j, (label, desc) in enumerate(options):
                    GuideOption.objects.create(question=q, label=label, description=desc, sort_order=j)
        if not FormQuestion.objects.exists():
            for i, (label, kind, options) in enumerate(D.FORM_QUESTIONS):
                FormQuestion.objects.create(label=label, field_type=kind, options=options, sort_order=i)
        self._scoped_questions(out)
        self._seatmap_templates()
        return out

    def _scope(self, subs, cat_name, sub_name, type_name):
        cat = Category.objects.filter(name=cat_name).first()
        sub = next((sc for (_, n), sc in subs.items() if n == sub_name and sc.category_id == cat.id), None) if sub_name else None
        et = EventType.objects.filter(subcategory=sub, name=type_name).first() if sub and type_name else None
        return {"category": cat, "subcategory": sub, "event_type": et}

    def _scoped_questions(self, subs):
        for i, (cat, sub, et, text, options) in enumerate(D.SCOPED_GUIDE_QUESTIONS):
            if GuideQuestion.objects.filter(text=text).exists():
                continue
            q = GuideQuestion.objects.create(text=text, sort_order=50 + i, **self._scope(subs, cat, sub, et))
            for j, (label, desc) in enumerate(options):
                GuideOption.objects.create(question=q, label=label, description=desc, sort_order=j)
        for i, (cat, sub, et, label, kind, options) in enumerate(D.SCOPED_FORM_QUESTIONS):
            if not FormQuestion.objects.filter(label=label).exists():
                FormQuestion.objects.create(label=label, field_type=kind, options=options, sort_order=50 + i, **self._scope(subs, cat, sub, et))

    def _seatmap_templates(self):
        if SeatMapTemplate.objects.exists():
            return
        for i, (name, venue, city, rows, per_row) in enumerate(D.SEATMAP_TEMPLATES):
            SeatMapTemplate.objects.create(
                name=name, venue_name=venue, city=City.objects.filter(name=city).first(), sort_order=i,
                layout=seat_plan(name, venue, rows, per_row),
            )

    def _organizers(self):
        out = {}
        for o in D.ORGANIZERS:
            user = User.objects.filter(phone=o["phone"]).first()
            if not user:
                user = User.objects.create_user(username=f"org_{o['key']}", phone=o["phone"], email=o["email"], password="demo1234")
                user.full_name = o["name"]
                user.phone_verified = user.email_verified = True
                user.save()
            org, created = Organizer.objects.get_or_create(user=user, defaults={"name": o["name"]})
            if created:
                org.about = o["about"]
                org.logo_url = o["logo"]
                org.is_featured = o["featured"]
                org.approve_kyc(timezone.now() - dt.timedelta(days=30))
                org.kyc_step = 3
                org.address = "16 Feet Road, Boardghar, North 24 Parganas, West Bengal 700110"
                org.bank_name = "HDFC Bank"
                org.bank_account_type = Organizer.AccountType.CURRENT
                org.pan_number = "BXXXP2455A"
                org.gst_number = "19SADAS551SDA"
                org.state = "West Bengal"
                org.city = "Kolkata"
                org.contact_name = o["name"]
                org.contact_email = o["email"]
                org.contact_email_verified = True
                org.contact_phone = o["phone"]
                org.bank_account_name = o["name"]
                org.bank_account_number = "50100234567890"
                org.bank_ifsc = "HDFC0001234"
                org.website = "https://showishere.com"
                org.facebook = "https://facebook.com/"
                org.twitter = "https://x.com/"
                org.linkedin = "https://linkedin.com/"
                org.instagram = "https://instagram.com/"
                org.save()
            out[o["key"]] = org
        return out

    def _artists(self):
        out = {}
        for name, role in D.ARTISTS:
            a, _ = Artist.objects.get_or_create(
                name=name, defaults={"role": role, "photo_url": f"seed/artist-{slugify(name)}.jpg",
                                     "bio": f"{name} is a celebrated {role.lower()} known for captivating live performances across India."},
            )
            out[name] = a
        return out

    def _guest(self):
        user = User.objects.filter(email="guest@showishere.com").first()
        if not user:
            user = User.objects.create_user(username="guest_demo", email="guest@showishere.com", phone="9000000001", password="demo1234")
            user.full_name = "Demo Guest"
            user.email_verified = True
            user.signup_channel = "email"
            user.address = "Salt Lake"
            user.city = "Kolkata"
            user.state = "West Bengal"
            user.save()
        return user

    def _event(self, s, cities, subs, orgs, artists, today, rnd, guest):
        org = orgs[s["org"]]
        cat = Category.objects.get(name=s["category"])
        slug = slugify(s["title"])[:60]
        ev = Event.objects.create(
            organizer=org, title=s["title"], description=s.get("about", ""), terms=D.TERMS if s.get("about") else "",
            category=cat, subcategory=subs[s["sub"]], event_type=s.get("type", ""), hashtags=s.get("tags", []),
            languages=s.get("langs", ""), banner_url=f"seed/{slug}-banner.jpg", thumbnail_url=f"seed/{slug}-thumb.jpg",
            venue_name=s["venue"], address=s.get("address", ""), city=cities.get(s["city"]), pincode=s.get("pin", ""),
            latitude=s.get("lat"), longitude=s.get("lng"), min_age=s.get("age", 0), setting=s.get("setting", "indoor"),
            is_free=s.get("free", False), package=s.get("package", "premium" if s.get("free") else ""),
            package_payment={"paid_at": "seed", "total": "590.00"} if s.get("free") and s.get("package") != "free" else {},
            is_promoted=s.get("promoted", False), is_featured=s.get("featured", False),
            views=s.get("views", 0), goal_seats=s.get("goal", 0),
            contact_name=org.contact_name, contact_email=org.contact_email, contact_phone=org.contact_phone,
            status=s.get("status", "live"), wizard_step=6 if s.get("status") != "draft" else 2,
            schedule_type="recurring" if len(s["days"]) > 1 else "single", dress_code="Smart casuals",
            id_required=s.get("age", 0) >= 18, kids_allowed=s.get("age", 0) < 16,
        )
        start = dt.time.fromisoformat(s["time"])
        end = dt.time.fromisoformat(s["end"])
        mins = (dt.datetime.combine(today, end) - dt.datetime.combine(today, start)).seconds // 60
        ev.duration_minutes = mins
        ev.save()
        if len(s["days"]) > 1:
            ev.repeat_mode = Event.Repeat.DAILY
            ev.save(update_fields=["repeat_mode"])
        guide = {}
        for q in GuideQuestion.objects.prefetch_related("options"):
            opts = list(q.options.all())
            pick = opts[0]
            if "ID" in q.text:
                pick = opts[0] if s.get("age", 0) >= 18 else opts[1]
            elif "kids" in q.text:
                pick = opts[0] if s.get("age", 0) < 16 else opts[1]
            elif "indoor" in q.text:
                pick = opts[1] if s.get("setting") == "outdoor" else opts[0]
            elif "pet" in q.text:
                pick = opts[1]
            elif "parking" in q.text:
                pick = opts[2]
            guide[str(q.id)] = pick.id
        ev.guide_answers = guide
        ev.save(update_fields=["guide_answers"])
        for off in s["days"]:
            EventSlot.objects.create(event=ev, date=today + dt.timedelta(days=off), start_time=start, end_time=end)
        if s.get("extra_slot"):
            off, a, b = s["extra_slot"]
            EventSlot.objects.create(event=ev, date=today + dt.timedelta(days=off), start_time=dt.time.fromisoformat(a), end_time=dt.time.fromisoformat(b))
        ev.artists.set([artists[n] for n in s.get("artists", [])])
        types = []
        for i, (name, seats, price, qty) in enumerate(s["tickets"]):
            tt = TicketType.objects.create(event=ev, name=name, seats_label=seats, price=Decimal(price), quantity=qty, sort_order=i)
            if s.get("eb") and price:
                tt.eb_price = Decimal(price) * Decimal("0.9")
                tt.eb_quantity = 30
                tt.eb_start = timezone.now() - dt.timedelta(days=10)
                tt.eb_end = timezone.now() + dt.timedelta(days=3)
                tt.save()
            types.append(tt)
        if types and not ev.is_free and ev.status in ("live", "completed"):
            Discount.objects.create(event=ev, name="Early Bird 10% Off", code="EARLY10", percent=Decimal("10"))
        if ev.status in ("live", "completed") and types:
            self._orders(ev, types, s.get("sold", 0), today, rnd, guest)
        if s.get("checkin"):
            self._checkin(ev, types, rnd)
        if ev.status == "live" and rnd.random() < 0.5:
            Interest.objects.get_or_create(user=guest, event=ev)

    def _orders(self, ev, types, target, today, rnd, guest):
        sold = 0
        first_slot = ev.slots.first()
        past = ev.status == "completed"
        guest_order_done = False
        while sold < target:
            tt = rnd.choices(types, weights=[max(1, t.quantity) for t in types])[0]
            if tt.tickets.count() >= tt.quantity:
                if all(t.tickets.count() >= t.quantity for t in types):
                    break
                continue
            qty = min(rnd.choice([1, 1, 2, 2, 3, 4]), tt.quantity - tt.tickets.count(), target - sold)
            fn, ln = rnd.choice(FIRST), rnd.choice(LAST)
            name = f"{fn} {ln}"
            email = f"{fn.lower()}.{ln.lower()}{rnd.randint(1, 99)}@example.com"
            phone = f"9{rnd.randint(100000000, 999999999)}"
            days_ago = rnd.randint(41, 60) if past else rnd.randint(0, 20)
            paid_at = timezone.now() - dt.timedelta(days=days_ago, hours=rnd.randint(0, 10), minutes=rnd.randint(0, 59))
            user = None
            if not guest_order_done and not past and ev.city and ev.city.name == "Kolkata":
                user, name, email, phone = guest, guest.full_name, guest.email, guest.phone
                guest_order_done = True
            subtotal = tt.price * qty
            fee = (subtotal * Decimal("0.07")).quantize(Decimal("0.01"))
            gst = (fee * Decimal("0.18")).quantize(Decimal("0.01"))
            order = Order.objects.create(
                user=user, event=ev, slot=first_slot, buyer_name=name, buyer_email=email, buyer_phone=phone,
                subtotal=subtotal, convenience_fee=fee, gst=gst, total=subtotal + fee + gst, status="paid",
                payment_method=rnd.choice(["UPI", "UPI", "CARD", "NETBANKING"]) if subtotal else "FREE", paid_at=paid_at,
            )
            Order.objects.filter(pk=order.pk).update(created_at=paid_at)
            for i in range(qty):
                Ticket.objects.create(
                    order=order, ticket_type=tt, price=tt.price,
                    attendee_name=name if i == 0 else f"{rnd.choice(FIRST)} {ln}", attendee_email=email, attendee_phone=phone,
                    status="used" if past else "valid",
                )
            if subtotal:
                Transaction.objects.create(organizer=ev.organizer, category="receive", amount=subtotal, order=order, note=f"Booking #{order.booking_id}", created_at=paid_at)
            sold += qty
        if ev.organizer.user.phone == "9999900001" and past:
            Transaction.objects.create(organizer=ev.organizer, category="send", amount=Decimal("3500"), note="Payout to bank account", created_at=timezone.now() - dt.timedelta(days=20))
            Transaction.objects.create(organizer=ev.organizer, category="send", amount=Decimal("3500"), note="Payout to bank account", created_at=timezone.now() - dt.timedelta(days=5))

    def _checkin(self, ev, types, rnd):
        by_name = {t.name: t for t in types}
        g1 = Gate.objects.create(event=ev, name="Gate 1")
        g1.ticket_types.set([by_name["VIP"], by_name["Diamond"], by_name["Regular"]])
        g2 = Gate.objects.create(event=ev, name="Gate 2")
        g2.ticket_types.set([by_name["Premium"]])
        today = timezone.localdate()
        s1 = CheckinStaff.objects.create(event=ev, name="Asim", phone="9876543210", gate=g1, login_code="1265485AS", valid_date=None)
        s1.ticket_types.set([by_name["VIP"], by_name["Diamond"], by_name["Regular"]])
        s2 = CheckinStaff.objects.create(event=ev, name="Bishu", phone="9432112345", gate=g2, login_code="1265485BI", valid_date=None)
        s2.ticket_types.set([by_name["Premium"]])
        tickets = list(Ticket.objects.filter(order__event=ev).select_related("ticket_type"))
        rnd.shuffle(tickets)
        from orders.models import CheckinLog

        now = timezone.now()
        for i, t in enumerate(tickets[: int(len(tickets) * 0.35)]):
            gate, staff = (g2, s2) if t.ticket_type.name == "Premium" else (g1, s1)
            t.status = "used"
            t.checked_in_at = now - dt.timedelta(minutes=rnd.randint(1, 180))
            t.checked_in_gate, t.checked_in_by = gate, staff
            t.save()
            log = CheckinLog.objects.create(event=ev, ticket=t, staff=staff, gate=gate, code=t.code, result="success")
            CheckinLog.objects.filter(pk=log.pk).update(created_at=t.checked_in_at)
