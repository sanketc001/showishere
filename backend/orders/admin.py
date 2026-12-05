from django.conf import settings
from django.contrib import admin, messages
from django.utils import timezone

from .models import CheckinLog, CheckinStaff, Gate, Notification, Order, PayoutRequest, Ticket, Transaction
from .tickets import email_tickets


class TicketInline(admin.TabularInline):
    model = Ticket
    extra = 0
    fields = ("code", "ticket_type", "price", "attendee_name", "attendee_email", "attendee_phone", "status", "is_offline", "checked_in_at")
    readonly_fields = ("code", "checked_in_at")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("booking_id", "event", "buyer_name", "buyer_email", "ticket_count", "total", "status", "payment_method", "is_offline", "created_at")
    list_filter = ("status", "payment_method", "is_offline", "event__city")
    search_fields = ("booking_id", "buyer_name", "buyer_email", "buyer_phone", "event__title")
    readonly_fields = ("booking_id", "created_at", "paid_at", "payment_ref")
    autocomplete_fields = () if settings.BROWSER_RUNTIME else ("event", "user")
    inlines = [TicketInline]
    date_hierarchy = "created_at"
    actions = ["resend", "mark_refunded"]

    @admin.display(description="Tickets")
    def ticket_count(self, obj):
        return obj.tickets.count()

    @admin.action(description="Resend tickets to buyer")
    def resend(self, request, queryset):
        n = sum(1 for o in queryset.filter(status="paid") if email_tickets(o))
        self.message_user(request, f"Sent tickets for {n} booking(s).", messages.SUCCESS)

    @admin.action(description="Mark refunded (cancels tickets)")
    def mark_refunded(self, request, queryset):
        for o in queryset.filter(status="paid"):
            o.status = Order.Status.REFUNDED
            o.save()
            o.tickets.update(status=Ticket.Status.CANCELLED)
            if o.net_amount > 0:
                Transaction.objects.create(organizer=o.event.organizer, category="refund", amount=o.net_amount, order=o, note=f"Refund #{o.booking_id}")
        self.message_user(request, "Refunded selected bookings.", messages.SUCCESS)


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ("code", "attendee_name", "attendee_email", "ticket_type", "event_name", "status", "is_offline", "checked_in_at")
    list_filter = ("status", "is_offline")
    search_fields = ("code", "attendee_name", "attendee_email", "order__booking_id")
    readonly_fields = ("code", "created_at")

    @admin.display(description="Event")
    def event_name(self, obj):
        return obj.order.event.title


@admin.register(Gate)
class GateAdmin(admin.ModelAdmin):
    list_display = ("name", "event")
    filter_horizontal = ("ticket_types",)
    search_fields = ("name", "event__title")


@admin.register(CheckinStaff)
class CheckinStaffAdmin(admin.ModelAdmin):
    list_display = ("name", "phone", "event", "gate", "login_code", "valid_date", "last_seen")
    search_fields = ("name", "phone", "login_code", "event__title")
    filter_horizontal = ("ticket_types",)


@admin.register(CheckinLog)
class CheckinLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "event", "code", "result", "staff", "gate")
    list_filter = ("result",)
    search_fields = ("code", "event__title")


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ("txn_id", "organizer", "category", "amount", "status", "created_at")
    list_filter = ("category", "status")
    search_fields = ("txn_id", "organizer__name")


@admin.register(PayoutRequest)
class PayoutRequestAdmin(admin.ModelAdmin):
    list_display = ("organizer", "amount", "status", "created_at", "processed_at")
    list_filter = ("status",)
    actions = ["mark_paid", "reject"]

    @admin.action(description="Mark paid (money sent)")
    def mark_paid(self, request, queryset):
        for p in queryset.filter(status="requested"):
            p.status, p.processed_at = "paid", timezone.now()
            p.save()
            if p.transaction:
                p.transaction.status = Transaction.Status.SUCCESS
                p.transaction.save()
            Notification.objects.create(user=p.organizer.user, title="Payout sent", body=f"₹{p.amount} has been transferred to your bank account.")
        self.message_user(request, "Payouts marked paid.", messages.SUCCESS)

    @admin.action(description="Reject")
    def reject(self, request, queryset):
        for p in queryset.filter(status="requested"):
            p.status, p.processed_at = "rejected", timezone.now()
            p.save()
            if p.transaction:
                p.transaction.status = Transaction.Status.FAILED
                p.transaction.save()


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("user", "title", "is_read", "created_at")
    list_filter = ("is_read",)
    search_fields = ("title", "user__email", "user__phone")
