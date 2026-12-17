"""People that exist in the seeded demo database (backend/catalog/management/commands/seed.py)."""
import os
import random

# Organizers with approved KYC and seeded events.
BENGAL_WAVE = "9999900001"  # Bengal Wave Studios: draft, live, pending, cancelled and past events
ROHAN = "9999900002"
ARIA = "9999900003"
PULSE = "9999900004"

# Demo buyer.
GUEST_EMAIL = "guest@showishere.com"
GUEST_PHONE = "9000000001"

# Django admin (in the browser build the password comes from the ADMIN_PASSWORD secret).
ADMIN_USER = os.environ.get("E2E_ADMIN_USER", "admin")
ADMIN_PASSWORD = os.environ.get("E2E_ADMIN_PASSWORD", "ShowIsHere@2026")

# Check-in staff of Bengal Wave's past event.
STAFF_CODE_GATE1 = "1265485AS"
STAFF_CODE_GATE2 = "1265485BI"


def new_phone() -> str:
    """A mobile number no seeded account uses, so login creates a brand-new user."""
    return "7" + "".join(random.choice("0123456789") for _ in range(9))


def new_email(prefix: str = "e2e") -> str:
    return f"{prefix}.{random.randint(100000, 999999)}@example.com"
