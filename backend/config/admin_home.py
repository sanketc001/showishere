"""'Waiting for approval' panel on the admin home page.

Organizer KYC, submitted events, edits to live events and cancellation requests all wait for
the admin; the panel lists them with a link to each so nothing has to be hunted for in the lists.
"""
from django.urls import reverse


def approvals():
    from catalog.models import CancellationRequest, Event, Organizer

    def rows(qs, label, url_name, when):
        return [{"label": label(o), "url": reverse(url_name, args=[o.pk]), "when": when(o)} for o in qs[:10]]

    kyc = Organizer.objects.filter(kyc_status=Organizer.KYC.PENDING).order_by("kyc_submitted_at")
    events = Event.objects.filter(status=Event.Status.PENDING).select_related("organizer").order_by("submitted_at")
    changes = Event.objects.filter(status=Event.Status.LIVE).exclude(pending_changes={}).select_related("organizer").order_by("changes_submitted_at")
    cancels = CancellationRequest.objects.filter(status="pending").select_related("event").order_by("created_at")
    groups = [
        {
            "title": "Organizer KYC", "count": kyc.count(), "list_url": reverse("admin:catalog_organizer_changelist") + "?kyc_status__exact=pending",
            "hint": "Open the organizer, check the documents, then use the Approve / Resend / Reject action in the list.",
            "items": rows(kyc, lambda o: o.name or f"Organizer #{o.pk}", "admin:catalog_organizer_change", lambda o: o.kyc_submitted_at),
        },
        {
            "title": "New events", "count": events.count(), "list_url": reverse("admin:catalog_event_changelist") + "?status__exact=pending",
            "hint": "Tick the event in the list and run “Approve & publish (Live)” or “Reject”.",
            "items": rows(events, lambda e: f"{e.title} – {e.organizer}", "admin:catalog_event_change", lambda e: e.submitted_at),
        },
        {
            "title": "Changes to live events", "count": changes.count(), "list_url": reverse("admin:catalog_event_changelist") + "?status__exact=live",
            "hint": "Run “Approve pending changes” or “Discard pending changes” on the event.",
            "items": rows(changes, lambda e: f"{e.title} – {e.organizer}", "admin:catalog_event_change", lambda e: e.changes_submitted_at),
        },
        {
            "title": "Cancellation requests", "count": cancels.count(), "list_url": reverse("admin:catalog_cancellationrequest_changelist") + "?status__exact=pending",
            "hint": "Approve to cancel the event and notify attendees, or reject with a note.",
            "items": rows(cancels, lambda r: f"{r.request_id} – {r.event}", "admin:catalog_cancellationrequest_change", lambda r: r.created_at),
        },
    ]
    return {"groups": groups, "total": sum(g["count"] for g in groups)}


def install(site):
    site.index_template = "admin/sih_index.html"
    original = site.index

    def index(request, extra_context=None):
        ctx = dict(extra_context or {})
        if request.user.is_active and request.user.is_staff:
            ctx["approvals"] = approvals()
        return original(request, ctx)

    site.index = index
