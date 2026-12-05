from decimal import ROUND_HALF_UP, Decimal

from django.templatetags.static import static


def file_url(request, field, fallback=""):
    """Absolute URL for an uploaded file, falling back to a stored URL/static path."""
    url = ""
    if field:
        try:
            url = field.url
        except ValueError:
            url = ""
    if not url and fallback:
        url = fallback if fallback.startswith(("http://", "https://", "/")) else static(fallback)
    if url and request is not None and url.startswith("/"):
        return request.build_absolute_uri(url)
    return url


def money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compact_number(n):
    """999 -> '999', 1000 -> '1k', 1100 -> '1.1k'."""
    if n < 1000:
        return str(n)
    if n < 1_000_000:
        v = n / 1000
        return (f"{v:.1f}".rstrip("0").rstrip(".")) + "k"
    v = n / 1_000_000
    return (f"{v:.1f}".rstrip("0").rstrip(".")) + "M"
