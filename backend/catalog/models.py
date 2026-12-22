import datetime as dt

from django.conf import settings
from django.db import models
from django.db.models import Min, Sum
from django.utils import timezone
from django.utils.text import slugify


def add_months(value, months):
    """Same day-of-month `months` later, clamped to the month's last day."""
    import calendar

    m = value.month - 1 + months
    year, month = value.year + m // 12, m % 12 + 1
    day = min(value.day, calendar.monthrange(year, month)[1])
    return value.replace(year=year, month=month, day=day)


def unique_slug(instance, value, field="slug"):
    base = slugify(value)[:60] or "item"
    slug, n = base, 2
    model = type(instance)
    while model.objects.filter(**{field: slug}).exclude(pk=instance.pk).exists():
        slug = f"{base}-{n}"
        n += 1
    return slug


class City(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(unique=True)
    state = models.CharField(max_length=80, blank=True)
    is_popular = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=100)

    class Meta:
        ordering = ["sort_order", "name"]
        verbose_name_plural = "cities"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Section(models.TextChoices):
    EVENTS = "events", "Events"
    DRAMAS = "dramas", "Dramas"
    SPORTS = "sports", "Sports"
    ACTIVITIES = "activities", "Activities"


class Category(models.Model):
    """Top level category shown as an icon tile in the create-event wizard."""

    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(unique=True)
    icon = models.CharField(max_length=60, blank=True, help_text="Icon file name in /categories")
    sort_order = models.PositiveIntegerField(default=100)

    class Meta:
        ordering = ["sort_order", "name"]
        verbose_name_plural = "categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class SubCategory(models.Model):
    """Filterable genre (Workshop, Comedy Shows, Theater, Cycling...)."""

    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name="subcategories")
    section = models.CharField(max_length=12, choices=Section.choices, default=Section.EVENTS)
    name = models.CharField(max_length=60)
    slug = models.SlugField(unique=True)
    sort_order = models.PositiveIntegerField(default=100)

    class Meta:
        ordering = ["section", "sort_order", "name"]
        verbose_name_plural = "sub categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, f"{self.section}-{self.name}")
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.get_section_display()})"


class EventType(models.Model):
    """Third level: Category -> Sub-category -> Type (assigned by admin)."""

    subcategory = models.ForeignKey(SubCategory, on_delete=models.CASCADE, related_name="types")
    name = models.CharField(max_length=60)
    sort_order = models.PositiveIntegerField(default=100)

    class Meta:
        ordering = ["sort_order", "name"]
        unique_together = [("subcategory", "name")]

    def __str__(self):
        return f"{self.name} ({self.subcategory.name})"


class GuideQuestion(models.Model):
    """Event-guide question created by admin; organizers pick an answer, buyers see
    the chosen option's description in the Terms & Conditions popup.
    Leave category / sub-category / type empty to ask it for every event."""

    category = models.ForeignKey(Category, on_delete=models.CASCADE, null=True, blank=True, related_name="guide_questions")
    subcategory = models.ForeignKey(SubCategory, on_delete=models.CASCADE, null=True, blank=True, related_name="guide_questions")
    event_type = models.ForeignKey(EventType, on_delete=models.CASCADE, null=True, blank=True, related_name="guide_questions")
    text = models.CharField(max_length=200)
    sort_order = models.PositiveIntegerField(default=100)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.text


class GuideOption(models.Model):
    question = models.ForeignKey(GuideQuestion, on_delete=models.CASCADE, related_name="options")
    label = models.CharField(max_length=60)
    description = models.CharField(max_length=300, help_text="Shown to buyers in Terms & Conditions")
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.label


class FormQuestion(models.Model):
    """Attendee-form question template (admin); organizers pick and adapt them."""

    class FieldType(models.TextChoices):
        TEXT = "text", "Text box"
        CHECKBOX = "checkbox", "Check box (2 options)"
        DROPDOWN = "dropdown", "Drop down"
        CALENDAR = "calendar", "Calendar"

    category = models.ForeignKey(Category, on_delete=models.CASCADE, null=True, blank=True, related_name="form_questions")
    subcategory = models.ForeignKey(SubCategory, on_delete=models.CASCADE, null=True, blank=True, related_name="form_questions")
    event_type = models.ForeignKey(EventType, on_delete=models.CASCADE, null=True, blank=True, related_name="form_questions")
    label = models.CharField(max_length=150)
    field_type = models.CharField(max_length=10, choices=FieldType.choices, default=FieldType.TEXT)
    options = models.JSONField(default=list, blank=True, help_text='e.g. ["Option 1", "Option 2"]')
    sort_order = models.PositiveIntegerField(default=100)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.label


class Organizer(models.Model):
    class KYC(models.TextChoices):
        NOT_SUBMITTED = "not_submitted", "Not submitted"
        PENDING = "pending", "In progress"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        RESUBMIT = "resubmit", "Resubmission requested"

    class AccountType(models.TextChoices):
        SAVINGS = "savings", "Savings"
        CURRENT = "current", "Current"

    VALIDITY_MONTHS = 11

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="organizer")
    name = models.CharField(max_length=120, blank=True)
    slug = models.SlugField(unique=True, blank=True)
    logo = models.ImageField(upload_to="organizers/", blank=True, null=True)
    logo_url = models.CharField(max_length=300, blank=True)
    about = models.TextField(blank=True)
    website = models.URLField(blank=True)
    country = models.CharField(max_length=60, blank=True, default="India")
    address = models.CharField(max_length=255, blank=True, help_text="Registered office address")
    state = models.CharField(max_length=60, blank=True)
    city = models.CharField(max_length=60, blank=True)
    facebook = models.URLField(blank=True)
    twitter = models.URLField(blank=True)
    linkedin = models.URLField(blank=True)
    instagram = models.URLField(blank=True)
    is_featured = models.BooleanField(default=False, help_text="Show in 'The Showmakers'")

    # KYC
    is_individual = models.BooleanField(default=False)
    pan_number = models.CharField(max_length=20, blank=True)
    gst_number = models.CharField(max_length=20, blank=True)
    gst_declaration = models.BooleanField(default=False)
    contact_name = models.CharField(max_length=120, blank=True)
    contact_email = models.EmailField(blank=True)
    contact_email_verified = models.BooleanField(default=False)
    contact_phone = models.CharField(max_length=20, blank=True)
    bank_account_name = models.CharField(max_length=120, blank=True)
    bank_account_number = models.CharField(max_length=30, blank=True)
    bank_account_type = models.CharField(max_length=10, choices=AccountType.choices, blank=True)
    bank_name = models.CharField(max_length=120, blank=True)
    bank_ifsc = models.CharField(max_length=15, blank=True)
    pan_document = models.FileField(upload_to="kyc/pan/", blank=True, null=True)
    cheque_document = models.FileField(upload_to="kyc/cheque/", blank=True, null=True)
    kyc_step = models.PositiveSmallIntegerField(default=1, help_text="Furthest KYC step reached (1-3)")
    signature = models.TextField(blank=True, help_text="Signature image as a data URL")
    agreement_signed_at = models.DateTimeField(null=True, blank=True)
    agreement_ip = models.CharField(max_length=64, blank=True)
    agreement_pdf = models.FileField(upload_to="kyc/agreements/", blank=True, null=True)
    kyc_status = models.CharField(max_length=15, choices=KYC.choices, default=KYC.NOT_SUBMITTED)
    kyc_note = models.CharField(max_length=255, blank=True)
    kyc_submitted_at = models.DateTimeField(null=True, blank=True)
    kyc_approved_at = models.DateTimeField(null=True, blank=True)
    kyc_valid_until = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.name or f"organizer-{self.user_id}")
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name or f"Organizer #{self.pk}"

    @property
    def kyc_expired(self):
        return bool(self.kyc_valid_until and self.kyc_valid_until < timezone.now())

    @property
    def kyc_active(self):
        """Approved and still inside the 11-month validity window."""
        return self.kyc_status == self.KYC.APPROVED and not self.kyc_expired

    def approve_kyc(self, when=None):
        when = when or timezone.now()
        self.kyc_status = self.KYC.APPROVED
        self.kyc_approved_at = when
        self.kyc_valid_until = add_months(when, self.VALIDITY_MONTHS)
        self.kyc_note = ""


class Artist(models.Model):
    name = models.CharField(max_length=120)
    role = models.CharField(max_length=60, default="Artist")
    photo = models.ImageField(upload_to="artists/", blank=True, null=True)
    photo_url = models.CharField(max_length=300, blank=True)
    bio = models.TextField(blank=True)
    instagram = models.URLField(blank=True)
    created_by = models.ForeignKey(Organizer, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Event(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PENDING = "pending", "Pending approval"
        LIVE = "live", "Live"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        REJECTED = "rejected", "Rejected"

    class Schedule(models.TextChoices):
        SINGLE = "single", "Single event"
        RECURRING = "recurring", "Recurring event"

    class Setting(models.TextChoices):
        INDOOR = "indoor", "Indoor"
        OUTDOOR = "outdoor", "Outdoor"
        ONLINE = "online", "Online"

    class Format(models.TextChoices):
        LIVE = "live", "Live event"
        VIRTUAL = "virtual", "Virtual event"

    class Repeat(models.TextChoices):
        NONE = "", "Does not repeat"
        DAILY = "daily", "Daily"
        WEEKLY = "weekly", "Weekly"

    class SeatMode(models.TextChoices):
        GENERAL = "general", "General entry"
        SELECT = "select", "Select your seat"

    class Package(models.TextChoices):
        FREE = "free", "Free package"
        PREMIUM = "premium", "Premium package"

    # Free package (free events only): online registrations per date & time, gates and check-in staff.
    FREE_PACKAGE_LIMIT = 100
    FREE_PACKAGE_GATE = "Gate 1"

    TITLE_MAX = 50
    MAX_LANGUAGES = 3
    # Fields an organizer may still change once the event is live (admin re-approves).
    LIVE_EDITABLE = ("title", "description", "artists", "banner", "thumbnail", "min_age", "guide_answers",
                     "contact_name", "contact_email", "contact_phone")

    organizer = models.ForeignKey(Organizer, on_delete=models.CASCADE, related_name="events")
    title = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, max_length=80, blank=True)
    description = models.TextField(blank=True)
    terms = models.TextField(blank=True)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True, related_name="events")
    subcategory = models.ForeignKey(SubCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name="events")
    event_type = models.CharField(max_length=60, blank=True, help_text="e.g. Concerts")
    event_format = models.CharField(max_length=10, choices=Format.choices, default=Format.LIVE)
    hashtags = models.JSONField(default=list, blank=True)
    languages = models.CharField(max_length=120, blank=True, help_text="Comma separated")
    artists = models.ManyToManyField(Artist, blank=True, related_name="events")

    banner = models.ImageField(upload_to="events/banners/", blank=True, null=True)
    banner_url = models.CharField(max_length=300, blank=True)
    thumbnail = models.ImageField(upload_to="events/thumbs/", blank=True, null=True)
    thumbnail_url = models.CharField(max_length=300, blank=True)
    seat_map = models.ImageField(upload_to="events/seatmaps/", blank=True, null=True)
    seat_mode = models.CharField(max_length=10, choices=SeatMode.choices, default=SeatMode.GENERAL)
    seat_map_layout = models.JSONField(default=dict, blank=True, help_text="Seat map exported from the seat map creator")

    schedule_type = models.CharField(max_length=10, choices=Schedule.choices, default=Schedule.SINGLE)
    repeat_mode = models.CharField(max_length=10, choices=Repeat.choices, default=Repeat.NONE, blank=True)
    venue_name = models.CharField(max_length=150, blank=True)
    address = models.CharField(max_length=255, blank=True)
    city = models.ForeignKey(City, on_delete=models.SET_NULL, null=True, blank=True, related_name="events")
    pincode = models.CharField(max_length=12, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    map_link = models.URLField(max_length=500, blank=True, help_text="Google Maps link")

    duration_minutes = models.PositiveIntegerField(default=120)
    min_age = models.PositiveSmallIntegerField(null=True, blank=True, help_text="0 = all ages; empty = not chosen yet")
    pet_friendly = models.BooleanField(default=False)
    id_required = models.BooleanField(default=False)
    dress_code = models.CharField(max_length=120, blank=True)
    setting = models.CharField(max_length=10, choices=Setting.choices, default=Setting.INDOOR)
    kids_allowed = models.BooleanField(default=True)
    is_free = models.BooleanField(default=False)
    package = models.CharField(max_length=10, choices=Package.choices, blank=True, help_text="Free events: the package the organizer picked")
    package_payment = models.JSONField(default=dict, blank=True, help_text="Premium package fee paid by the organizer: amounts, GST, method, paid_at")
    guide_answers = models.JSONField(default=dict, blank=True, help_text="{question_id: option_id}")
    attendee_form = models.JSONField(default=list, blank=True, help_text="[{label, type, options}] asked per attendee")

    contact_name = models.CharField(max_length=120, blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=20, blank=True)

    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT, db_index=True)
    is_promoted = models.BooleanField(default=False, help_text="Shows the PROMOTED badge")
    is_featured = models.BooleanField(default=False, help_text="Candidate for the home page LIVE EVENT hero")
    is_paused = models.BooleanField(default=False, help_text="Temporarily hidden from listings")
    goal_seats = models.PositiveIntegerField(default=0)
    views = models.PositiveIntegerField(default=0)
    wizard_step = models.PositiveSmallIntegerField(default=1)
    rejection_reason = models.CharField(max_length=255, blank=True)
    pending_changes = models.JSONField(default=dict, blank=True, help_text="Edits to a live event awaiting admin approval")
    changes_submitted_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.title)
        if self.status == self.Status.LIVE and not self.published_at:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title

    # ---- derived data -------------------------------------------------
    @property
    def free_package(self):
        """A free event on the free package: limited features (see FREE_PACKAGE_* and the portal views)."""
        return self.is_free and self.package == self.Package.FREE

    @property
    def needs_package_payment(self):
        return self.is_free and self.package == self.Package.PREMIUM and not (self.package_payment or {}).get("paid_at")

    @property
    def first_slot(self):
        return self.slots.order_by("date", "start_time").first()

    @property
    def last_slot(self):
        return self.slots.order_by("-date", "-start_time").first()

    def min_price(self):
        qs = self.ticket_types.filter(is_paused=False)
        return qs.aggregate(m=Min("price"))["m"]

    def capacity(self):
        return self.ticket_types.aggregate(s=Sum("quantity"))["s"] or 0

    def sold_count(self):
        from orders.models import Ticket

        return Ticket.objects.filter(order__event=self, order__status="paid", status__in=["valid", "used"]).count()

    def sold_last_24h(self):
        from orders.models import Ticket

        since = timezone.now() - dt.timedelta(hours=24)
        return Ticket.objects.filter(order__event=self, order__status="paid", order__paid_at__gte=since).count()

    def interest_count(self):
        return self.interests.count()

    def guide_items(self):
        """[(question, option)] for the organizer's answers, in question order."""
        answers = {str(k): v for k, v in (self.guide_answers or {}).items()}
        if not answers:
            return []
        opts = {o.id: o for o in GuideOption.objects.filter(id__in=[v for v in answers.values() if v]).select_related("question")}
        items = []
        for qid, oid in answers.items():
            o = opts.get(oid if isinstance(oid, int) else int(oid) if str(oid).isdigit() else 0)
            if o and str(o.question_id) == qid:
                items.append((o.question, o))
        items.sort(key=lambda x: (x[0].sort_order, x[0].id))
        return items


class EventSlot(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="slots")
    date = models.DateField()
    start_time = models.TimeField()
    end_date = models.DateField(null=True, blank=True, help_text="For a single event spanning several days")
    end_time = models.TimeField(null=True, blank=True)
    seat_map_layout = models.JSONField(
        default=dict, blank=True, help_text="Seat map of this date & time, made in the seat map creator"
    )

    class Meta:
        ordering = ["date", "start_time"]

    @property
    def duration_minutes(self):
        """End time minus start time. The dates don't count: 18 Jan 16:00 to 20 Jan 19:00 is 3 hours."""
        if not self.end_time:
            return None
        day = dt.date(2000, 1, 1)
        mins = int((dt.datetime.combine(day, self.end_time) - dt.datetime.combine(day, self.start_time)).total_seconds() // 60)
        return mins if mins > 0 else None

    @property
    def starts_at(self):
        return timezone.make_aware(dt.datetime.combine(self.date, self.start_time))

    def __str__(self):
        return f"{self.event} – {self.date:%d %b %Y} {self.start_time:%I:%M %p}"


class TicketType(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="ticket_types")
    slot = models.ForeignKey(
        EventSlot, on_delete=models.CASCADE, null=True, blank=True, related_name="ticket_types",
        help_text="Date & time this ticket is sold for; empty = every date of the event",
    )
    name = models.CharField(max_length=80)
    seats_label = models.CharField(max_length=40, blank=True, help_text="Row range e.g. U-Y")
    description = models.CharField(max_length=200, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    quantity = models.PositiveIntegerField(default=100)
    max_per_order = models.PositiveSmallIntegerField(default=10)
    sale_start = models.DateTimeField(null=True, blank=True)
    sale_end = models.DateTimeField(null=True, blank=True)
    eb_price = models.DecimalField("early bird price", max_digits=10, decimal_places=2, null=True, blank=True)
    eb_quantity = models.PositiveIntegerField("early bird qty", default=0, help_text="Part of the total quantity")
    eb_start = models.DateTimeField(null=True, blank=True)
    eb_end = models.DateTimeField(null=True, blank=True)
    is_paused = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "price"]

    def __str__(self):
        return f"{self.event} – {self.name}"

    def _online_tickets(self):
        """Online tickets that hold inventory: paid, or pending and still inside the 15-minute hold.
        Offline tickets have their own quantity and never use this ticket's inventory."""
        from orders.models import Ticket

        hold = timezone.now() - dt.timedelta(minutes=15)
        return Ticket.objects.filter(ticket_type=self, status__in=["valid", "used"], is_offline=False).filter(
            models.Q(order__status="paid") | models.Q(order__status="pending", order__created_at__gte=hold)
        )

    def sold(self):
        return self._online_tickets().count()

    def eb_sold(self):
        return self._online_tickets().filter(is_early_bird=True).count()

    def has_early_bird(self):
        return self.eb_price is not None and self.eb_quantity > 0

    def eb_over(self, now=None, eb_sold=None):
        """True once the early-bird offer has ended (past its end, or sold out) – or there is none."""
        if not self.has_early_bird():
            return True
        now = now or timezone.now()
        eb_sold = self.eb_sold() if eb_sold is None else eb_sold
        return bool((self.eb_end and now > self.eb_end) or eb_sold >= self.eb_quantity)

    def breakdown(self, now=None):
        """Regular and early-bird inventory. While the offer runs its quantity is taken out of the
        total (100 with 10 EB -> 90 regular); once it ends the unsold EB tickets go back to regular
        (4 unsold -> 94)."""
        sold, eb_sold = self.sold(), self.eb_sold()
        regular_sold = sold - eb_sold
        if not self.has_early_bird():
            return {"regular_quantity": self.quantity, "regular_sold": regular_sold, "regular_available": max(0, self.quantity - sold),
                    "eb_quantity": 0, "eb_sold": 0, "eb_available": 0, "eb_active": False, "eb_returned": 0}
        over = self.eb_over(now, eb_sold)
        returned = max(0, self.eb_quantity - eb_sold) if over else 0
        regular_qty = self.quantity - self.eb_quantity + returned
        return {
            "regular_quantity": regular_qty, "regular_sold": regular_sold, "regular_available": max(0, regular_qty - regular_sold),
            "eb_quantity": self.eb_quantity, "eb_sold": eb_sold, "eb_available": 0 if over else max(0, self.eb_quantity - eb_sold),
            "eb_active": not over, "eb_returned": returned,
        }

    def available(self, now=None):
        """Tickets a buyer can take right now: early-bird stock while that price applies, else regular stock."""
        b = self.breakdown(now)
        return b["eb_available"] if self.current_price(now)[1] else b["regular_available"]

    def on_sale(self, now=None):
        now = now or timezone.now()
        return not ((self.sale_start and now < self.sale_start) or (self.sale_end and now > self.sale_end))

    def current_price(self, now=None):
        now = now or timezone.now()
        if self.has_early_bird() and self.eb_start and self.eb_end and self.eb_start <= now <= self.eb_end:
            if self.eb_sold() < self.eb_quantity:
                return self.eb_price, True
        return self.price, False


class Discount(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="discounts")
    name = models.CharField(max_length=80)
    code = models.CharField(max_length=30, help_text="Coupon code the buyer enters")
    percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    valid_from = models.DateTimeField(null=True, blank=True)
    valid_till = models.DateTimeField(null=True, blank=True)
    ticket_types = models.ManyToManyField(TicketType, blank=True, related_name="discounts")
    loyalty_event = models.ForeignKey(
        Event, on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
        help_text="Only buyers of this past event can use the discount",
    )
    max_uses = models.PositiveIntegerField("no. of coupons", default=0, help_text="Coupons allotted in total; 0 = unlimited")
    max_per_user = models.PositiveIntegerField("maximum uses per buyer", default=0, help_text="0 = unlimited")
    is_active = models.BooleanField(default=True)
    is_public = models.BooleanField(default=True, help_text="Listed on the Coupons page")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        unique_together = [("event", "code")]

    def save(self, *args, **kwargs):
        self.code = (self.code or slugify(self.name).replace("-", "")[:12]).upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.code} ({self.event})"

    def uses(self):
        return self.orders.filter(status="paid").count()

    @property
    def is_exhausted(self):
        return bool(self.max_uses and self.uses() >= self.max_uses)

    @property
    def is_expired(self):
        return bool(self.valid_till and self.valid_till < timezone.now())

    @property
    def is_usable(self):
        """Deactivates on whichever comes first: all coupons used or end date passed."""
        return self.is_active and not self.is_exhausted and not self.is_expired


class Interest(models.Model):
    """'I'm interested' / wishlist."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="interests")
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="interests")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("user", "event")]
        ordering = ["-created_at"]


class EventReport(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="reports")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    reason = models.CharField(max_length=120)
    details = models.TextField(blank=True)
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class OrganizerQuery(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="queries")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=20, blank=True)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "organizer queries"


class CancellationRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    REASONS = [
        "Low ticket sales",
        "Venue unavailable",
        "Artist unavailable",
        "Weather / natural causes",
        "Government restrictions",
        "Personal emergency",
        "Other",
    ]

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="cancellation_requests")
    reason = models.CharField(max_length=80)
    description = models.TextField()
    attachment = models.FileField(upload_to="cancellations/", blank=True, null=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    admin_note = models.CharField("rejection reason / note", max_length=255, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def request_id(self):
        return f"CR-{self.pk:05d}" if self.pk else ""

    def __str__(self):
        return f"{self.request_id} – {self.event}"


class SeatMapTemplate(models.Model):
    """Seat map layouts kept on the server (made with the seat map editor). Organizers load one
    in the editor as a starting point instead of uploading a .json file."""

    name = models.CharField(max_length=120)
    venue_name = models.CharField(max_length=150, blank=True)
    city = models.ForeignKey(City, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    layout = models.JSONField(default=dict, help_text="Plan JSON saved from the seat map editor")
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name

    def seat_count(self):
        return sum(
            1 for z in (self.layout or {}).get("zones", []) for r in z.get("rows", []) for s in r.get("seats", [])
            if s.get("category") != "Reserved"
        )


class NewsletterSubscriber(models.Model):
    email = models.EmailField(unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.email


class PartnerRequest(models.Model):
    KINDS = [("partner", "Become a partner"), ("promote", "Promote event"), ("contact", "Contact")]
    kind = models.CharField(max_length=10, choices=KINDS, default="partner")
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=20, blank=True)
    message = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
