from rest_framework import serializers

from catalog.serializers import SlotSerializer
from config.utils import file_url

from .models import Order, Ticket


class TicketSerializer(serializers.ModelSerializer):
    ticket_type = serializers.CharField(source="ticket_type.name")
    seats_label = serializers.CharField(source="ticket_type.seats_label")

    class Meta:
        model = Ticket
        fields = [
            "id", "code", "ticket_type", "seats_label", "seat", "price", "attendee_name", "attendee_email",
            "attendee_phone", "status", "is_offline", "checked_in_at", "is_early_bird",
        ]


class OrderSerializer(serializers.ModelSerializer):
    tickets = TicketSerializer(many=True, read_only=True)
    slot = SlotSerializer(read_only=True)
    event = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "booking_id", "status", "event", "slot", "buyer_name", "buyer_email", "buyer_phone", "subtotal",
            "discount_amount", "convenience_fee", "gst", "total", "payment_method", "payment_ref", "is_offline",
            "created_at", "paid_at", "tickets",
        ]

    def get_event(self, obj):
        ev = obj.event
        request = self.context.get("request")
        from catalog.serializers import EventDetailSerializer

        map_url = EventDetailSerializer().get_map_url(ev)
        return {
            "id": ev.id,
            "slug": ev.slug,
            "title": ev.title,
            "thumbnail": file_url(request, ev.thumbnail, ev.thumbnail_url) or file_url(request, ev.banner, ev.banner_url),
            "banner": file_url(request, ev.banner, ev.banner_url),
            "venue_name": ev.venue_name,
            "address": ev.address,
            "city": ev.city.name if ev.city else "",
            "category": ev.category.name if ev.category else "",
            "subcategory": ev.subcategory.name if ev.subcategory else "",
            "map_url": map_url,
            "is_free": ev.is_free,
            "status": ev.status,
            "organizer": {
                "name": ev.organizer.name,
                "email": ev.contact_email or ev.organizer.contact_email,
                "phone": ev.contact_phone or ev.organizer.contact_phone,
            },
        }
