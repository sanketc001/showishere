from rest_framework import serializers

from config.utils import file_url

from .models import User


class UserSerializer(serializers.ModelSerializer):
    avatar = serializers.SerializerMethodField()
    display_name = serializers.CharField(read_only=True)
    organizer = serializers.SerializerMethodField()
    unread_notifications = serializers.SerializerMethodField()
    has_password = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "email", "phone", "full_name", "display_name", "avatar", "address", "city", "state",
            "pincode", "country", "website", "birthday", "identity", "email_verified", "phone_verified",
            "signup_channel", "last_login", "organizer", "unread_notifications", "has_password", "is_staff",
        ]
        read_only_fields = [
            "id", "email", "phone", "email_verified", "phone_verified", "signup_channel", "last_login", "is_staff",
        ]

    def get_avatar(self, obj):
        return file_url(self.context.get("request"), obj.avatar)

    def get_organizer(self, obj):
        org = getattr(obj, "organizer", None)
        if not org:
            return None
        return {"id": org.id, "name": org.name, "kyc_status": org.kyc_status}

    def get_unread_notifications(self, obj):
        return obj.notifications.filter(is_read=False).count()

    def get_has_password(self, obj):
        return obj.has_usable_password()


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "full_name", "address", "city", "state", "pincode", "country", "website", "birthday", "identity",
        ]
