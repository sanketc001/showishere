import json
import logging
import re
import urllib.parse
import urllib.request

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from catalog.models import Organizer

from .models import OTP, User
from .serializers import ProfileUpdateSerializer, UserSerializer

log = logging.getLogger(__name__)

PHONE_RE = re.compile(r"^\+?\d{10,13}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize(channel, target):
    target = (target or "").strip()
    if channel == "email":
        target = target.lower()
        return target if EMAIL_RE.match(target) else None
    digits = re.sub(r"[^\d+]", "", target)
    if digits.startswith("+91"):
        digits = digits[3:]
    digits = digits.lstrip("+")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    return digits if PHONE_RE.match(digits) else None


def tokens_for(user, request, **extra):
    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])
    refresh = RefreshToken.for_user(user)
    data = {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "user": UserSerializer(user, context={"request": request}).data,
    }
    data.update(extra)
    return data


def deliver_otp(channel, target, otp):
    if channel == "email":
        try:
            send_mail(
                "Your ShowIsHere verification code",
                f"Your one-time password is {otp.code}. It is valid for 1 minute.",
                settings.DEFAULT_FROM_EMAIL,
                [target],
                fail_silently=True,
            )
        except Exception:  # pragma: no cover - mail backend issues should not block login
            log.exception("OTP mail failed")
    else:
        log.info("OTP for %s: %s", target, otp.code)


@api_view(["POST"])
def send_otp(request):
    channel = request.data.get("channel", "phone")
    purpose = request.data.get("purpose", "login")
    if channel not in ("email", "phone") or purpose not in ("login", "verify", "reset"):
        return Response({"detail": "Invalid request."}, status=400)
    target = normalize(channel, request.data.get("target"))
    if not target:
        return Response({"detail": f"Enter a valid {'email address' if channel == 'email' else 'mobile number'}."}, status=400)
    if purpose == "reset":
        user = User.objects.filter(phone=target).first() if channel == "phone" else User.objects.filter(email__iexact=target).first()
        if not user:
            return Response({"detail": "No account found for this number."}, status=404)
    if purpose == "verify":
        exists = User.objects.filter(**({"email__iexact": target} if channel == "email" else {"phone": target}))
        if request.user.is_authenticated:
            exists = exists.exclude(pk=request.user.pk)
        if exists.exists():
            return Response({"detail": "This contact is already linked to another account."}, status=400)
    locked = OTP.locked_for(target, purpose)
    if locked:
        return Response({
            "detail": f"OTP can be sent only {OTP.MAX_SENDS} times. Try again in {-(-locked // 60)} min.", "locked_for": locked,
        }, status=429)
    otp = OTP.issue(target, purpose)
    deliver_otp(channel, target, otp)
    data = {"sent": True, "target": target, "resend_in": OTP.RESEND_AFTER, "valid_for": int(OTP.VALID_FOR.total_seconds())}
    if settings.OTP_DEMO_MODE:
        data["demo_otp"] = otp.code
    return Response(data)


@api_view(["POST"])
def verify_otp(request):
    channel = request.data.get("channel", "phone")
    target = normalize(channel, request.data.get("target"))
    code = request.data.get("code", "")
    if not target:
        return Response({"detail": "Invalid or expired OTP."}, status=400)
    ok, err = OTP.validate_code(target, code, "login")
    if not ok:
        return Response({"detail": err}, status=400)
    user, created = User.objects.get_or_create_for_target(channel, target)
    if created:
        user.signup_channel = channel
    if channel == "email":
        user.email_verified = True
    else:
        user.phone_verified = True
    user.save()
    org_new = False
    if request.data.get("as_organizer"):
        org, org_new = Organizer.objects.get_or_create(user=user)
        if org_new and channel == "phone":
            org.contact_phone = target
            org.save()
    return Response(tokens_for(user, request, is_new=created, organizer_new=org_new))


@api_view(["POST"])
def password_login(request):
    phone = normalize("phone", request.data.get("phone"))
    password = request.data.get("password", "")
    user = User.objects.filter(phone=phone).first() if phone else None
    if not user or not user.has_usable_password() or not user.check_password(password):
        return Response({"detail": "Incorrect mobile number or password."}, status=400)
    Organizer.objects.get_or_create(user=user)
    return Response(tokens_for(user, request))


@api_view(["POST"])
def password_reset(request):
    phone = normalize("phone", request.data.get("phone"))
    code = request.data.get("code", "")
    password = request.data.get("password", "")
    user = User.objects.filter(phone=phone).first() if phone else None
    if not user:
        return Response({"detail": "No account found for this number."}, status=404)
    if request.data.get("check_only"):
        ok, err = OTP.validate_code(phone, code, "reset", consume=False)
        if not ok:
            return Response({"detail": err}, status=400)
        return Response({"ok": True})
    ok, err = OTP.validate_code(phone, code, "reset")
    if not ok:
        return Response({"detail": err}, status=400)
    try:
        validate_password(password, user)
    except ValidationError as e:
        return Response({"detail": " ".join(e.messages)}, status=400)
    user.set_password(password)
    user.save()
    return Response({"ok": True, "detail": "Password Changed Successfully!"})


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def set_password(request):
    password = request.data.get("password", "")
    try:
        validate_password(password, request.user)
    except ValidationError as e:
        return Response({"detail": " ".join(e.messages)}, status=400)
    request.user.set_password(password)
    request.user.save()
    return Response({"ok": True})


@api_view(["POST"])
def google_login(request):
    if not settings.GOOGLE_CLIENT_ID:
        return Response({"detail": "Google sign-in is not configured."}, status=400)
    credential = request.data.get("credential", "")
    try:
        url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": credential})
        with urllib.request.urlopen(url, timeout=8) as resp:
            info = json.loads(resp.read())
    except Exception:
        return Response({"detail": "Could not verify Google account."}, status=400)
    if info.get("aud") != settings.GOOGLE_CLIENT_ID or not info.get("email"):
        return Response({"detail": "Could not verify Google account."}, status=400)
    user, created = User.objects.get_or_create_for_target("email", info["email"].lower())
    if created:
        user.signup_channel = "google"
        user.full_name = info.get("name", "")
    user.email_verified = True
    user.save()
    return Response(tokens_for(user, request, is_new=created))


@api_view(["GET", "PATCH"])
@permission_classes([permissions.IsAuthenticated])
def me(request):
    if request.method == "PATCH":
        ser = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
    return Response(UserSerializer(request.user, context={"request": request}).data)


@api_view(["POST", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
@parser_classes([MultiPartParser, FormParser])
def avatar(request):
    user = request.user
    if request.method == "DELETE":
        user.avatar = None
    else:
        f = request.FILES.get("avatar")
        if not f:
            return Response({"detail": "Choose an image."}, status=400)
        if f.size > 5 * 1024 * 1024:
            return Response({"detail": "Image must be under 5 MB."}, status=400)
        user.avatar = f
    user.save()
    return Response(UserSerializer(user, context={"request": request}).data)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def verify_contact(request):
    """Attach a new email / mobile to the signed-in account after OTP check."""
    channel = request.data.get("channel")
    target = normalize(channel, request.data.get("target"))
    if channel not in ("email", "phone") or not target:
        return Response({"detail": "Invalid contact."}, status=400)
    ok, err = OTP.validate_code(target, request.data.get("code", ""), "verify")
    if not ok:
        return Response({"detail": err}, status=400)
    user = request.user
    if channel == "email":
        user.email, user.email_verified = target, True
    else:
        user.phone, user.phone_verified = target, True
    user.save()
    return Response(UserSerializer(user, context={"request": request}).data)


@api_view(["GET", "POST"])
@permission_classes([permissions.IsAuthenticated])
def notifications(request):
    qs = request.user.notifications.all()
    if request.method == "POST":
        qs.update(is_read=True)
    data = [
        {"id": n.id, "title": n.title, "body": n.body, "link": n.link, "is_read": n.is_read, "created_at": n.created_at}
        for n in qs[:30]
    ]
    return Response(data, status=status.HTTP_200_OK)
