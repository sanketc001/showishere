from django.conf import settings
from django.contrib import admin, messages
from django.utils import timezone
from django.utils.html import format_html

from config.utils import file_url
from orders.models import Notification

from .models import (
    Artist, CancellationRequest, Category, City, Discount, Event, EventReport, EventSlot, Interest,
    NewsletterSubscriber, Organizer, OrganizerQuery, PartnerRequest, SubCategory, TicketType,
)


def thumb(url, size=48, round_=False):
    if not url:
        return "—"
    radius = "50%" if round_ else "6px"
    return format_html('<img src="{}" style="width:{}px;height:{}px;object-fit:cover;border-radius:{}"/>', url, size, size, radius)


@admin.register(City)
class CityAdmin(admin.ModelAdmin):
    list_display = ("name", "state", "is_popular", "sort_order")
    list_editable = ("is_popular", "sort_order")
    search_fields = ("name", "state")
    prepopulated_fields = {"slug": ("name",)}


class SubCategoryInline(admin.TabularInline):
    model = SubCategory
    extra = 1
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "icon", "sort_order")
    list_editable = ("sort_order",)
    inlines = [SubCategoryInline]
    prepopulated_fields = {"slug": ("name",)}


@admin.register(SubCategory)
class SubCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "section", "category", "sort_order")
    list_filter = ("section", "category")
    search_fields = ("name",)


@admin.register(Organizer)
class OrganizerAdmin(admin.ModelAdmin):
    list_display = ("logo_preview", "name", "user", "kyc_status", "is_featured", "event_total", "created_at")
    list_display_links = ("logo_preview", "name")
    list_filter = ("kyc_status", "is_featured")
    list_editable = ("is_featured",)
    search_fields = ("name", "user__phone", "user__email", "pan_number", "gst_number")
    readonly_fields = ("created_at",)
    actions = ["approve_kyc", "reject_kyc"]
    fieldsets = (
        (None, {"fields": ("user", "name", "slug", "logo", "logo_url", "about", "is_featured")}),
        ("Location & links", {"fields": ("country", "state", "city", "website", "facebook", "twitter", "linkedin", "instagram")}),
        ("KYC", {"fields": ("kyc_status", "kyc_note", "is_individual", "pan_number", "gst_number", "gst_declaration")}),
        ("Contact person", {"fields": ("contact_name", "contact_email", "contact_email_verified", "contact_phone")}),
        ("Bank details", {"fields": ("bank_account_name", "bank_account_number", "bank_ifsc")}),
        ("Meta", {"fields": ("created_at",)}),
    )

    @admin.display(description="")
    def logo_preview(self, obj):
        return thumb(file_url(None, obj.logo, obj.logo_url), 36, True)

    @admin.display(description="Events")
    def event_total(self, obj):
        return obj.events.count()

    @admin.action(description="Approve KYC for selected organizers")
    def approve_kyc(self, request, queryset):
        for org in queryset:
            org.kyc_status = Organizer.KYC.APPROVED
            org.kyc_note = ""
            org.save()
            Notification.objects.create(user=org.user, title="KYC approved", body="Your KYC has been verified. You can now publish events and request payouts.")
        self.message_user(request, f"Approved KYC for {queryset.count()} organizer(s).", messages.SUCCESS)

    @admin.action(description="Reject KYC for selected organizers")
    def reject_kyc(self, request, queryset):
        for org in queryset:
            org.kyc_status = Organizer.KYC.REJECTED
            org.save()
            Notification.objects.create(user=org.user, title="KYC rejected", body=org.kyc_note or "Please review your KYC details and submit again.")
        self.message_user(request, f"Rejected KYC for {queryset.count()} organizer(s).", messages.WARNING)


@admin.register(Artist)
class ArtistAdmin(admin.ModelAdmin):
    list_display = ("photo_preview", "name", "role", "event_total", "created_by")
    list_display_links = ("photo_preview", "name")
    search_fields = ("name", "role")
    list_filter = ("role",)

    @admin.display(description="")
    def photo_preview(self, obj):
        return thumb(file_url(None, obj.photo, obj.photo_url), 40, True)

    @admin.display(description="Events")
    def event_total(self, obj):
        return obj.events.count()


class SlotInline(admin.TabularInline):
    model = EventSlot
    extra = 0


class TicketTypeInline(admin.TabularInline):
    model = TicketType
    extra = 0
    fields = ("name", "seats_label", "price", "quantity", "eb_price", "eb_quantity", "eb_start", "eb_end", "is_paused", "sort_order", "sold_display")
    readonly_fields = ("sold_display",)

    @admin.display(description="Sold")
    def sold_display(self, obj):
        return obj.sold() if obj.pk else 0


class DiscountInline(admin.TabularInline):
    model = Discount
    fk_name = "event"
    extra = 0
    fields = ("name", "code", "percent", "amount", "valid_from", "valid_till", "max_uses", "is_active", "is_public")


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("banner_preview", "title", "organizer", "city", "subcategory", "first_date", "status", "is_promoted", "is_featured", "sold_display", "views")
    list_display_links = ("banner_preview", "title")
    list_filter = ("status", "is_promoted", "is_featured", "city", "category", "subcategory__section", "setting", "is_free")
    list_editable = ("is_promoted", "is_featured")
    search_fields = ("title", "venue_name", "organizer__name", "slug")
    autocomplete_fields = () if settings.BROWSER_RUNTIME else ("organizer", "artists")
    filter_horizontal = ("artists",) if settings.BROWSER_RUNTIME else ()
    readonly_fields = ("views", "created_at", "updated_at", "published_at")
    inlines = [SlotInline, TicketTypeInline, DiscountInline]
    actions = ["approve", "reject", "mark_completed", "promote", "unpromote"]
    date_hierarchy = "created_at"
    fieldsets = (
        (None, {"fields": ("organizer", "title", "slug", "status", "rejection_reason", "is_promoted", "is_featured", "is_paused")}),
        ("Content", {"fields": ("description", "terms", "category", "subcategory", "event_type", "hashtags", "languages", "artists")}),
        ("Media", {"fields": ("banner", "banner_url", "thumbnail", "thumbnail_url", "seat_map")}),
        ("Venue", {"fields": ("schedule_type", "venue_name", "address", "city", "pincode", "latitude", "longitude", "setting")}),
        ("Features", {"fields": ("duration_minutes", "min_age", "pet_friendly", "id_required", "dress_code", "kids_allowed", "is_free", "goal_seats")}),
        ("Contact", {"fields": ("contact_name", "contact_email", "contact_phone")}),
        ("Stats", {"fields": ("views", "created_at", "updated_at", "published_at")}),
    )

    @admin.display(description="")
    def banner_preview(self, obj):
        return thumb(file_url(None, obj.thumbnail, obj.thumbnail_url) or file_url(None, obj.banner, obj.banner_url), 44)

    @admin.display(description="Starts")
    def first_date(self, obj):
        s = obj.first_slot
        return s.date if s else "—"

    @admin.display(description="Sold")
    def sold_display(self, obj):
        return f"{obj.sold_count()} / {obj.capacity()}"

    def _notify(self, ev, title, body):
        Notification.objects.create(user=ev.organizer.user, title=title, body=body, link=f"/organizer/events/{ev.id}")

    @admin.action(description="Approve & publish (Live)")
    def approve(self, request, queryset):
        n = 0
        for ev in queryset.exclude(status=Event.Status.LIVE):
            ev.status = Event.Status.LIVE
            ev.rejection_reason = ""
            ev.save()
            self._notify(ev, "Event approved", f"{ev.title} is now live.")
            n += 1
        self.message_user(request, f"Published {n} event(s).", messages.SUCCESS)

    @admin.action(description="Reject")
    def reject(self, request, queryset):
        for ev in queryset:
            ev.status = Event.Status.REJECTED
            ev.save()
            self._notify(ev, "Event rejected", ev.rejection_reason or "Please review the event details and resubmit.")
        self.message_user(request, f"Rejected {queryset.count()} event(s).", messages.WARNING)

    @admin.action(description="Mark completed")
    def mark_completed(self, request, queryset):
        queryset.update(status=Event.Status.COMPLETED)

    @admin.action(description="Mark promoted")
    def promote(self, request, queryset):
        queryset.update(is_promoted=True)

    @admin.action(description="Remove promoted")
    def unpromote(self, request, queryset):
        queryset.update(is_promoted=False)


@admin.register(TicketType)
class TicketTypeAdmin(admin.ModelAdmin):
    list_display = ("name", "event", "price", "quantity", "sold_display", "is_paused")
    list_filter = ("is_paused",)
    search_fields = ("name", "event__title")
    list_editable = ("is_paused",)

    @admin.display(description="Sold")
    def sold_display(self, obj):
        return obj.sold()


@admin.register(Discount)
class DiscountAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "event", "percent", "amount", "valid_till", "uses_display", "is_active", "is_public")
    list_filter = ("is_active", "is_public")
    search_fields = ("code", "name", "event__title")
    filter_horizontal = ("ticket_types",)

    @admin.display(description="Uses")
    def uses_display(self, obj):
        return obj.uses()


@admin.register(Interest)
class InterestAdmin(admin.ModelAdmin):
    list_display = ("user", "event", "created_at")
    search_fields = ("user__email", "user__phone", "event__title")


@admin.register(EventReport)
class EventReportAdmin(admin.ModelAdmin):
    list_display = ("event", "reason", "user", "resolved", "created_at")
    list_filter = ("resolved",)
    list_editable = ("resolved",)


@admin.register(OrganizerQuery)
class OrganizerQueryAdmin(admin.ModelAdmin):
    list_display = ("event", "name", "email", "phone", "is_read", "created_at")
    list_filter = ("is_read",)
    search_fields = ("name", "email", "event__title")


@admin.register(CancellationRequest)
class CancellationRequestAdmin(admin.ModelAdmin):
    list_display = ("event", "reason", "status", "created_at")
    list_filter = ("status", "reason")
    actions = ["approve", "reject"]

    @admin.action(description="Approve – cancel the event")
    def approve(self, request, queryset):
        for r in queryset.filter(status="pending"):
            r.status = "approved"
            r.save()
            ev = r.event
            ev.status = Event.Status.CANCELLED
            ev.save()
            Notification.objects.create(user=ev.organizer.user, title="Event cancelled", body=f"Your cancellation request for {ev.title} was approved.")
            for order in ev.orders.filter(status="paid").exclude(user=None):
                Notification.objects.create(user=order.user, title="Event cancelled", body=f"{ev.title} has been cancelled by the organizer.")
        self.message_user(request, "Selected requests approved.", messages.SUCCESS)

    @admin.action(description="Reject")
    def reject(self, request, queryset):
        queryset.update(status="rejected")


@admin.register(NewsletterSubscriber)
class NewsletterAdmin(admin.ModelAdmin):
    list_display = ("email", "created_at")
    search_fields = ("email",)


@admin.register(PartnerRequest)
class PartnerRequestAdmin(admin.ModelAdmin):
    list_display = ("name", "kind", "email", "phone", "created_at")
    list_filter = ("kind",)
    search_fields = ("name", "email")
