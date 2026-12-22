from django.utils import timezone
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
    pan_document = serializers.SerializerMethodField()
    cheque_document = serializers.SerializerMethodField()
    agreement_pdf = serializers.SerializerMethodField()
    kyc_active = serializers.BooleanField(read_only=True)
    kyc_expired = serializers.BooleanField(read_only=True)
    phone_verified = serializers.BooleanField(source="user.phone_verified", read_only=True)

    class Meta:
        model = Organizer
        fields = [
            "id", "name", "slug", "logo", "about", "website", "country", "address", "state", "city", "facebook", "twitter",
            "linkedin", "instagram", "is_individual", "pan_number", "gst_number", "gst_declaration", "contact_name",
            "contact_email", "contact_email_verified", "contact_phone", "bank_account_name", "bank_account_number",
            "bank_account_type", "bank_name", "bank_ifsc", "kyc_status", "kyc_note", "kyc_step", "phone", "email",
            "phone_verified", "member_since", "pan_document", "cheque_document", "signature", "agreement_signed_at",
            "agreement_ip", "agreement_pdf", "kyc_submitted_at", "kyc_approved_at", "kyc_valid_until", "kyc_active",
            "kyc_expired",
        ]
        read_only_fields = [
            "id", "slug", "kyc_status", "kyc_note", "contact_email_verified", "signature", "agreement_signed_at",
            "agreement_ip", "kyc_submitted_at", "kyc_approved_at", "kyc_valid_until",
        ]

    def get_logo(self, obj):
        return file_url(self.context.get("request"), obj.logo, obj.logo_url)

    def get_pan_document(self, obj):
        return file_url(self.context.get("request"), obj.pan_document)

    def get_cheque_document(self, obj):
        return file_url(self.context.get("request"), obj.cheque_document)

    def get_agreement_pdf(self, obj):
        return file_url(self.context.get("request"), obj.agreement_pdf)

    def validate_kyc_step(self, value):
        return max(1, min(3, value))

    def validate_gst_number(self, value):
        import re

        value = (value or "").strip().upper()
        if value and not re.fullmatch(r"\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]", value):
            raise serializers.ValidationError("Enter a valid GSTIN, e.g. 12ABCDE1234F1Z5.")
        return value

    def validate(self, attrs):
        # The GST declaration replaces the GST number.
        if attrs.get("gst_declaration"):
            attrs["gst_number"] = ""
        return attrs

    def update(self, instance, validated_data):
        user = instance.user
        # The contact mobile is the verified signup mobile and cannot be changed here.
        if user.phone and user.phone_verified:
            validated_data["contact_phone"] = user.phone
        # A verified contact email is frozen.
        if instance.contact_email_verified and "contact_email" in validated_data:
            validated_data["contact_email"] = instance.contact_email
        # KYC data is locked while under review / after approval.
        if instance.kyc_status in (Organizer.KYC.PENDING, Organizer.KYC.APPROVED):
            for f in KYC_FIELDS:
                validated_data.pop(f, None)
        if "kyc_step" in validated_data:
            validated_data["kyc_step"] = max(instance.kyc_step, validated_data["kyc_step"])
        return super().update(instance, validated_data)


KYC_FIELDS = (
    "is_individual", "pan_number", "gst_number", "gst_declaration", "contact_name", "contact_email", "contact_phone",
    "bank_account_name", "bank_account_number", "bank_account_type", "bank_name", "bank_ifsc",
)


class TicketTypeOrgSerializer(serializers.ModelSerializer):
    sold = serializers.SerializerMethodField()
    available = serializers.SerializerMethodField()
    inventory = serializers.SerializerMethodField()

    class Meta:
        model = TicketType
        fields = [
            "id", "slot", "name", "seats_label", "description", "price", "quantity", "max_per_order", "sale_start",
            "sale_end", "eb_price", "eb_quantity", "eb_start", "eb_end", "is_paused", "sort_order", "sold", "available",
            "inventory",
        ]
        extra_kwargs = {"slot": {"required": False}}

    def validate(self, attrs):
        def val(k):
            return attrs.get(k, getattr(self.instance, k, None))

        price, qty = val("price") or 0, val("quantity") or 0
        # Every field of the ticket form is mandatory (checked when a ticket is created or its sale
        # dates are edited, so pausing an older ticket without sale dates still works).
        if self.instance is None or "name" in attrs:
            if not str(val("name") or "").strip():
                raise serializers.ValidationError("Enter the ticket name.")
        if self.instance is None or "quantity" in attrs:
            if not qty:
                raise serializers.ValidationError("Enter the ticket quantity.")
        had_dates = self.instance is not None and self.instance.sale_start and self.instance.sale_end
        if self.instance is None or (had_dates and ("sale_start" in attrs or "sale_end" in attrs)):
            if not (val("sale_start") and val("sale_end")):
                raise serializers.ValidationError("Enter the ticket sale start and end date & time.")
        if val("sale_start") and val("sale_end") and val("sale_end") <= val("sale_start"):
            raise serializers.ValidationError("Ticket sale end must be after the start.")
        # The sale runs before the show: it must end by the start of its date & time (a ticket for
        # every date: by the start of the last show).
        show = self._show_start(attrs)
        dates_changed = self.instance is None or any(k in attrs for k in ("sale_start", "sale_end", "eb_start", "eb_end"))
        if show and dates_changed:
            when = timezone.localtime(show).strftime("%d %b %Y, %I:%M %p")
            if val("sale_start") and val("sale_start") >= show:
                raise serializers.ValidationError(f"Ticket sale must start before the event ({when}).")
            if val("sale_end") and val("sale_end") > show:
                raise serializers.ValidationError(f"Ticket sale must end by the event start ({when}).")
        if val("eb_price") is not None:
            if not val("eb_quantity"):
                raise serializers.ValidationError("Enter the early-bird quantity.")
            if val("eb_price") > price:
                raise serializers.ValidationError("Early-bird price can't be above the regular price.")
            if not (val("eb_start") and val("eb_end")) or val("eb_end") <= val("eb_start"):
                raise serializers.ValidationError("Early-bird needs a start and an end date & time (end after start).")
            if (val("eb_quantity") or 0) > qty:
                raise serializers.ValidationError("Early-bird quantity is part of the total quantity and can't exceed it.")
            if dates_changed and ((val("sale_start") and val("eb_start") < val("sale_start")) or (val("sale_end") and val("eb_end") > val("sale_end"))):
                raise serializers.ValidationError("Early-bird sale dates must be within the ticket sale start and end.")
        return attrs

    def _show_start(self, attrs):
        slot = attrs["slot"] if "slot" in attrs else getattr(self.instance, "slot", None)
        if slot:
            return slot.starts_at
        event = self.context.get("event") or getattr(self.instance, "event", None)
        last = event.last_slot if event else None
        return last.starts_at if last else None

    def get_sold(self, obj):
        return obj.sold()

    def get_available(self, obj):
        return obj.breakdown()["regular_available"]

    def get_inventory(self, obj):
        return obj.breakdown()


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
            "artists", "rejection_reason", "views", "event_format", "seat_mode", "seat_map_layout", "repeat_mode",
            "map_link", "guide_answers", "attendee_form", "pending_changes", "changes_submitted_at", "submitted_at",
            "pending_preview", "package", "package_payment", "package_fee",
        ]

    pending_preview = serializers.SerializerMethodField()
    package_fee = serializers.SerializerMethodField()

    def get_package_fee(self, obj):
        from catalog.services import package_fee

        return package_fee(obj.organizer)

    def get_pending_preview(self, obj):
        """pending_changes with images/artists resolved for display."""
        pc = dict(obj.pending_changes or {})
        from django.core.files.storage import default_storage

        for f in ("banner", "thumbnail"):
            if pc.get(f):
                try:
                    pc[f] = self.context["request"].build_absolute_uri(default_storage.url(pc[f])) if self.context.get("request") else default_storage.url(pc[f])
                except Exception:
                    pc[f] = ""
        if "artists" in pc:
            pc["artists"] = ArtistSerializer(Artist.objects.filter(id__in=pc["artists"] or []), many=True, context=self.context).data
        return pc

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
            "contact_name", "contact_email", "contact_phone", "goal_seats", "wizard_step", "event_format", "seat_mode",
            "seat_map_layout", "repeat_mode", "map_link", "guide_answers", "attendee_form", "package",
        ]

    def validate_title(self, value):
        value = (value or "").strip()
        if len(value) > Event.TITLE_MAX:
            raise serializers.ValidationError(f"Title must be within {Event.TITLE_MAX} characters.")
        return value

    def validate_languages(self, value):
        langs = [l.strip() for l in (value or "").split(",") if l.strip()]
        langs = list(dict.fromkeys(langs))
        if len(langs) > Event.MAX_LANGUAGES:
            raise serializers.ValidationError(f"Select up to {Event.MAX_LANGUAGES} languages.")
        return ", ".join(langs)

    def validate_guide_answers(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Invalid event guide answers.")
        from catalog.models import GuideOption

        out = {}
        for qid, oid in value.items():
            if oid in (None, ""):
                continue
            try:
                o = GuideOption.objects.get(pk=int(oid), question_id=int(qid))
            except (ValueError, TypeError, GuideOption.DoesNotExist):
                continue
            out[str(o.question_id)] = o.id
        return out

    def validate_attendee_form(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Invalid event form.")
        out = []
        for q in value[:20]:
            if not isinstance(q, dict):
                continue
            label = str(q.get("label", "")).strip()[:150]
            kind = q.get("type") if q.get("type") in ("text", "checkbox", "dropdown", "calendar") else "text"
            opts = [str(o).strip()[:60] for o in (q.get("options") or []) if str(o).strip()]
            if kind == "checkbox":
                opts = (opts + ["Option 1", "Option 2"])[:2]
            elif kind == "dropdown":
                opts = opts[:20] or ["Option 1"]
            else:
                opts = []
            if label:
                out.append({"label": label, "type": kind, "options": opts})
        return out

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
            "ticket_type_names", "loyalty_event", "loyalty_event_title", "max_uses", "max_per_user", "is_active",
            "is_public", "uses", "state",
        ]
        extra_kwargs = {"code": {"required": False, "allow_blank": True}}

    state = serializers.SerializerMethodField()

    def get_uses(self, obj):
        return obj.uses()

    def get_state(self, obj):
        """active | inactive | expired | used_up – a coupon stops on whichever comes first."""
        if obj.is_exhausted:
            return "used_up"
        if obj.is_expired:
            return "expired"
        return "active" if obj.is_active else "inactive"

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
            "form_answers",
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
