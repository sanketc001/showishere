"""Steps for the public site: home, city picker, search, listings, event pages, info pages."""
import re

from playwright.sync_api import expect
from pytest_bdd import given, parsers, then, when


def _header_city_button(app):
    """The header button that shows the current city (desktop or mobile header)."""
    buttons = app.page.locator("header button").filter(visible=True)
    for i in range(buttons.count()):
        b = buttons.nth(i)
        text = b.inner_text().strip()
        if text and text not in ("Sign in",) and not text.startswith("Hi,") and re.match(r"^[A-Z][A-Za-z ]+$", text):
            return b
    raise AssertionError("No city button in the header")


def _card(app, title):
    return app.page.locator("a[href*='/event/']").filter(has=app.page.locator("h3", has_text=title)).filter(visible=True)


# ---- city ------------------------------------------------------------------------------
@when("I open the city picker")
def open_city_picker(app):
    _header_city_button(app).click()
    expect(app.page.get_by_placeholder("Search for a city..")).to_be_visible()


@when(parsers.parse('I search the city picker for "{city}"'))
def search_city(app, city):
    app.page.get_by_placeholder("Search for a city..").fill(city)
    app.settle(300)


@when(parsers.parse('I pick the city "{city}"'))
def pick_city(app, city):
    app.page.locator("div[role=dialog], .fixed").get_by_role("button", name=city, exact=True).filter(visible=True).first.click()
    app.settle(1200)


@then(parsers.parse('the header should show the city "{city}"'))
def header_city(app, city):
    expect(_header_city_button(app)).to_have_text(re.compile(re.escape(city)))


# ---- search ------------------------------------------------------------------------------
@when(parsers.parse('I search the site for "{term}"'))
def search_site(app, term):
    box = app.page.get_by_label("Search events").filter(visible=True)
    if box.count() == 0:
        app.page.get_by_role("button", name="Search", exact=True).filter(visible=True).first.click()
        box = app.page.get_by_label("Search events").filter(visible=True)
    box.first.fill(term)
    box.first.press("Enter")
    app.settle(1200)


# ---- event cards ------------------------------------------------------------------------
@then(parsers.parse('I should see the event card "{title}"'))
def see_card(app, title):
    expect(_card(app, title).first).to_be_visible(timeout=20_000)


@then(parsers.parse('I should not see the event card "{title}"'))
def no_card(app, title):
    app.settle(800)
    expect(_card(app, title)).to_have_count(0, timeout=10_000)


@then(parsers.parse("I should see at least {n:d} event cards"))
def at_least_cards(app, n):
    cards = app.page.locator("a[href*='/event/']:has(h3)").filter(visible=True)
    expect(cards.nth(n - 1)).to_be_visible(timeout=20_000)


@when(parsers.parse('I click the event card "{title}"'))
def open_card(app, title):
    _card(app, title).first.click()
    app.settle(1500)


# ---- listing filters ----------------------------------------------------------------------
@when(parsers.parse('I click the filter chip "{label}"'))
def click_chip(app, label):
    app.page.locator("button.chip").filter(has_text=re.compile(r"^\s*" + re.escape(label) + r"\s*$")).filter(visible=True).first.click()
    app.settle(1200)


@then(parsers.parse('the filter chip "{label}" should be selected'))
def chip_selected(app, label):
    chip = app.page.locator("button.chip").filter(has_text=re.compile(r"^\s*" + re.escape(label) + r"\s*$")).filter(visible=True).first
    expect(chip).to_have_class(re.compile("chip-active"))


# ---- event page ------------------------------------------------------------------------
@given(parsers.parse('I open the event page "{slug}"'))
@when(parsers.parse('I open the event page "{slug}"'))
def open_event(app, slug):
    app.go(f"/event/{slug}")
    app.settle(1000)


@when(parsers.parse('I click the artist "{name}"'))
def click_artist(app, name):
    app.page.locator("button", has=app.page.locator(f"img[alt='{name}']")).filter(visible=True).first.click()
    app.settle()


@when("I share the event")
def share_event(app):
    page = app.page
    origin = re.match(r"https?://[^/]+", app.base).group(0)
    page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=origin)
    # Force the "copy link" path: a native share sheet cannot be driven by the test.
    page.evaluate("() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }) } catch (e) {} }")
    page.get_by_role("button", name="Share").filter(visible=True).first.click()
    app.settle()


@then(parsers.parse('the copied link should end with "{path}"'))
def clipboard_link(app, path):
    text = app.page.evaluate("navigator.clipboard.readText()")
    assert text.rstrip("/").endswith(path), f"Clipboard has {text!r}"


@when(parsers.parse('I choose the report reason "{reason}"'))
def report_reason(app, reason):
    app.page.get_by_label(reason, exact=True).check()


@when("I open the organizer profile from the event page")
def open_org_from_event(app):
    app.page.locator("a[href*='/organizers/']").filter(visible=True).first.click()
    app.settle(1500)


@then(parsers.parse('the booking button should read "{text}" and be disabled'))
def booking_button_disabled(app, text):
    btn = app.page.get_by_role("button", name=text).filter(visible=True).first
    expect(btn).to_be_visible()
    expect(btn).to_be_disabled()


# ---- footer -------------------------------------------------------------------------------
@when(parsers.parse('I click the footer link "{text}"'))
def footer_link(app, text):
    app.page.locator("footer").get_by_role("link", name=text, exact=True).filter(visible=True).first.click()
    app.settle()


@then(parsers.parse('I should see a dialog with "{text}"'))
def dialog_with(app, text):
    expect(app.page.get_by_role("dialog").filter(has_text=text).filter(visible=True).first).to_be_visible(timeout=15_000)


@when(parsers.parse('in the open dialog I fill "{label}" with "{value}"'))
def fill_in_dialog(app, label, value):
    d = app.page.get_by_role("dialog").filter(visible=True).last
    f = d.get_by_label(label, exact=False)
    if f.count() == 0:
        f = d.get_by_placeholder(label, exact=True)
    f.first.fill(value)
