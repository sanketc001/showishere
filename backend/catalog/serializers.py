from rest_framework import serializers

from config.utils import compact_number, file_url

from . import services
from .models import (
    Artist, Category, City, Discount, Event, EventSlot, EventType, FormQuestion, GuideQuestion, Organizer, SubCategory,
    TicketType,
)

# Fixed first lines of every event's Terms & Conditions; the organizer's event-guide
# answers are appended after these.
FIXED_TERMS = [
    "By accepting, holding or using a ticket, you acknowledge that you have read, understood, and agreed to these terms and conditions.",
    "The organizer reserves the right of admission.",
    "The organizer may alter the event schedule without prior notice.",
    "Tickets once booked cannot be exchanged, cancelled or refunded.",
]


class CitySerializer(serializers.ModelSerializer):
    class Meta:
        model = City
        fields = ["id", "name", "slug", "state", "is_popular"]


class EventTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = EventType
        fields = ["id", "name"]


class SubCategorySerializer(serializers.ModelSerializer):
    category = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    types = EventTypeSerializer(many=True, read_only=True)

    class Meta:
        model = SubCategory
        fields = ["id", "name", "slug", "section", "category", "types"]


class GuideQuestionSerializer(serializers.ModelSerializer):
    options = serializers.SerializerMethodField()

    class Meta:
        model = GuideQuestion
        fields = ["id", "text", "category", "subcategory", "event_type", "options"]

    def get_options(self, obj):
        return [{"id": o.id, "label": o.label, "description": o.description} for o in obj.options.all()]


class FormQuestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FormQuestion
        fields = ["id", "label", "field_type", "options", "category", "subcategory", "event_type"]


class CategorySerializer(serializers.ModelSerializer):
    subcategories = SubCategorySerializer(many=True, read_only=True)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "icon", "subcategories"]


class ArtistSerializer(serializers.ModelSerializer):
    photo = serializers.SerializerMethodField()

    class Meta:
        model = Artist
        fields = ["id", "name", "role", "photo", "bio", "instagram"]

    def get_photo(self, obj):
        return file_url(self.context.get("request"), obj.photo, obj.photo_url)


class OrganizerPublicSerializer(serializers.ModelSerializer):
    logo = serializers.SerializerMethodField()
    event_count = serializers.SerializerMethodField()

    class Meta:
        model = Organizer
        fields = ["id", "name", "slug", "logo", "about", "website", "facebook", "twitter", "linkedin", "instagram", "event_count"]

    def get_logo(self, obj):
        return file_url(self.context.get("request"), obj.logo, obj.logo_url)

    def get_event_count(self, obj):
        if hasattr(obj, "live_count"):
            return obj.live_count
        return obj.events.filter(status=Event.Status.LIVE).count()


class SlotSerializer(serializers.ModelSerializer):
    class Meta:
        model = EventSlot
        fields = ["id", "date", "start_time", "end_date", "end_time", "duration_minutes", "seat_map_layout"]


class TicketTypePublicSerializer(serializers.ModelSerializer):
    price = serializers.SerializerMethodField()
    regular_price = serializers.DecimalField(source="price", max_digits=10, decimal_places=2, read_only=True)
    early_bird = serializers.SerializerMethodField()
    available = serializers.SerializerMethodField()
    sold_out = serializers.SerializerMethodField()
    fast_filling = serializers.SerializerMethodField()
    on_sale = serializers.SerializerMethodField()

    class Meta:
        model = TicketType
        fields = [
            "id", "name", "seats_label", "description", "price", "regular_price", "early_bird", "available",
            "sold_out", "fast_filling", "max_per_order", "slot", "on_sale", "sale_start", "sale_end",
        ]

    def get_on_sale(self, obj):
        return obj.on_sale()

    def _avail(self, obj):
        if not hasattr(obj, "_avail_cache"):
            obj._avail_cache = obj.available()
        return obj._avail_cache

    def get_price(self, obj):
        return str(obj.current_price()[0])

    def get_early_bird(self, obj):
        return obj.current_price()[1]

    def get_available(self, obj):
        return self._avail(obj)

    def get_sold_out(self, obj):
        return self._avail(obj) <= 0

    def get_fast_filling(self, obj):
        return obj.quantity > 0 and 0 < self._avail(obj) <= max(5, obj.quantity * 0.5)


class EventCardSerializer(serializers.ModelSerializer):
    city = serializers.CharField(source="city.name", default="")
    category = serializers.CharField(source="category.name", default="")
    subcategory = serializers.CharField(source="subcategory.name", default="")
    thumbnail = serializers.SerializerMethodField()
    banner = serializers.SerializerMethodField()
    start = serializers.SerializerMethodField()
    end = serializers.SerializerMethodField()
    min_price = serializers.SerializerMethodField()
    badges = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id", "slug", "title", "thumbnail", "banner", "venue_name", "city", "category", "subcategory",
            "event_type", "start", "end", "min_price", "is_free", "badges", "setting",
        ]

    def get_thumbnail(self, obj):
        return file_url(self.context.get("request"), obj.thumbnail, obj.thumbnail_url) or self.get_banner(obj)

    def get_banner(self, obj):
        return file_url(self.context.get("request"), obj.banner, obj.banner_url)

    def _slot_dt(self, slot):
        if not slot:
            return None
        return {"date": slot.date, "time": slot.start_time, "end_time": slot.end_time}

    def get_start(self, obj):
        return self._slot_dt(obj.first_slot)

    def get_end(self, obj):
        return self._slot_dt(obj.last_slot)

    def get_min_price(self, obj):
        p = obj.min_price()
        return str(p) if p is not None else None

    def get_badges(self, obj):
        return services.badges(obj, self.context.get("trending", frozenset()))


class EventDetailSerializer(EventCardSerializer):
    organizer = OrganizerPublicSerializer(read_only=True)
    artists = ArtistSerializer(many=True, read_only=True)
    slots = serializers.SerializerMethodField()
    ticket_types = serializers.SerializerMethodField()
    interest_count = serializers.SerializerMethodField()
    interest_label = serializers.SerializerMethodField()
    is_interested = serializers.SerializerMethodField()
    seat_map = serializers.SerializerMethodField()
    map_url = serializers.SerializerMethodField()
    languages = serializers.SerializerMethodField()
    tags = serializers.SerializerMethodField()
    duration_minutes = serializers.SerializerMethodField()
    guide = serializers.SerializerMethodField()
    terms_list = serializers.SerializerMethodField()
    hashtags = serializers.SerializerMethodField()

    class Meta(EventCardSerializer.Meta):
        fields = EventCardSerializer.Meta.fields + [
            "description", "terms", "hashtags", "languages", "tags", "duration_minutes", "min_age", "pet_friendly",
            "id_required", "dress_code", "kids_allowed", "address", "pincode", "latitude", "longitude", "map_url",
            "organizer", "artists", "slots", "ticket_types", "interest_count", "interest_label", "is_interested",
            "seat_map", "contact_name", "contact_email", "contact_phone", "status", "schedule_type", "repeat_mode",
            "event_format", "seat_mode", "seat_map_layout", "guide", "terms_list", "attendee_form", "max_tickets",
            "taken_seats",
        ]

    max_tickets = serializers.SerializerMethodField()
    taken_seats = serializers.SerializerMethodField()

    def get_max_tickets(self, obj):
        """Tickets one account can book at once (Free package: 1 registration)."""
        return 1 if obj.free_package else 10

    def get_taken_seats(self, obj):
        """Select your seat: {slot_id: [seat labels already booked]}."""
        if obj.seat_mode != Event.SeatMode.SELECT:
            return {}
        from .services import taken_seats

        return {str(k): v for k, v in taken_seats(obj).items()}

    def get_duration_minutes(self, obj):
        s = obj.first_slot
        return (s.duration_minutes if s else None) or obj.duration_minutes

    def get_guide(self, obj):
        return [{"question": q.text, "answer": o.label, "description": o.description} for q, o in obj.guide_items()]

    def get_terms_list(self, obj):
        return FIXED_TERMS + [o.description for _, o in obj.guide_items()]

    def get_hashtags(self, obj):
        return list(obj.hashtags or [])[:3]

    def get_slots(self, obj):
        from django.utils import timezone

        today = timezone.localdate()
        qs = obj.slots.filter(date__gte=today) if obj.status == Event.Status.LIVE else obj.slots.all()
        return SlotSerializer(qs or obj.slots.all(), many=True).data

    def get_ticket_types(self, obj):
        return TicketTypePublicSerializer(obj.ticket_types.filter(is_paused=False), many=True).data

    def get_seat_map(self, obj):
        return file_url(self.context.get("request"), obj.seat_map)

    def get_interest_count(self, obj):
        return obj.interest_count()

    def get_interest_label(self, obj):
        n = obj.interest_count()
        return (f"{compact_number(n)} {'person' if n == 1 else 'people'} interested") if n else "Be the first to show interest"

    def get_is_interested(self, obj):
        user = self.context.get("request").user if self.context.get("request") else None
        return bool(user and user.is_authenticated and obj.interests.filter(user=user).exists())

    def get_map_url(self, obj):
        if obj.map_link:
            return obj.map_link
        if obj.latitude and obj.longitude:
            return f"https://www.google.com/maps/search/?api=1&query={obj.latitude},{obj.longitude}"
        q = ", ".join(filter(None, [obj.venue_name, obj.address, obj.city.name if obj.city else ""]))
        from urllib.parse import quote

        return f"https://www.google.com/maps/search/?api=1&query={quote(q)}" if q else ""

    def get_languages(self, obj):
        return [l.strip() for l in obj.languages.split(",") if l.strip()]

    def get_tags(self, obj):
        tags = [t for t in [obj.event_type, obj.subcategory.name if obj.subcategory else ""] if t]
        return list(dict.fromkeys(tags))


class PublicDiscountSerializer(serializers.ModelSerializer):
    event = serializers.SerializerMethodField()

    class Meta:
        model = Discount
        fields = ["id", "name", "code", "percent", "amount", "valid_till", "event"]

    def get_event(self, obj):
        return {"title": obj.event.title, "slug": obj.event.slug}
