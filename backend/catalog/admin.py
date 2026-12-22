from django.conf import settings
from django.contrib import admin, messages
from django.utils import timezone
from django.utils.html import format_html

from config.utils import file_url
from orders.models import Notification

from .models import (
    Artist, CancellationRequest, Category, City, Discount, Event, EventReport, EventSlot, EventType, FormQuestion,
    GuideOption, GuideQuestion, Interest, NewsletterSubscriber, Organizer, OrganizerQuery, PartnerRequest, SeatMapTemplate,
    SubCategory, TicketType,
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


class EventTypeInline(admin.TabularInline):
    model = EventType
    extra = 1


@admin.register(SubCategory)
class SubCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "section", "category", "type_names", "sort_order")
    list_filter = ("section", "category")
    search_fields = ("name",)
    inlines = [EventTypeInline]

    @admin.display(description="Event types")
    def type_names(self, obj):
        return ", ".join(obj.types.values_list("name", flat=True)) or "—"


@admin.register(EventType)
class EventTypeAdmin(admin.ModelAdmin):
    list_display = ("name", "subcategory", "sort_order")
    list_filter = ("subcategory__category", "subcategory")
    search_fields = ("name", "subcategory__name")


class GuideOptionInline(admin.TabularInline):
    model = GuideOption
    extra = 2


@admin.register(GuideQuestion)
class GuideQuestionAdmin(admin.ModelAdmin):
    list_display = ("text", "category", "subcategory", "event_type", "option_labels", "sort_order", "is_active")
    list_filter = ("is_active", "category", "subcategory")
    list_editable = ("sort_order", "is_active")
    search_fields = ("text",)
    inlines = [GuideOptionInline]
    fieldsets = ((None, {
        "fields": ("text", "category", "subcategory", "event_type", "sort_order", "is_active"),
        "description": "Leave category / sub-category / type empty to ask this for every event. Two options show as Yes/No "
                       "buttons to organizers, more than two as a drop-down. Buyers see the chosen option's description in "
                       "the event's Terms & Conditions.",
    }),)

    @admin.display(description="Options")
    def option_labels(self, obj):
        return " / ".join(obj.options.values_list("label", flat=True))


@admin.register(FormQuestion)
class FormQuestionAdmin(admin.ModelAdmin):
    list_display = ("label", "field_type", "category", "subcategory", "event_type", "sort_order", "is_active")
    list_filter = ("field_type", "is_active", "category")
    list_editable = ("sort_order", "is_active")
    search_fields = ("label",)


@admin.register(Organizer)
class OrganizerAdmin(admin.ModelAdmin):
    list_display = ("logo_preview", "name", "user", "kyc_status", "kyc_submitted_at", "kyc_valid_until", "is_featured", "event_total", "created_at")
    list_display_links = ("logo_preview", "name")
    list_filter = ("kyc_status", "is_featured")
    list_editable = ("is_featured",)
    search_fields = ("name", "user__phone", "user__email", "pan_number", "gst_number", "contact_email")
    readonly_fields = (
        "created_at", "verified_email", "verified_mobile", "pan_document_link", "cheque_document_link", "signature_preview",
        "agreement_signed_at", "agreement_ip", "agreement_pdf_link", "kyc_submitted_at", "kyc_approved_at", "kyc_valid_until",
        "kyc_state",
    )
    actions = ["approve_kyc", "resend_kyc", "reject_kyc"]
    fieldsets = (
        (None, {"fields": ("user", "name", "slug", "logo", "logo_url", "about", "is_featured")}),
        ("Location & links", {"fields": ("country", "address", "state", "city", "website", "facebook", "twitter", "linkedin", "instagram")}),
        ("KYC status", {
            "fields": ("kyc_state", "kyc_status", "kyc_note", "kyc_step", "kyc_submitted_at", "kyc_approved_at", "kyc_valid_until"),
            "description": "Use the actions in the organizer list (Approve / Resend for changes / Reject) so the organizer is emailed. "
                           "Write the reason in 'KYC note' before resending or rejecting.",
        }),
        ("Organisation / PAN / GST", {"fields": ("is_individual", "pan_number", "gst_number", "gst_declaration")}),
        ("Contact person", {"fields": ("contact_name", "contact_email", "contact_email_verified", "verified_email", "contact_phone", "verified_mobile")}),
        ("Bank details", {"fields": ("bank_account_name", "bank_account_type", "bank_name", "bank_account_number", "bank_ifsc")}),
        ("Documents & agreement", {"fields": (
            "pan_document", "pan_document_link", "cheque_document", "cheque_document_link", "signature_preview",
            "agreement_signed_at", "agreement_ip", "agreement_pdf_link",
        )}),
        ("Meta", {"fields": ("created_at",)}),
    )

    @admin.display(description="")
    def logo_preview(self, obj):
        return thumb(file_url(None, obj.logo, obj.logo_url), 36, True)

    @admin.display(description="Events")
    def event_total(self, obj):
        return obj.events.count()

    @admin.display(description="Profile")
    def kyc_state(self, obj):
        if obj.kyc_active:
            return format_html('<b style="color:#15803d">Active</b> until {}', timezone.localtime(obj.kyc_valid_until).strftime("%d %b %Y"))
        if obj.kyc_status == Organizer.KYC.APPROVED and obj.kyc_expired:
            return format_html('<b style="color:#b91c1c">Expired</b> – needs renewal / re-approval')
        return obj.get_kyc_status_display()

    @admin.display(description="Verified email")
    def verified_email(self, obj):
        return f"{obj.contact_email} ✓" if obj.contact_email_verified else (obj.contact_email or "—") + " (not verified)"

    @admin.display(description="Verified mobile")
    def verified_mobile(self, obj):
        u = obj.user
        return f"{u.phone} ✓" if u and u.phone and u.phone_verified else (obj.contact_phone or "—")

    def _link(self, f, label):
        url = file_url(None, f)
        return format_html('<a href="{}" target="_blank" rel="noopener">{}</a>', url, label) if url else "—"

    @admin.display(description="Uploaded PAN card")
    def pan_document_link(self, obj):
        return self._link(obj.pan_document, "Open PAN card")

    @admin.display(description="Cancelled cheque / passbook")
    def cheque_document_link(self, obj):
        return self._link(obj.cheque_document, "Open cheque / passbook")

    @admin.display(description="Signed agreement PDF")
    def agreement_pdf_link(self, obj):
        return self._link(obj.agreement_pdf, "Download signed agreement")

    @admin.display(description="Signature")
    def signature_preview(self, obj):
        if not obj.signature:
            return "—"
        return format_html('<img src="{}" style="max-height:80px;border:1px solid #ddd;background:#fff;padding:4px"/>', obj.signature)

    @admin.action(description="Approve KYC (activate profile for 11 months, email agreement)")
    def approve_kyc(self, request, queryset):
        from config import notify

        n = 0
        for org in queryset:
            if not org.agreement_pdf and org.signature:
                from django.core.files.base import ContentFile

                from portal.agreement import agreement_pdf

                org.agreement_pdf.save(f"agreement-{org.pk}.pdf", ContentFile(agreement_pdf(org)), save=False)
            org.approve_kyc()
            org.save()
            Notification.objects.create(
                user=org.user, title="KYC approved",
                body=f"Your organizer profile is active until {timezone.localtime(org.kyc_valid_until):%d %b %Y}.",
                link="/organizer",
            )
            notify.kyc_approved(org)
            n += 1
        self.message_user(request, f"Approved KYC for {n} organizer(s).", messages.SUCCESS)

    @admin.action(description="Resend KYC to organizer for changes")
    def resend_kyc(self, request, queryset):
        from config import notify

        for org in queryset:
            org.kyc_status = Organizer.KYC.RESUBMIT
            org.kyc_step = 1
            org.save()
            Notification.objects.create(user=org.user, title="KYC needs changes", body=org.kyc_note or "Please review your KYC details and submit again.", link="/organizer/kyc")
            notify.kyc_returned(org)
        self.message_user(request, f"Sent KYC back to {queryset.count()} organizer(s).", messages.WARNING)

    @admin.action(description="Reject KYC for selected organizers")
    def reject_kyc(self, request, queryset):
        from config import notify

        for org in queryset:
            org.kyc_status = Organizer.KYC.REJECTED
            org.kyc_step = 1
            org.save()
            Notification.objects.create(user=org.user, title="KYC rejected", body=org.kyc_note or "Please review your KYC details and submit again.", link="/organizer/kyc")
            notify.kyc_returned(org, rejected=True)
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
    fields = ("slot", "name", "price", "quantity", "sale_start", "sale_end", "eb_price", "eb_quantity", "eb_start", "eb_end", "is_paused", "sold_display")

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        if db_field.name == "slot":
            obj_id = request.resolver_match.kwargs.get("object_id") if request.resolver_match else None
            kwargs["queryset"] = EventSlot.objects.filter(event_id=obj_id) if obj_id else EventSlot.objects.none()
        return super().formfield_for_foreignkey(db_field, request, **kwargs)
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
    list_display = ("banner_preview", "title", "organizer", "city", "subcategory", "first_date", "status", "is_promoted", "is_featured", "sold_display", "views", "public_page")
    list_display_links = ("banner_preview", "title")
    list_filter = ("status", "is_promoted", "is_featured", "city", "category", "subcategory__section", "setting", "is_free", "package")
    list_editable = ("is_promoted", "is_featured")
    search_fields = ("title", "venue_name", "organizer__name", "slug")
    autocomplete_fields = () if settings.BROWSER_RUNTIME else ("organizer", "artists")
    filter_horizontal = ("artists",) if settings.BROWSER_RUNTIME else ()
    readonly_fields = ("views", "created_at", "updated_at", "submitted_at", "published_at", "guide_display", "pending_display", "changes_submitted_at", "public_page")
    inlines = [SlotInline, TicketTypeInline, DiscountInline]
    actions = ["approve", "reject", "approve_changes", "discard_changes", "mark_completed", "promote", "unpromote"]
    date_hierarchy = "created_at"
    fieldsets = (
        (None, {"fields": ("organizer", "title", "slug", "public_page", "status", "rejection_reason", "is_promoted", "is_featured", "is_paused"),
                "description": "Write the reason in 'Rejection reason' before using the Reject action – it is emailed to the organizer."}),
        ("Changes awaiting approval (live event)", {"fields": ("pending_display", "changes_submitted_at"),
                                                    "description": "Use the action 'Approve pending changes' to publish them."}),
        ("Content", {"fields": ("description", "terms", "category", "subcategory", "event_type", "event_format", "hashtags", "languages", "artists")}),
        ("Media", {"fields": ("banner", "banner_url", "thumbnail", "thumbnail_url", "seat_mode", "seat_map", "seat_map_layout")}),
        ("Date & venue", {"fields": ("schedule_type", "repeat_mode", "venue_name", "address", "city", "pincode", "map_link", "latitude", "longitude", "setting")}),
        ("Features", {"fields": ("duration_minutes", "min_age", "guide_answers", "guide_display", "dress_code", "is_free", "package", "package_payment", "goal_seats", "attendee_form")}),
        ("Contact", {"fields": ("contact_name", "contact_email", "contact_phone")}),
        ("Stats", {"fields": ("views", "created_at", "updated_at", "submitted_at", "published_at")}),
    )

    @admin.display(description="Public page")
    def public_page(self, obj):
        # A plain site link: the admin shell opens it as a page of the site (not inside the admin).
        return format_html('<a href="/event/{}" class="sih-site-link">Open event page</a>', obj.slug) if obj.slug else "—"

    @admin.display(description="Event guide")
    def guide_display(self, obj):
        items = obj.guide_items()
        if not items:
            return "—"
        return format_html("<br>".join("{}: <b>{}</b>" for _ in items), *[x for q, o in items for x in (q.text, o.label)])

    @admin.display(description="Pending changes")
    def pending_display(self, obj):
        pc = obj.pending_changes or {}
        if not pc:
            return "—"
        rows = []
        for k, v in pc.items():
            if k == "artists":
                v = ", ".join(Artist.objects.filter(id__in=v or []).values_list("name", flat=True))
            rows.append((k.replace("_", " ").title(), str(v)[:300]))
        return format_html("<br>".join("<b>{}</b>: {}" for _ in rows), *[x for r in rows for x in r])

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
        from config import notify

        n = 0
        for ev in queryset.exclude(status=Event.Status.LIVE):
            ev.status = Event.Status.LIVE
            ev.rejection_reason = ""
            ev.save()
            self._notify(ev, "Event approved", f"{ev.title} is now live.")
            notify.event_live(ev)
            n += 1
        self.message_user(request, f"Published {n} event(s).", messages.SUCCESS)

    @admin.action(description="Reject (emails the rejection reason)")
    def reject(self, request, queryset):
        from config import notify

        for ev in queryset:
            ev.status = Event.Status.REJECTED
            ev.save()
            self._notify(ev, "Event rejected", ev.rejection_reason or "Please review the event details and resubmit.")
            notify.event_rejected(ev)
        self.message_user(request, f"Rejected {queryset.count()} event(s).", messages.WARNING)

    @admin.action(description="Approve pending changes (live event)")
    def approve_changes(self, request, queryset):
        n = 0
        for ev in queryset.exclude(pending_changes={}):
            apply_pending_changes(ev)
            self._notify(ev, "Changes approved", f"Your changes to {ev.title} are now live.")
            n += 1
        self.message_user(request, f"Applied changes to {n} event(s).", messages.SUCCESS)

    @admin.action(description="Discard pending changes")
    def discard_changes(self, request, queryset):
        for ev in queryset.exclude(pending_changes={}):
            ev.pending_changes = {}
            ev.changes_submitted_at = None
            ev.save(update_fields=["pending_changes", "changes_submitted_at", "updated_at"])
            self._notify(ev, "Changes not approved", f"Your requested changes to {ev.title} were not approved.")
        self.message_user(request, "Pending changes discarded.", messages.WARNING)

    @admin.action(description="Mark completed")
    def mark_completed(self, request, queryset):
        queryset.update(status=Event.Status.COMPLETED)

    @admin.action(description="Mark promoted")
    def promote(self, request, queryset):
        queryset.update(is_promoted=True)

    @admin.action(description="Remove promoted")
    def unpromote(self, request, queryset):
        queryset.update(is_promoted=False)


def apply_pending_changes(ev):
    """Publish an organizer's queued edits to a live event."""
    pc = dict(ev.pending_changes or {})
    artists = pc.pop("artists", None)
    for field in ("banner", "thumbnail"):
        path = pc.pop(field, None)
        if path:
            getattr(ev, field).name = path
            setattr(ev, f"{field}_url", "")
    for k, v in pc.items():
        if k in Event.LIVE_EDITABLE:
            setattr(ev, k, v)
    ev.pending_changes = {}
    ev.changes_submitted_at = None
    ev.save()
    if artists is not None:
        ev.artists.set(Artist.objects.filter(id__in=artists))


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
    list_display = ("request_id", "event", "reason", "status", "created_at", "decided_at")
    list_filter = ("status", "reason")
    search_fields = ("event__title", "reason", "description")
    readonly_fields = ("request_id", "event", "reason", "description", "attachment", "status", "created_at", "decided_at")
    fields = ("request_id", "event", "reason", "description", "attachment", "status", "admin_note", "created_at", "decided_at")
    actions = ["approve", "reject"]

    @admin.display(description="Request ID")
    def request_id(self, obj):
        return obj.request_id

    @admin.action(description="Approve – cancel the event and notify attendees")
    def approve(self, request, queryset):
        from config import notify

        n = 0
        for r in queryset.filter(status="pending").select_related("event", "event__organizer"):
            r.status = "approved"
            r.decided_at = timezone.now()
            r.save()
            ev = r.event
            ev.status = Event.Status.CANCELLED
            ev.save()
            Notification.objects.create(
                user=ev.organizer.user, title="Cancellation approved",
                body=f"Request {r.request_id}: {ev.title} has been cancelled. Attendees will be notified and refunds initiated.",
                link=f"/organizer/events/{ev.id}/settings",
            )
            for order in ev.orders.filter(status="paid").exclude(user=None):
                Notification.objects.create(user=order.user, title="Event cancelled", body=f"{ev.title} has been cancelled by the organizer. Your refund will be processed.")
            notify.event_cancelled_to_buyers(ev)
            notify.cancellation_decided(r)
            n += 1
        self.message_user(request, f"{n} request(s) approved.", messages.SUCCESS)

    @admin.action(description="Reject (fill “rejection reason / note” first)")
    def reject(self, request, queryset):
        from config import notify

        n = 0
        for r in queryset.filter(status="pending").select_related("event", "event__organizer"):
            r.status = "rejected"
            r.decided_at = timezone.now()
            r.save()
            Notification.objects.create(
                user=r.event.organizer.user, title="Cancellation rejected",
                body=f"Request {r.request_id} for {r.event.title} was rejected. {r.admin_note}".strip(),
                link=f"/organizer/events/{r.event_id}/settings",
            )
            notify.cancellation_decided(r)
            n += 1
        self.message_user(request, f"{n} request(s) rejected.", messages.WARNING)


@admin.register(NewsletterSubscriber)
class NewsletterAdmin(admin.ModelAdmin):
    list_display = ("email", "created_at")
    search_fields = ("email",)


@admin.register(PartnerRequest)
class PartnerRequestAdmin(admin.ModelAdmin):
    list_display = ("name", "kind", "email", "phone", "created_at")
    list_filter = ("kind",)
    search_fields = ("name", "email")


@admin.register(SeatMapTemplate)
class SeatMapTemplateAdmin(admin.ModelAdmin):
    list_display = ("name", "venue_name", "city", "seats", "is_active", "sort_order")
    list_editable = ("is_active", "sort_order")
    list_filter = ("is_active", "city")
    search_fields = ("name", "venue_name")
    fields = ("name", "venue_name", "city", "layout", "is_active", "sort_order")

    @admin.display(description="Seats")
    def seats(self, obj):
        return obj.seat_count()
