"""Entry points for running the Django app inside the browser.

The frontend's web worker calls `boot()` once and then `handle()` for every
request, passing plain values; the response is returned as
(status, [[header, value], ...], body_bytes).
"""
import datetime as dt
import io
import os
import sys

_app = None
ANCHOR = "/data/.anchor"


def _shift_dates():
    """Keep the demo catalogue current: move every date forward by the days
    elapsed since the database was last opened."""
    from django.db.models import F
    from django.utils import timezone

    from catalog.models import Discount, EventSlot, TicketType
    from orders.models import CheckinLog, Order, PayoutRequest, Ticket, Transaction

    today = timezone.localdate()
    try:
        with open(ANCHOR) as f:
            anchor = dt.date.fromisoformat(f.read().strip())
    except (OSError, ValueError):
        anchor = today
    delta = (today - anchor).days
    if delta > 0:
        d = dt.timedelta(days=delta)
        EventSlot.objects.update(date=F("date") + d)
        for field in ("sale_start", "sale_end", "eb_start", "eb_end"):
            TicketType.objects.exclude(**{f"{field}__isnull": True}).update(**{field: F(field) + d})
        Order.objects.update(created_at=F("created_at") + d)
        Order.objects.exclude(paid_at__isnull=True).update(paid_at=F("paid_at") + d)
        Ticket.objects.exclude(checked_in_at__isnull=True).update(checked_in_at=F("checked_in_at") + d)
        Transaction.objects.update(created_at=F("created_at") + d)
        CheckinLog.objects.update(created_at=F("created_at") + d)
        PayoutRequest.objects.update(created_at=F("created_at") + d)
        for field in ("valid_from", "valid_till"):
            Discount.objects.exclude(**{f"{field}__isnull": True}).update(**{field: F(field) + d})
    with open(ANCHOR, "w") as f:
        f.write(today.isoformat())
    return delta


def boot(static_url="/django-static/"):
    global _app
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings_wasm"
    # Pyodide runs everything on one thread inside an event loop.
    os.environ["DJANGO_ALLOW_ASYNC_UNSAFE"] = "true"
    os.environ["SIH_STATIC_URL"] = static_url
    import django
    from django.utils import formats

    # Emscripten's strftime has no "%04Y"; four-digit years need no padding.
    formats.sanitize_strftime_format = lambda fmt: fmt
    django.setup()
    from django.core.management import call_command

    call_command("migrate", verbosity=0, interactive=False)
    shifted = _shift_dates()
    from django.core.handlers.wsgi import WSGIHandler

    _app = WSGIHandler()
    return shifted


def handle(method, path, query, headers, body):
    headers = dict(headers or {})
    body = bytes(body or b"")
    environ = {
        "REQUEST_METHOD": method.upper(),
        "SCRIPT_NAME": "",
        "PATH_INFO": path,
        "QUERY_STRING": query or "",
        "SERVER_NAME": "showishere.local",
        "SERVER_PORT": "443",
        "SERVER_PROTOCOL": "HTTP/1.1",
        "HTTP_HOST": "showishere.local",
        "wsgi.version": (1, 0),
        "wsgi.url_scheme": "http",
        "wsgi.input": io.BytesIO(body),
        "wsgi.errors": sys.stderr,
        "wsgi.multithread": False,
        "wsgi.multiprocess": False,
        "wsgi.run_once": False,
        "CONTENT_LENGTH": str(len(body)),
    }
    for k, v in headers.items():
        key = k.upper().replace("-", "_")
        if key == "CONTENT_TYPE":
            environ["CONTENT_TYPE"] = v
        elif key in ("CONTENT_LENGTH", "HOST", "ORIGIN"):
            continue
        else:
            environ[f"HTTP_{key}"] = v
    out = {}

    def start_response(status, response_headers, exc_info=None):
        out["status"] = int(status.split(" ", 1)[0])
        out["headers"] = [[k, v] for k, v in response_headers]

    result = _app(environ, start_response)
    try:
        data = b"".join(result)
    finally:
        if hasattr(result, "close"):
            result.close()
    return out["status"], out["headers"], data
