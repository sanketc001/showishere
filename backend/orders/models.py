import random
import string
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from catalog.models import Discount, Event, EventSlot, Organizer, TicketType


def booking_id():
    return f"{random.randint(10_000_000, 99_999_999)}"


def ticket_code(prefix="TS"):
    return prefix + "".join(random.choices(string.digits, k=7))


class Order(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"
        CANCELLED = "cancelled", "Cancelled"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"

    booking_id = models.CharField(max_length=20, unique=True, default=booking_id, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")
    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name="orders")
    slot = models.ForeignKey(EventSlot, on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")
    buyer_name = models.CharField(max_length=120, blank=True)
    buyer_email = models.EmailField(blank=True)
    buyer_phone = models.CharField(max_length=20, blank=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    convenience_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    gst = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount = models.ForeignKey(Discount, on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    payment_method = models.CharField(max_length=30, blank=True)
    payment_ref = models.CharField(max_length=60, blank=True)
    is_offline = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"#{self.booking_id} – {self.event}"

    @property
    def net_amount(self):
        return self.subtotal - self.discount_amount

    def mark_paid(self, method="UPI"):
        self.status = self.Status.PAID
        self.payment_method = method
        self.payment_ref = self.payment_ref or f"pay_{uuid.uuid4().hex[:14]}"
        self.paid_at = timezone.now()
        self.save()
        organizer = self.event.organizer
        if self.net_amount > 0:
            Transaction.objects.create(
                organizer=organizer,
                category=Transaction.Category.RECEIVE,
                amount=self.net_amount,
                order=self,
                note=f"Booking #{self.booking_id}",
            )


class Ticket(models.Model):
    class Status(models.TextChoices):
        VALID = "valid", "Valid"
        USED = "used", "Checked in"
        CANCELLED = "cancelled", "Cancelled"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="tickets")
    ticket_type = models.ForeignKey(TicketType, on_delete=models.PROTECT, related_name="tickets")
    code = models.CharField(max_length=20, unique=True, db_index=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_early_bird = models.BooleanField(default=False)
    seat = models.CharField(max_length=40, blank=True, help_text="Seat picked on the seat map (Select your seat), e.g. A-5")
    attendee_name = models.CharField(max_length=120, blank=True)
    attendee_email = models.EmailField(blank=True)
    attendee_phone = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.VALID)
    is_offline = models.BooleanField(default=False)
    checked_in_at = models.DateTimeField(null=True, blank=True)
    checked_in_gate = models.ForeignKey("Gate", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    checked_in_by = models.ForeignKey("CheckinStaff", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    transferred_from = models.CharField(max_length=200, blank=True)
    form_answers = models.JSONField(default=list, blank=True, help_text="[{label, answer}] from the organizer's attendee form")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def save(self, *args, **kwargs):
        if not self.code:
            prefix = "OFF" if self.is_offline else "AB"
            code = ticket_code(prefix)
            while Ticket.objects.filter(code=code).exists():
                code = ticket_code(prefix)
            self.code = code
        super().save(*args, **kwargs)

    def __str__(self):
        return self.code


class Gate(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="gates")
    name = models.CharField(max_length=60)
    ticket_types = models.ManyToManyField(TicketType, blank=True, related_name="gates")

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.name} ({self.event})"


def staff_code():
    return "".join(random.choices(string.digits, k=7)) + "".join(random.choices(string.ascii_uppercase, k=2))


class CheckinStaff(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="staff")
    name = models.CharField(max_length=80)
    phone = models.CharField(max_length=20)
    gate = models.ForeignKey(Gate, on_delete=models.SET_NULL, null=True, blank=True, related_name="staff")
    ticket_types = models.ManyToManyField(TicketType, blank=True, related_name="staff")
    login_code = models.CharField(max_length=12, unique=True, default=staff_code)
    valid_date = models.DateField(null=True, blank=True)
    login_time = models.TimeField(null=True, blank=True)
    logout_time = models.TimeField(null=True, blank=True)
    last_seen = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        verbose_name = "check-in staff"
        verbose_name_plural = "check-in staff"

    def __str__(self):
        return f"{self.name} – {self.event}"

    @property
    def is_online(self):
        return bool(self.last_seen and (timezone.now() - self.last_seen).total_seconds() < 300)

    def code_is_active(self):
        now = timezone.localtime()
        if self.valid_date and self.valid_date != now.date():
            return False
        if self.login_time and now.time() < self.login_time:
            return False
        if self.logout_time and now.time() > self.logout_time:
            return False
        return True


class CheckinLog(models.Model):
    class Result(models.TextChoices):
        SUCCESS = "success", "Checked in"
        ALREADY = "already", "Already checked in"
        INVALID = "invalid", "Invalid ticket"
        WRONG_GATE = "wrong_gate", "Not allowed at this gate"
        FLAGGED = "flagged", "Flagged"

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="checkin_logs")
    ticket = models.ForeignKey(Ticket, on_delete=models.SET_NULL, null=True, blank=True, related_name="logs")
    staff = models.ForeignKey(CheckinStaff, on_delete=models.SET_NULL, null=True, blank=True, related_name="logs")
    gate = models.ForeignKey(Gate, on_delete=models.SET_NULL, null=True, blank=True, related_name="logs")
    code = models.CharField(max_length=40)
    result = models.CharField(max_length=12, choices=Result.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


def txn_id():
    return f"TXN{random.randint(10_000_000, 99_999_999)}"


class Transaction(models.Model):
    class Category(models.TextChoices):
        RECEIVE = "receive", "Receive Money"
        SEND = "send", "Send Money"
        TOPUP = "topup", "Top Up"
        REFUND = "refund", "Refund"

    class Status(models.TextChoices):
        SUCCESS = "success", "Success"
        PROGRESS = "progress", "In Progress"
        FAILED = "failed", "Failed"

    organizer = models.ForeignKey(Organizer, on_delete=models.CASCADE, related_name="transactions")
    txn_id = models.CharField(max_length=20, unique=True, default=txn_id)
    category = models.CharField(max_length=10, choices=Category.choices)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.SUCCESS)
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="transactions")
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.txn_id


class PayoutRequest(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "requested", "Requested"
        PAID = "paid", "Paid"
        REJECTED = "rejected", "Rejected"

    organizer = models.ForeignKey(Organizer, on_delete=models.CASCADE, related_name="payouts")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.REQUESTED)
    transaction = models.OneToOneField(Transaction, on_delete=models.SET_NULL, null=True, blank=True, related_name="payout")
    created_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"₹{self.amount} – {self.organizer}"


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=150)
    body = models.CharField(max_length=300, blank=True)
    link = models.CharField(max_length=200, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
