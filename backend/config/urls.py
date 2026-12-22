from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.generic import RedirectView
from django.views.static import serve
from rest_framework_simplejwt.views import TokenRefreshView

from accounts import views as auth
from catalog import views as catalog
from orders import views as orders
from portal import checkin
from portal import views as org

admin.site.site_header = "ShowIsHere Admin"
admin.site.site_title = "ShowIsHere Admin"
admin.site.index_title = "Manage events, bookings, artists & organizers"

from config.admin_home import install as install_admin_home  # noqa: E402

install_admin_home(admin.site)


def health(request):
    return JsonResponse({"status": "ok"})


auth_urls = [
    path("otp/send", auth.send_otp),
    path("otp/verify", auth.verify_otp),
    path("password-login", auth.password_login),
    path("password-reset", auth.password_reset),
    path("set-password", auth.set_password),
    path("google", auth.google_login),
    path("refresh", TokenRefreshView.as_view()),
    path("me", auth.me),
    path("me/avatar", auth.avatar),
    path("me/verify-contact", auth.verify_contact),
    path("notifications", auth.notifications),
]

org_urls = [
    path("profile", org.profile),
    path("profile/verify-email", org.verify_contact_email),
    path("kyc", org.submit_kyc),
    path("kyc/documents", org.kyc_documents),
    path("kyc/agreement", org.kyc_agreement),
    path("kyc/agreement.pdf", org.kyc_agreement_pdf),
    path("kyc/sign", org.kyc_sign),
    path("dashboard", org.dashboard),
    path("buyers", org.buyers),
    path("queries", org.queries),
    path("events", org.events),
    path("events/<int:event_id>", org.event_detail),
    path("events/<int:event_id>/slots", org.event_slots),
    path("slots/<int:slot_id>/seat-map", org.slot_seat_map),
    path("events/<int:event_id>/artists", org.event_artists),
    path("events/<int:event_id>/submit", org.event_submit),
    path("events/<int:event_id>/package-payment", org.package_payment),
    path("events/<int:event_id>/duplicate", org.event_duplicate),
    path("events/<int:event_id>/cancel", org.event_cancel),
    path("events/<int:event_id>/tickets", org.ticket_types),
    path("events/<int:event_id>/discounts", org.discounts),
    path("events/<int:event_id>/overview", org.event_overview),
    path("events/<int:event_id>/attendees", org.attendees),
    path("events/<int:event_id>/attendees/offline", org.add_offline),
    path("events/<int:event_id>/attendees/export", org.attendees_export),
    path("events/<int:event_id>/offline-tickets.pdf", org.offline_tickets_pdf),
    path("events/<int:event_id>/gates", org.gates),
    path("events/<int:event_id>/staff", org.staff),
    path("events/<int:event_id>/checkin", org.checkin_overview),
    path("ticket-types/<int:ticket_id>", org.ticket_type_detail),
    path("discounts/<int:discount_id>", org.discount_detail),
    path("gates/<int:gate_id>", org.gate_detail),
    path("staff/<int:staff_id>", org.staff_detail),
    path("tickets/<str:code>", org.ticket_delete),
    path("tickets/<str:code>/resend", org.ticket_resend),
    path("tickets/<str:code>/pdf", org.ticket_pdf),
    path("tickets/<str:code>/transfer", org.ticket_transfer),
    path("tickets/<str:code>/message", org.ticket_message),
    path("artists", org.artists),
    path("seatmap-templates", org.seatmap_templates),
    path("wallet", org.wallet),
    path("transactions", org.transactions),
    path("statement", org.statement),
    path("payouts", org.request_payout),
    path("report", org.report),
    path("report/export", org.report_export),
]

checkin_urls = [
    path("login", checkin.login),
    path("me", checkin.me),
    path("verify", checkin.verify),
    path("admit", checkin.admit),
    path("flag", checkin.flag),
    path("stats", checkin.stats),
    path("activity", checkin.activity),
]

api_urls = [
    path("health", health),
    path("auth/", include(auth_urls)),
    path("org/", include(org_urls)),
    path("checkin/", include(checkin_urls)),
    path("meta", catalog.meta),
    path("events", catalog.event_list),
    path("events/featured", catalog.featured),
    path("events/<slug:slug>", catalog.event_detail),
    path("events/<slug:slug>/interest", catalog.toggle_interest),
    path("events/<slug:slug>/report", catalog.report_event),
    path("events/<slug:slug>/contact", catalog.contact_organizer),
    path("organizers", catalog.organizers),
    path("organizers/<slug:slug>", catalog.organizer_detail),
    path("wishlist", catalog.wishlist),
    path("coupons", catalog.coupons),
    path("newsletter", catalog.newsletter),
    path("partner", catalog.partner),
    path("orders/quote", orders.order_quote),
    path("orders", orders.order_list),
    path("orders/create", orders.order_create),
    path("orders/<str:booking_id>", orders.order_detail),
    path("orders/<str:booking_id>/pay", orders.order_pay),
    path("orders/<str:booking_id>/cancel", orders.order_cancel),
    path("orders/<str:booking_id>/ticket.pdf", orders.order_ticket_pdf),
    path("resend-tickets", orders.resend_tickets),
]

urlpatterns = [
    path("", RedirectView.as_view(url="/admin/", permanent=False)),
    path("admin/", admin.site.urls),
    path("api/", include(api_urls)),
    # Uploaded media is served by Django itself (single-instance deployment).
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]
