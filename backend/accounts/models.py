import random
import uuid
from datetime import timedelta

from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models
from django.utils import timezone


class AccountManager(UserManager):
    def get_or_create_for_target(self, channel, target):
        lookup = {"email__iexact": target} if channel == "email" else {"phone": target}
        user = self.filter(**lookup).first()
        if user:
            return user, False
        data = {"email": target} if channel == "email" else {"phone": target}
        user = self.model(username=f"u_{uuid.uuid4().hex[:12]}", **data)
        user.set_unusable_password()
        user.save()
        return user, True


class User(AbstractUser):
    class Identity(models.TextChoices):
        WOMAN = "woman", "Woman"
        MAN = "man", "Man"
        OTHER = "other", "Other"

    email = models.EmailField(blank=True, null=True, unique=True)
    phone = models.CharField(max_length=20, blank=True, null=True, unique=True)
    full_name = models.CharField(max_length=150, blank=True)
    avatar = models.ImageField(upload_to="avatars/", blank=True, null=True)
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=80, blank=True)
    pincode = models.CharField(max_length=12, blank=True)
    country = models.CharField(max_length=80, blank=True, default="India")
    website = models.URLField(blank=True)
    birthday = models.DateField(blank=True, null=True)
    identity = models.CharField(max_length=10, choices=Identity.choices, blank=True)
    email_verified = models.BooleanField(default=False)
    phone_verified = models.BooleanField(default=False)
    signup_channel = models.CharField(max_length=10, blank=True)

    objects = AccountManager()

    def save(self, *args, **kwargs):
        if self.email == "":
            self.email = None
        if self.phone == "":
            self.phone = None
        super().save(*args, **kwargs)

    @property
    def display_name(self):
        return self.full_name or self.get_full_name() or (self.email or self.phone or "Guest")

    @property
    def is_organizer(self):
        return hasattr(self, "organizer")

    def __str__(self):
        return self.display_name


class OTP(models.Model):
    PURPOSES = [("login", "Login"), ("verify", "Verify contact"), ("reset", "Reset password")]

    target = models.CharField(max_length=150, db_index=True)
    code = models.CharField(max_length=6)
    purpose = models.CharField(max_length=10, choices=PURPOSES, default="login")
    created_at = models.DateTimeField(auto_now_add=True)
    used = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "OTP"

    VALID_FOR = timedelta(minutes=1)
    RESEND_AFTER = 60  # seconds
    MAX_ATTEMPTS = 3
    LOCKOUT = timedelta(minutes=15)

    @classmethod
    def locked_for(cls, target, purpose="login"):
        """Seconds left on the lock after MAX_ATTEMPTS wrong codes (0 = not locked)."""
        since = timezone.now() - cls.LOCKOUT
        last = cls.objects.filter(target=target, purpose=purpose, attempts__gte=cls.MAX_ATTEMPTS, created_at__gte=since).first()
        if not last:
            return 0
        return max(0, int((last.created_at + cls.LOCKOUT - timezone.now()).total_seconds()))

    @classmethod
    def issue(cls, target, purpose="login"):
        cls.objects.filter(target=target, purpose=purpose, used=False).update(used=True)
        return cls.objects.create(target=target, purpose=purpose, code=f"{random.randint(0, 999999):06d}")

    @classmethod
    def validate_code(cls, target, code, purpose="login", consume=True):
        """Returns (ok, error message)."""
        if cls.locked_for(target, purpose):
            return False, "Too many wrong attempts. Please try again after 15 minutes."
        otp = cls.objects.filter(target=target, purpose=purpose, used=False).first()
        if not otp:
            return False, "Invalid or expired OTP."
        if timezone.now() - otp.created_at > cls.VALID_FOR:
            return False, "This OTP has expired. Please request a new one."
        if otp.code != str(code).strip():
            otp.attempts += 1
            if otp.attempts >= cls.MAX_ATTEMPTS:
                otp.used = True
            otp.save(update_fields=["attempts", "used"])
            left = cls.MAX_ATTEMPTS - otp.attempts
            if left <= 0:
                return False, "Too many wrong attempts. Please try again after 15 minutes."
            return False, f"Incorrect OTP. {left} attempt{'s' if left > 1 else ''} left."
        if consume:
            otp.used = True
            otp.save(update_fields=["used"])
        return True, ""

    @classmethod
    def verify(cls, target, code, purpose="login", consume=True):
        return cls.validate_code(target, code, purpose, consume)[0]

    def __str__(self):
        return f"{self.target} ({self.purpose})"
