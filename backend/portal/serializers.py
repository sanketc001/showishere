from rest_framework import serializers

from catalog.models import Artist, Discount, Event, EventSlot, Organizer, TicketType
from catalog.serializers import ArtistSerializer, SlotSerializer
from config.utils import file_url
from orders.models import CheckinStaff, Gate, Ticket


class OrganizerProfileSerializer(serializers.ModelSerializer):
    logo = serializers.SerializerMethodField()
    phone = serializers.CharField(source="user.phone", read_only=True)
    email = serializers.CharField(source="user.email", read_only=True)
    member_since = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = Organizer
        fields = [
            "id", "name", "slug", "logo", "about", "website", "country", "state", "city", "facebook", "twitter",
            "linkedin", "instagram", "is_individual", "pan_number", "gst_number", "gst_declaration", "contact_name",
            "contact_email", "contact_email_verified", "contact_phone", "bank_account_name", "bank_account_number",
            "bank_ifsc", "kyc_status", "kyc_note", "phone", "email", "member_since",
        ]
        read_only_fields = ["id", "slug", "kyc_status", "kyc_note", "contact_email_verified"]

    def get_logo(self, obj):
        return file_url(self.context.get("request"), obj.logo, obj.logo_url)


class TicketTypeOrgSerializer(serializers.ModelSerializer):
    sold = serializers.SerializerMethodField()
    available = serializers.SerializerMethodField()

    class Meta:
        model = TicketType
        fields = [
            "id", "name", "seats_label", "description", "price", "quantity", "max_per_order", "sale_start",
            "sale_end", "eb_price", "eb_quantity", "eb_start", "eb_end", "is_paused", "sort_order", "sold", "available",
        ]

    def get_sold(self, obj):
        return obj.sold()

    def get_available(self, obj):
        return obj.available()


class EventOrgListSerializer(serializers.ModelSerializer):
    thumbnail = serializers.SerializerMethodField()
    category = serializers.CharField(source="category.name", default="")
    subcategory = serializers.CharField(source="subcategory.name", default="")
    city = serializers.CharField(source="city.name", default="")
    start = serializers.SerializerMethodField()
    display_status = serializers.SerializerMethodField()
    sold = serializers.SerializerMethodField()
    capacity = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id", "slug", "title", "description", "thumbnail", "category", "subcategory", "venue_name", "city",
            "start", "status", "display_status", "sold", "capacity", "wizard_step", "is_paused", "created_at",
        ]

    def get_thumbnail(self, obj):
        r = self.context.get("request")
        return file_url(r, obj.thumbnail, obj.thumbnail_url) or file_url(r, obj.banner, obj.banner_url)

    def get_start(self, obj):
        s = obj.first_slot
        if not s:
            return None
        e = obj.last_slot
        return {"date": s.date, "time": s.start_time, "end_time": s.end_time, "last_date": e.date if e else s.date}

    def get_display_status(self, obj):
        from django.utils import timezone

        if obj.status == Event.Status.LIVE:
            last = obj.last_slot
            if last and last.date < timezone.localdate():
                return "completed"
        return obj.status

    def get_sold(self, obj):
        return obj.sold_count()

    def get_capacity(self, obj):
        return obj.capacity()


class EventOrgDetailSerializer(EventOrgListSerializer):
    banner = serializers.SerializerMethodField()
    thumbnail_image = serializers.SerializerMethodField()
    seat_map = serializers.SerializerMethodField()
    category_id = serializers.PrimaryKeyRelatedField(source="category", read_only=True)
    subcategory_id = serializers.PrimaryKeyRelatedField(source="subcategory", read_only=True)
    city_id = serializers.PrimaryKeyRelatedField(source="city", read_only=True)
    slots = SlotSerializer(many=True, read_only=True)
    ticket_types = TicketTypeOrgSerializer(many=True, read_only=True)
    artists = ArtistSerializer(many=True, read_only=True)

    class Meta(EventOrgListSerializer.Meta):
        fields = EventOrgListSerializer.Meta.fields + [
            "banner", "thumbnail_image", "seat_map", "terms", "category_id", "subcategory_id", "city_id", "event_type",
            "hashtags", "languages", "schedule_type", "address", "pincode", "latitude", "longitude",
            "duration_minutes", "min_age", "pet_friendly", "id_required", "dress_code", "setting", "kids_allowed",
            "is_free", "contact_name", "contact_email", "contact_phone", "goal_seats", "slots", "ticket_types",
            "artists", "rejection_reason", "views",
        ]

    def get_banner(self, obj):
        return file_url(self.context.get("request"), obj.banner, obj.banner_url)

    def get_thumbnail_image(self, obj):
        return file_url(self.context.get("request"), obj.thumbnail, obj.thumbnail_url)

    def get_seat_map(self, obj):
        return file_url(self.context.get("request"), obj.seat_map)


class EventWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = [
            "title", "description", "terms", "category", "subcategory", "event_type", "hashtags", "languages",
            "schedule_type", "venue_name", "address", "city", "pincode", "latitude", "longitude", "duration_minutes",
            "min_age", "pet_friendly", "id_required", "dress_code", "setting", "kids_allowed", "is_free",
            "contact_name", "contact_email", "contact_phone", "goal_seats", "wizard_step",
        ]

    def validate_hashtags(self, value):
        tags = []
        for t in value or []:
            t = str(t).strip().lstrip("#").replace(" ", "")
            if t and t.lower() not in [x.lower() for x in tags]:
                tags.append(t[:30])
        return tags[:5]


class DiscountSerializer(serializers.ModelSerializer):
    uses = serializers.SerializerMethodField()
    ticket_type_names = serializers.SerializerMethodField()
    loyalty_event_title = serializers.CharField(source="loyalty_event.title", default="", read_only=True)

    class Meta:
        model = Discount
        fields = [
            "id", "name", "code", "percent", "amount", "valid_from", "valid_till", "ticket_types",
            "ticket_type_names", "loyalty_event", "loyalty_event_title", "max_uses", "is_active", "is_public", "uses",
        ]
        extra_kwargs = {"code": {"required": False, "allow_blank": True}}

    def get_uses(self, obj):
        return obj.uses()

    def get_ticket_type_names(self, obj):
        return [t.name for t in obj.ticket_types.all()]

    def validate(self, attrs):
        percent = attrs.get("percent", getattr(self.instance, "percent", None))
        amount = attrs.get("amount", getattr(self.instance, "amount", None))
        if not percent and not amount:
            raise serializers.ValidationError("Enter a discount percentage or amount.")
        if percent and amount:
            raise serializers.ValidationError("Use either a percentage or an amount, not both.")
        if percent and not (0 < percent <= 100):
            raise serializers.ValidationError("Percentage must be between 1 and 100.")
        vf, vt = attrs.get("valid_from"), attrs.get("valid_till")
        if vf and vt and vt <= vf:
            raise serializers.ValidationError("'Availed till' must be after 'Availed from'.")
        return attrs


class AttendeeSerializer(serializers.ModelSerializer):
    ticket_type = serializers.CharField(source="ticket_type.name")
    booking_id = serializers.CharField(source="order.booking_id")
    registered_at = serializers.DateTimeField(source="order.created_at")
    buyer_name = serializers.CharField(source="order.buyer_name")
    buyer_email = serializers.CharField(source="order.buyer_email")

    class Meta:
        model = Ticket
        fields = [
            "id", "code", "booking_id", "ticket_type", "attendee_name", "attendee_email", "attendee_phone", "price",
            "status", "is_offline", "checked_in_at", "registered_at", "buyer_name", "buyer_email", "transferred_from",
        ]


class GateSerializer(serializers.ModelSerializer):
    ticket_type_names = serializers.SerializerMethodField()

    class Meta:
        model = Gate
        fields = ["id", "name", "ticket_types", "ticket_type_names"]

    def get_ticket_type_names(self, obj):
        return [t.name for t in obj.ticket_types.all()]


class StaffSerializer(serializers.ModelSerializer):
    gate_name = serializers.CharField(source="gate.name", default="", read_only=True)
    ticket_type_names = serializers.SerializerMethodField()
    is_online = serializers.BooleanField(read_only=True)

    class Meta:
        model = CheckinStaff
        fields = [
            "id", "name", "phone", "gate", "gate_name", "ticket_types", "ticket_type_names", "login_code",
            "valid_date", "login_time", "logout_time", "is_online", "last_seen",
        ]
        read_only_fields = ["login_code", "last_seen"]

    def get_ticket_type_names(self, obj):
        return [t.name for t in obj.ticket_types.all()]
