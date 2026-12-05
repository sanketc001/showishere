import datetime as dt

from django.conf import settings
from django.db import models
from django.db.models import Min, Sum
from django.utils import timezone
from django.utils.text import slugify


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


class Organizer(models.Model):
    class KYC(models.TextChoices):
        NOT_SUBMITTED = "not_submitted", "Not submitted"
        PENDING = "pending", "In progress"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="organizer")
    name = models.CharField(max_length=120, blank=True)
    slug = models.SlugField(unique=True, blank=True)
    logo = models.ImageField(upload_to="organizers/", blank=True, null=True)
    logo_url = models.CharField(max_length=300, blank=True)
    about = models.TextField(blank=True)
    website = models.URLField(blank=True)
    country = models.CharField(max_length=60, blank=True, default="India")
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
    bank_ifsc = models.CharField(max_length=15, blank=True)
    kyc_status = models.CharField(max_length=15, choices=KYC.choices, default=KYC.NOT_SUBMITTED)
    kyc_note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.name or f"organizer-{self.user_id}")
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name or f"Organizer #{self.pk}"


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

    organizer = models.ForeignKey(Organizer, on_delete=models.CASCADE, related_name="events")
    title = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, max_length=80, blank=True)
    description = models.TextField(blank=True)
    terms = models.TextField(blank=True)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True, related_name="events")
    subcategory = models.ForeignKey(SubCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name="events")
    event_type = models.CharField(max_length=60, blank=True, help_text="e.g. Concerts")
    hashtags = models.JSONField(default=list, blank=True)
    languages = models.CharField(max_length=120, blank=True, help_text="Comma separated")
    artists = models.ManyToManyField(Artist, blank=True, related_name="events")

    banner = models.ImageField(upload_to="events/banners/", blank=True, null=True)
    banner_url = models.CharField(max_length=300, blank=True)
    thumbnail = models.ImageField(upload_to="events/thumbs/", blank=True, null=True)
    thumbnail_url = models.CharField(max_length=300, blank=True)
    seat_map = models.ImageField(upload_to="events/seatmaps/", blank=True, null=True)

    schedule_type = models.CharField(max_length=10, choices=Schedule.choices, default=Schedule.SINGLE)
    venue_name = models.CharField(max_length=150, blank=True)
    address = models.CharField(max_length=255, blank=True)
    city = models.ForeignKey(City, on_delete=models.SET_NULL, null=True, blank=True, related_name="events")
    pincode = models.CharField(max_length=12, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    duration_minutes = models.PositiveIntegerField(default=120)
    min_age = models.PositiveSmallIntegerField(default=0)
    pet_friendly = models.BooleanField(default=False)
    id_required = models.BooleanField(default=False)
    dress_code = models.CharField(max_length=120, blank=True)
    setting = models.CharField(max_length=10, choices=Setting.choices, default=Setting.INDOOR)
    kids_allowed = models.BooleanField(default=True)
    is_free = models.BooleanField(default=False)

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

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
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


class EventSlot(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="slots")
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField(null=True, blank=True)

    class Meta:
        ordering = ["date", "start_time"]

    @property
    def starts_at(self):
        return timezone.make_aware(dt.datetime.combine(self.date, self.start_time))

    def __str__(self):
        return f"{self.event} – {self.date:%d %b %Y} {self.start_time:%I:%M %p}"


class TicketType(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="ticket_types")
    name = models.CharField(max_length=80)
    seats_label = models.CharField(max_length=40, blank=True, help_text="Row range e.g. U-Y")
    description = models.CharField(max_length=200, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    quantity = models.PositiveIntegerField(default=100)
    max_per_order = models.PositiveSmallIntegerField(default=10)
    sale_start = models.DateField(null=True, blank=True)
    sale_end = models.DateField(null=True, blank=True)
    eb_price = models.DecimalField("early bird price", max_digits=10, decimal_places=2, null=True, blank=True)
    eb_quantity = models.PositiveIntegerField("early bird qty", default=0)
    eb_start = models.DateField(null=True, blank=True)
    eb_end = models.DateField(null=True, blank=True)
    is_paused = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "price"]

    def __str__(self):
        return f"{self.event} – {self.name}"

    def sold(self):
        from orders.models import Ticket

        hold = timezone.now() - dt.timedelta(minutes=15)
        return Ticket.objects.filter(ticket_type=self, status__in=["valid", "used"]).filter(
            models.Q(order__status="paid") | models.Q(order__status="pending", order__created_at__gte=hold)
        ).count()

    def available(self):
        return max(0, self.quantity - self.sold())

    def current_price(self, today=None):
        today = today or timezone.localdate()
        if self.eb_price is not None and self.eb_start and self.eb_end and self.eb_start <= today <= self.eb_end:
            from orders.models import Ticket

            eb_sold = Ticket.objects.filter(ticket_type=self, order__status="paid", is_early_bird=True).count()
            if not self.eb_quantity or eb_sold < self.eb_quantity:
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
    max_uses = models.PositiveIntegerField(default=0, help_text="0 = unlimited")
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
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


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
