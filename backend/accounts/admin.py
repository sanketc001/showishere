from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import OTP, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("display_name", "email", "phone", "signup_channel", "is_organizer_flag", "is_staff", "date_joined", "last_login")
    list_filter = ("is_staff", "is_superuser", "signup_channel", "email_verified", "phone_verified")
    search_fields = ("username", "email", "phone", "full_name", "first_name", "last_name")
    ordering = ("-date_joined",)
    fieldsets = (
        (None, {"fields": ("username", "password")}),
        ("Profile", {"fields": ("full_name", "email", "email_verified", "phone", "phone_verified", "avatar", "birthday", "identity", "website")}),
        ("Address", {"fields": ("address", "city", "state", "pincode", "country")}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login", "date_joined", "signup_channel")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("username", "email", "phone", "password1", "password2")}),
    )

    @admin.display(boolean=True, description="Organizer")
    def is_organizer_flag(self, obj):
        return obj.is_organizer


@admin.register(OTP)
class OTPAdmin(admin.ModelAdmin):
    list_display = ("target", "purpose", "code", "used", "attempts", "created_at")
    list_filter = ("purpose", "used")
    search_fields = ("target",)
    readonly_fields = ("target", "purpose", "code", "created_at")
