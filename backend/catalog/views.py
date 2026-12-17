import datetime as dt

from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from . import services
from .models import (
    CancellationRequest, Category, City, Discount, Event, EventReport, FormQuestion, GuideQuestion, Interest,
    NewsletterSubscriber, Organizer, OrganizerQuery, PartnerRequest, Section, SubCategory,
)
from .serializers import (
    CategorySerializer, CitySerializer, EventCardSerializer, EventDetailSerializer, FormQuestionSerializer,
    GuideQuestionSerializer, OrganizerPublicSerializer, PublicDiscountSerializer, SubCategorySerializer,
)


def _city(request):
    slug = request.query_params.get("city")
    if not slug:
        return None
    return City.objects.filter(Q(slug=slug) | Q(name__iexact=slug)).first()


def _csv(request, key):
    raw = request.query_params.get(key, "")
    return [v for v in raw.split(",") if v]


@api_view(["GET"])
def meta(request):
    return Response({
        "cities": CitySerializer(City.objects.all(), many=True).data,
        "categories": CategorySerializer(Category.objects.prefetch_related("subcategories__types"), many=True).data,
        "sections": [{"value": v, "label": l} for v, l in Section.choices],
        "subcategories": SubCategorySerializer(SubCategory.objects.select_related("category"), many=True).data,
        "languages": sorted({
            l.strip() for ls in Event.objects.exclude(languages="").values_list("languages", flat=True)
            for l in ls.split(",") if l.strip()
        }),
        "cancellation_reasons": CancellationRequest.REASONS,
        "event_languages": EVENT_LANGUAGES,
        "artist_roles": ARTIST_ROLES,
        "guide_questions": GuideQuestionSerializer(
            GuideQuestion.objects.filter(is_active=True).prefetch_related("options"), many=True,
        ).data,
        "form_questions": FormQuestionSerializer(FormQuestion.objects.filter(is_active=True), many=True).data,
    })


EVENT_LANGUAGES = [
    "Bengali", "Hindi", "English", "Urdu", "Tamil", "Telugu", "Marathi", "Gujarati", "Bhojpuri", "Kannada", "Maithili",
    "Malayalam", "Odia", "Punjabi", "Nepali", "Assamese", "Sanskrit", "Regional", "Multilingual",
]
ARTIST_ROLES = [
    "Actor", "Artist", "Athlete", "Author", "Band", "Choreographer", "Coach", "Comedian", "Director", "DJ",
    "Elocutionist", "Exhibitor", "Expert", "Filmmaker", "Guest", "Guide", "Instructor", "Mentor", "Musician",
    "Performer", "Poet", "RJ", "Singer", "Speaker", "Trainer", "Writer",
]


@api_view(["GET"])
def event_list(request):
    qs = services.public_events()
    city = _city(request)
    if city:
        qs = qs.filter(city=city)
    section = request.query_params.get("section")
    if section:
        qs = qs.filter(subcategory__section=section)
    subs = _csv(request, "subcategory")
    if subs:
        qs = qs.filter(subcategory__slug__in=subs)
    cat = request.query_params.get("category")
    if cat:
        qs = qs.filter(category__slug=cat)
    langs = _csv(request, "language")
    if langs:
        q = Q()
        for l in langs:
            q |= Q(languages__icontains=l)
        qs = qs.filter(q)
    term = request.query_params.get("q", "").strip()
    if term:
        qs = qs.filter(
            Q(title__icontains=term) | Q(venue_name__icontains=term) | Q(artists__name__icontains=term)
            | Q(subcategory__name__icontains=term) | Q(event_type__icontains=term) | Q(organizer__name__icontains=term)
        ).distinct()
    org = request.query_params.get("organizer")
    if org:
        qs = qs.filter(Q(organizer__slug=org) | Q(organizer__id=org if org.isdigit() else 0))

    date_key = request.query_params.get("date") or request.query_params.get("tab")
    start = request.query_params.get("from")
    end = request.query_params.get("to")
    try:
        start = dt.date.fromisoformat(start) if start else None
        end = dt.date.fromisoformat(end) if end else None
    except ValueError:
        start = end = None
    qs = services.apply_date_filter(qs, date_key, start, end)
    qs = services.apply_price_filter(qs, _csv(request, "price"))
    qs = services.apply_more_filter(qs, _csv(request, "more"))

    tab = request.query_params.get("tab")
    if tab == "foryou" and request.user.is_authenticated:
        liked = [s for s in Interest.objects.filter(user=request.user).values_list("event__subcategory", flat=True) if s]
        if liked:
            qs = qs.filter(Q(subcategory__in=liked) | Q(is_promoted=True))

    exclude = request.query_params.get("exclude")
    if exclude:
        qs = qs.exclude(slug=exclude)
    qs = qs.order_by("-is_promoted", "first_date", "id").distinct()
    limit = request.query_params.get("limit")
    if limit and limit.isdigit():
        qs = qs[: int(limit)]
    ctx = {"request": request, "trending": services.trending_ids(city)}
    return Response(EventCardSerializer(qs, many=True, context=ctx).data)


@api_view(["GET"])
def featured(request):
    """Hero 'LIVE EVENT' for the home page (first featured or soonest event in city)."""
    qs = services.public_events()
    city = _city(request)
    if city:
        qs = qs.filter(city=city)
    ev = qs.filter(is_featured=True).order_by("first_date").first() or qs.order_by("first_date").first()
    if not ev:
        return Response(None)
    return Response(EventDetailSerializer(ev, context={"request": request}).data)


@api_view(["GET"])
def event_detail(request, slug):
    ev = get_object_or_404(Event.objects.select_related("organizer", "city", "category", "subcategory"), slug=slug)
    is_owner = request.user.is_authenticated and hasattr(request.user, "organizer") and ev.organizer_id == request.user.organizer.id
    if ev.status not in (Event.Status.LIVE, Event.Status.COMPLETED) and not (is_owner or request.user.is_staff):
        return Response({"detail": "Event not found."}, status=404)
    if request.query_params.get("track") != "0" and not is_owner and request.query_params.get("preview") != "1":
        Event.objects.filter(pk=ev.pk).update(views=F("views") + 1)
    ctx = {"request": request, "trending": services.trending_ids(ev.city)}
    return Response(EventDetailSerializer(ev, context=ctx).data)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def toggle_interest(request, slug):
    ev = get_object_or_404(Event, slug=slug)
    obj, created = Interest.objects.get_or_create(user=request.user, event=ev)
    if not created:
        obj.delete()
    data = EventDetailSerializer(ev, context={"request": request}).data
    return Response({"is_interested": created, "interest_count": data["interest_count"], "interest_label": data["interest_label"]})


@api_view(["POST"])
def report_event(request, slug):
    ev = get_object_or_404(Event, slug=slug)
    reason = (request.data.get("reason") or "").strip()
    if not reason:
        return Response({"detail": "Select a reason."}, status=400)
    EventReport.objects.create(
        event=ev, user=request.user if request.user.is_authenticated else None,
        reason=reason[:120], details=request.data.get("details", ""),
    )
    return Response({"ok": True, "detail": "Thanks, our team will review this event."})


@api_view(["POST"])
def contact_organizer(request, slug):
    ev = get_object_or_404(Event, slug=slug)
    name = (request.data.get("name") or "").strip()
    email = (request.data.get("email") or "").strip()
    message = (request.data.get("message") or "").strip()
    if not (name and email and message):
        return Response({"detail": "Name, email and message are required."}, status=400)
    query = OrganizerQuery.objects.create(
        event=ev, user=request.user if request.user.is_authenticated else None,
        name=name, email=email, phone=request.data.get("phone", ""), message=message,
    )
    from config import notify

    # Goes to the event's contact email when given, else the organizer's registered email.
    notify.contact_query(query)
    from orders.models import Notification

    Notification.objects.create(
        user=ev.organizer.user, title=f"New query for {ev.title}", body=message[:280],
        link=f"/organizer/events/{ev.id}",
    )
    return Response({
        "ok": True,
        "title": "Your query has been submitted successfully!",
        "detail": "Thank you for contacting the event organizer. Your query has been shared with the organizer. "
                  "They may contact you using your provided details.",
    })


@api_view(["GET"])
def organizers(request):
    qs = Organizer.objects.annotate(
        live_count=Count("events", filter=Q(events__status=Event.Status.LIVE))
    ).filter(Q(is_featured=True) | Q(live_count__gt=0)).order_by("-is_featured", "-live_count", "name")[:8]
    return Response(OrganizerPublicSerializer(qs, many=True, context={"request": request}).data)


@api_view(["GET"])
def organizer_detail(request, slug):
    org = get_object_or_404(Organizer, slug=slug)
    events = services.public_events().filter(organizer=org).order_by("first_date")
    return Response({
        "organizer": OrganizerPublicSerializer(org, context={"request": request}).data,
        "events": EventCardSerializer(events, many=True, context={"request": request}).data,
    })


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def wishlist(request):
    events = Event.objects.filter(interests__user=request.user).select_related("city", "category", "subcategory")
    return Response(EventCardSerializer(events, many=True, context={"request": request}).data)


@api_view(["GET"])
def coupons(request):
    now = timezone.now()
    qs = Discount.objects.filter(
        is_active=True, is_public=True, event__status=Event.Status.LIVE, loyalty_event__isnull=True,
    ).filter(Q(valid_till__isnull=True) | Q(valid_till__gte=now)).select_related("event")
    slug = request.query_params.get("event")
    if slug:
        qs = qs.filter(event__slug=slug)
    city = _city(request)
    if city:
        qs = qs.filter(event__city=city)
    return Response(PublicDiscountSerializer(qs, many=True).data)


@api_view(["POST"])
def newsletter(request):
    email = (request.data.get("email") or "").strip().lower()
    if "@" not in email:
        return Response({"detail": "Enter a valid email."}, status=400)
    NewsletterSubscriber.objects.get_or_create(email=email)
    return Response({"ok": True, "detail": "You're subscribed! Watch your inbox for upcoming events."})


@api_view(["POST"])
def partner(request):
    name = (request.data.get("name") or "").strip()
    email = (request.data.get("email") or "").strip()
    if not name or "@" not in email:
        return Response({"detail": "Name and a valid email are required."}, status=400)
    kind = request.data.get("kind", "partner")
    PartnerRequest.objects.create(
        kind=kind if kind in dict(PartnerRequest.KINDS) else "partner", name=name, email=email,
        phone=request.data.get("phone", ""), message=request.data.get("message", ""),
    )
    return Response({"ok": True, "detail": "Thanks! Our partnerships team will reach out shortly."})
