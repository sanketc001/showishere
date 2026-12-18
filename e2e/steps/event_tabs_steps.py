"""Steps for My Events and the organizer's per-event tabs (Overview, Export list, Event Details,
Tickets, Discount, Check In, Settings).

Seeded events of the approved organizer (Bengal Wave Studios, 9999900001):
  live:      "Ekla Cholo – A Monodrama" (one date), "Gaaner Khata O Praner Kobita" (several dates)
  pending:   "Marketing Workshop #3"
  cancelled: "Winter Folk Fest"
  completed: "6th Ed. Mountain Film Festival (Durgapur Screening)" (has check-in staff and attendees)
  draft:     "Storytelling Circle – Season 2"

The helper functions at the top are also used by steps/wizard_steps.py.
"""
from __future__ import annotations

import re
import struct
import tempfile
import zlib
from pathlib import Path

from playwright.sync_api import Locator, expect
from pytest_bdd import given, parsers, then, when

LIVE_EVENT = "Ekla Cholo – A Monodrama"
MULTI_DATE_EVENT = "Gaaner Khata O Praner Kobita"
PENDING_EVENT = "Marketing Workshop #3"
CANCELLED_EVENT = "Winter Folk Fest"
COMPLETED_EVENT = "6th Ed. Mountain Film Festival (Durgapur Screening)"
DRAFT_EVENT = "Storytelling Circle – Season 2"

EVENT_ALIASES = {
    "the live event": LIVE_EVENT,
    "the multi-date live event": MULTI_DATE_EVENT,
    "the pending event": PENDING_EVENT,
    "the cancelled event": CANCELLED_EVENT,
    "the completed event": COMPLETED_EVENT,
    "the draft event": DRAFT_EVENT,
}


# ---- helpers (shared with wizard_steps.py) ----------------------------------------------
def event_title(name: str) -> str:
    return EVENT_ALIASES.get(name, name)


def make_png(name: str, w: int = 32, h: int = 18) -> str:
    """Writes a small valid PNG to a temp folder and returns its path."""
    raw = b"".join(b"\x00" + bytes([40, 90, 200]) * w for _ in range(h))

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    path = Path(tempfile.mkdtemp(prefix="e2e-img-")) / name
    path.write_bytes(png)
    return str(path)


def make_file(name: str, content: bytes = b"not an image") -> str:
    path = Path(tempfile.mkdtemp(prefix="e2e-file-")) / name
    path.write_bytes(content)
    return str(path)


def labelled(scope, text: str) -> Locator:
    """The input/select/textarea under a form label whose visible text is `text` (a trailing * or
    (hint) is ignored). Works for <label><span class=label>..</span><input/></label> and the
    <div><span class=label>..</span>...<select/></div> pattern used in the wizard."""
    pat = re.compile(r"^\s*" + re.escape(text) + r"\s*\*?\s*(\(.*\))?\s*$", re.I)
    page = scope.page if hasattr(scope, "page") else scope
    span = page.locator("span.label, span.block").filter(has_text=pat)
    box = scope.locator("label, div").filter(has=span).last
    return box.locator("input:not([type=checkbox]):not([type=radio]), select, textarea").first


def dialog(app) -> Locator:
    return app.page.get_by_role("dialog").last


def open_org_event(app, title: str) -> None:
    """From My Events, click the event's card (opens its dashboard, or the wizard for drafts)."""
    app.go("/organizer/events")
    card = app.page.locator("article").filter(has=app.page.locator("h3", has_text=title)).first
    expect(card).to_be_visible(timeout=30_000)
    card.locator("h3").click()
    app.page.wait_for_url(re.compile(r".*/organizer/events/\d+.*"), timeout=30_000)
    app.settle(800)
    m = re.search(r"/organizer/events/(\d+)", app.page.url)
    app.vars["event_id"] = int(m.group(1)) if m else None
    app.vars["event_title"] = title


def side_nav(app) -> Locator:
    return app.page.locator("aside nav").last


def event_card(app, title: str) -> Locator:
    return app.page.locator("article").filter(has=app.page.locator("h3", has_text=title)).first


def accept_next_dialog(app) -> None:
    app.page.once("dialog", lambda d: d.accept())


# ---- My Events ---------------------------------------------------------------------------
@given("I am on My Events")
@when("I go to My Events")
def et_go_my_events(app):
    app.go("/organizer/events")
    expect(app.page.locator("article").first).to_be_visible(timeout=30_000)


@then(parsers.parse('the event card "{title}" should have the status "{badge}"'))
def et_card_status(app, title, badge):
    card = event_card(app, event_title(title))
    expect(card).to_be_visible(timeout=15_000)
    expect(card.locator("span.absolute.top-0.z-10")).to_have_text(badge)


@then(parsers.parse('the event card "{title}" should offer the action "{label}"'))
def et_card_has_action(app, title, label):
    expect(event_card(app, event_title(title)).get_by_role("button", name=label)).to_have_count(1)


@then(parsers.parse('the event card "{title}" should not offer the action "{label}"'))
def et_card_no_action(app, title, label):
    expect(event_card(app, event_title(title)).get_by_role("button", name=label)).to_have_count(0)


@then(parsers.parse('the event card "{title}" should look greyed out'))
def et_card_greyed(app, title):
    cls = event_card(app, event_title(title)).get_attribute("class") or ""
    assert "opacity-70" in cls, f"Card is not greyed out (class={cls})"


@then(parsers.parse("My Events should list {n:d} events"))
def et_my_events_count(app, n):
    expect(app.page.locator("article")).to_have_count(n, timeout=15_000)


@when(parsers.parse('I search My Events for "{text}"'))
def et_search_my_events(app, text):
    app.page.get_by_placeholder("Search an event").fill(text)
    app.settle(800)


@when("I clear the My Events search")
def et_clear_search(app):
    app.page.get_by_placeholder("Search an event").fill("")
    app.settle(800)


@then(parsers.parse('the event card "{title}" should be listed'))
def et_card_listed(app, title):
    expect(event_card(app, event_title(title))).to_be_visible(timeout=15_000)


@then(parsers.parse('the event card "{title}" should not be listed'))
def et_card_not_listed(app, title):
    expect(app.page.locator("article").filter(has=app.page.locator("h3", has_text=event_title(title)))).to_have_count(0, timeout=15_000)


@when(parsers.parse('I open the My Events card "{title}"'))
def et_open_card(app, title):
    open_org_event(app, event_title(title))


@when(parsers.parse('I delete the draft "{title}" from its card menu'))
def et_delete_draft_card(app, title):
    card = event_card(app, event_title(title))
    card.get_by_role("button", name="More actions").click()
    accept_next_dialog(app)
    app.page.get_by_role("button", name="Delete event").click()
    app.settle(800)


@when("I allow the site to use the clipboard")
@given("I allow the site to use the clipboard")
def et_grant_clipboard(app):
    app.page.context.grant_permissions(["clipboard-read", "clipboard-write"])


@when(parsers.parse('I use the action "{label}" on the event card "{title}"'))
def et_card_action(app, label, title):
    event_card(app, event_title(title)).get_by_role("button", name=label).click()
    app.settle()


@then("the clipboard should contain the public event link")
def et_clipboard_has_link(app):
    text = app.page.evaluate("navigator.clipboard.readText()")
    assert "/event/" in text, f"Clipboard holds {text!r}"
    app.vars["clipboard"] = text


@when(parsers.parse('I use the action "{label}" on the event card "{title}" which opens a new tab'))
def et_card_action_popup(app, label, title):
    with app.page.context.expect_page(timeout=30_000) as info:
        event_card(app, event_title(title)).get_by_role("button", name=label).click()
    popup = info.value
    popup.wait_for_load_state("domcontentloaded")
    app.vars["popup"] = popup


@then(parsers.parse('the new tab should open an address containing "{fragment}"'))
def et_popup_url(app, fragment):
    popup = app.vars["popup"]
    assert fragment in popup.url, f"New tab opened {popup.url}"


# ---- event dashboard navigation ------------------------------------------------------------
@given(parsers.parse('I open the dashboard of "{title}"'))
@when(parsers.parse('I open the dashboard of "{title}"'))
def et_open_dashboard(app, title):
    open_org_event(app, event_title(title))
    expect(app.page).to_have_url(re.compile(r".*/organizer/events/\d+/?$"))


@when(parsers.parse('I open the event tab "{label}"'))
@given(parsers.parse('I open the event tab "{label}"'))
def et_open_tab(app, label):
    side_nav(app).get_by_role("link", name=label, exact=True).click()
    app.settle(1000)


@then(parsers.parse('the event tab "{label}" should be disabled'))
def et_tab_disabled(app, label):
    item = side_nav(app).locator("span[aria-disabled=true]", has_text=label)
    expect(item).to_have_count(1)
    expect(side_nav(app).get_by_role("link", name=label, exact=True)).to_have_count(0)


@then(parsers.parse('the event tab "{label}" should be available'))
def et_tab_enabled(app, label):
    expect(side_nav(app).get_by_role("link", name=label, exact=True)).to_have_count(1)


@when(parsers.parse('I visit the event page "{sub}" directly'))
def et_visit_event_sub(app, sub):
    app.go(f"/organizer/events/{app.vars['event_id']}/{sub}".rstrip("/"))
    app.settle(1000)


@then("the read-only notice for events awaiting approval should be shown")
def et_pending_notice(app):
    app.expect_text("This event is awaiting admin approval. Everything is read-only until it is approved.")


@then("the notice for ended or cancelled events should be shown")
def et_closed_notice(app):
    app.expect_text("This event has ended or was cancelled. Only the attendee list download is available.")


@then("no frozen notice should be shown")
def et_no_frozen_notice(app):
    app.expect_no_text("Everything is read-only")
    app.expect_no_text("Only the attendee list download is available")


@then(parsers.parse('the sidebar should say "{text}"'))
def et_sidebar_status(app, text):
    expect(app.page.locator("aside").last.get_by_text(text, exact=False)).to_be_visible()


@then(parsers.parse('there should be no "{label}" button'))
def et_no_button(app, label):
    expect(app.page.get_by_role("button", name=label).filter(visible=True)).to_have_count(0)


@then(parsers.parse('every "{label}" button should be disabled'))
def et_all_buttons_disabled(app, label):
    btns = app.page.get_by_role("button", name=label, exact=True).filter(visible=True)
    n = btns.count()
    assert n > 0, f"No '{label}' button on the page"
    for i in range(n):
        expect(btns.nth(i)).to_be_disabled()


# ---- Overview ------------------------------------------------------------------------------
@then(parsers.parse('the overview should show the cards "{names}"'))
def et_overview_cards(app, names):
    for n in [x.strip() for x in names.split(",")]:
        expect(app.page.locator("main h3, main p").filter(has_text=re.compile("^" + re.escape(n) + "$", re.I)).first).to_be_visible(timeout=15_000)


# ---- Export list ---------------------------------------------------------------------------
@then(parsers.parse('clicking "{label}" should download a file ending in "{ext}"'))
def et_click_downloads(app, label, ext):
    with app.page.expect_download(timeout=60_000) as info:
        app.page.get_by_role("button", name=label).filter(visible=True).first.click()
    name = info.value.suggested_filename
    assert name.endswith(ext), f"Downloaded {name}"
    app.vars.setdefault("downloads", []).append(name)


@then(parsers.parse('the "{label}" button for the first offline ticket should download a file ending in "{ext}"'))
def et_offline_row_download(app, label, ext):
    row = offline_rows(app).first
    with app.page.expect_download(timeout=60_000) as info:
        row.get_by_role("button", name=label).click()
    assert info.value.suggested_filename.endswith(ext), info.value.suggested_filename


def online_table(app) -> Locator:
    return app.page.locator("table").first


def offline_rows(app) -> Locator:
    return app.page.locator("table").nth(1).locator("tbody tr").filter(has=app.page.get_by_role("button", name="Download e-ticket"))


@then("the online attendee list should have rows")
def et_online_has_rows(app):
    expect(online_table(app).locator("tbody tr").first).to_be_visible(timeout=15_000)
    assert online_table(app).locator("tbody tr td input[type=checkbox]").count() > 0, "No online attendees listed"


@then("online attendees should not have a delete action")
def et_online_no_delete(app):
    expect(online_table(app).get_by_role("button", name=re.compile("Delete", re.I))).to_have_count(0)


@when("I add one offline ticket of the first available type")
def et_add_offline_ticket(app):
    app.page.get_by_role("button", name="Add offline ticket").click()
    panel = app.page.locator("div.fixed.inset-0").filter(has_text="Add Offline Ticket").last
    expect(panel).to_be_visible()
    date_sel = labelled(panel, "Select Event Date")
    if date_sel.is_enabled():
        date_sel.select_option(index=1)
    types = labelled(panel, "Select Ticket Type")
    opts = types.locator("option:not([disabled])")
    first = [o for o in opts.all() if o.get_attribute("value")][0]
    types.select_option(first.get_attribute("value"))
    app.vars["offline_type"] = (first.inner_text().split(" · ")[0]).strip()
    panel.get_by_role("button", name="Add Ticket").click()
    app.settle(1200)


@then(parsers.parse("the offline tickets section should list {n:d} ticket"))
@then(parsers.parse("the offline tickets section should list {n:d} tickets"))
def et_offline_count(app, n):
    expect(offline_rows(app)).to_have_count(n, timeout=15_000)


@when("I delete the first offline ticket")
def et_delete_offline(app):
    accept_next_dialog(app)
    offline_rows(app).first.get_by_role("button", name="Delete offline ticket").click()
    app.settle(1000)


@when(parsers.parse('I search the attendee list for "{text}"'))
def et_search_attendees(app, text):
    app.page.get_by_placeholder("Search by name, email or ticket ID").fill(text)
    app.settle(1200)


# ---- Event Details -------------------------------------------------------------------------
@when(parsers.parse('I open the details section "{label}"'))
def et_details_section(app, label):
    app.page.locator("main").get_by_role("button", name=label, exact=True).click()
    app.settle(600)


@when("I start editing the section")
def et_start_edit(app):
    app.page.get_by_role("button", name="Edit section").click()
    app.settle(500)


@then("the section should not be editable")
def et_section_not_editable(app):
    expect(app.page.get_by_role("button", name="Edit section")).to_have_count(0)


@then("the section should be editable")
def et_section_editable(app):
    expect(app.page.get_by_role("button", name="Edit section")).to_have_count(1)


@then("the event category choices should be locked")
def et_categories_locked(app):
    btn = app.page.locator("main").get_by_role("button", name="Music", exact=True)
    expect(btn).to_be_disabled()
    expect(labelled(app.page.locator("main"), "Event Sub-Category")).to_be_disabled()


@when(parsers.parse('I change the event title to "{title}"'))
def et_change_title(app, title):
    f = app.page.get_by_placeholder("Enter event title")
    f.fill(title)
    app.vars["new_title"] = title


@then(parsers.parse('the "{label}" field in the section should be disabled'))
def et_section_field_disabled(app, label):
    expect(labelled(app.page.locator("main"), label)).to_be_disabled()


@then(parsers.parse('the "{label}" field in the section should be enabled'))
def et_section_field_enabled(app, label):
    expect(labelled(app.page.locator("main"), label)).to_be_enabled()


@then(parsers.parse('the section input "{placeholder}" should be disabled'))
def et_section_input_disabled(app, placeholder):
    expect(app.page.locator("main").get_by_placeholder(placeholder, exact=True)).to_be_disabled()


# ---- Tickets -------------------------------------------------------------------------------
def ticket_row(app, name: str) -> Locator:
    return app.page.locator("main table tbody tr").filter(has=app.page.locator("td", has_text=re.compile("^" + re.escape(name) + "$"))).first


@then("no ticket can be deleted")
def et_no_ticket_delete(app):
    expect(app.page.get_by_role("button", name="Delete ticket")).to_have_count(0)


@when(parsers.parse('I edit the ticket "{name}"'))
def et_edit_ticket(app, name):
    ticket_row(app, name).get_by_role("button", name="Edit ticket").click()
    expect(dialog(app)).to_be_visible()


@then(parsers.parse('the ticket dialog field "{label}" should be disabled'))
def et_dlg_field_disabled(app, label):
    expect(labelled(dialog(app), label)).to_be_disabled()


@then(parsers.parse('the ticket dialog field "{label}" should be enabled'))
def et_dlg_field_enabled(app, label):
    expect(labelled(dialog(app), label)).to_be_enabled()


@when(parsers.parse('I set the ticket dialog field "{label}" to "{value}"'))
def et_dlg_set(app, label, value):
    labelled(dialog(app), label).fill(value)
    app.page.wait_for_timeout(200)


@then(parsers.parse('the ticket dialog should say "{text}"'))
def et_dlg_says(app, text):
    expect(dialog(app).get_by_text(text, exact=False).first).to_be_visible()


@then(parsers.parse('the ticket dialog button "{label}" should be disabled'))
def et_dlg_btn_disabled(app, label):
    expect(dialog(app).get_by_role("button", name=label, exact=True)).to_be_disabled()


@when(parsers.parse('I confirm the dialog with "{label}"'))
def et_dlg_press(app, label):
    dialog(app).get_by_role("button", name=label, exact=True).click()
    app.settle(1000)


@when("I tick the early-bird option in the ticket dialog")
def et_dlg_tick_eb(app):
    dialog(app).get_by_label("Offer an early-bird price").check()


@then(parsers.parse('the ticket "{name}" should show quantity "{qty}"'))
def et_ticket_qty(app, name, qty):
    expect(ticket_row(app, name).locator("td").nth(2)).to_have_text(qty, timeout=15_000)


@then(parsers.parse('the ticket "{name}" should be greyed out'))
def et_ticket_paused(app, name):
    expect(ticket_row(app, name)).to_have_class(re.compile("text-gray-400"), timeout=15_000)


@then(parsers.parse('the ticket "{name}" should not be greyed out'))
def et_ticket_unpaused(app, name):
    expect(ticket_row(app, name)).not_to_have_class(re.compile("text-gray-400"), timeout=15_000)


@when(parsers.parse('I switch the ticket "{name}" to "{label}"'))
def et_ticket_btn(app, name, label):
    ticket_row(app, name).get_by_role("button", name=label, exact=True).click()
    app.settle(1000)


@when(parsers.parse('I note how many "{name}" tickets are sold'))
def et_note_sold(app, name):
    qty = int(ticket_row(app, name).locator("td").nth(2).inner_text())
    avail = int(ticket_row(app, name).locator("td").nth(3).inner_text())
    app.vars["sold"] = qty - avail


@when("I set the ticket quantity to one less than sold")
def et_qty_one_less(app):
    labelled(dialog(app), "Quantity").fill(str(max(0, app.vars["sold"] - 1)))
    app.page.wait_for_timeout(200)


# ---- Discount ------------------------------------------------------------------------------
def discount_form(app) -> Locator:
    return app.page.locator("div.max-w-xl").filter(has_text="Discount Name").last


def discount_card(app, name: str) -> Locator:
    return app.page.locator("div.rounded-xl.border").filter(has=app.page.locator("p.font-semibold", has_text=name)).first


@when("I open the new discount form")
def et_open_discount_form(app):
    if not app.page.get_by_placeholder("Enter discount name").count():
        app.page.get_by_role("button", name="Add Discount").click()
    expect(app.page.get_by_placeholder("Enter discount name")).to_be_visible()


@when(parsers.parse('I type the discount name "{name}"'))
def et_disc_name(app, name):
    app.page.get_by_placeholder("Enter discount name").fill(name)


@then(parsers.parse('the coupon code should read "{code}"'))
def et_disc_code(app, code):
    expect(app.page.get_by_placeholder("AUTO")).to_have_value(code)


@when(parsers.parse('I type the discount percent "{v}"'))
def et_disc_pct(app, v):
    app.page.get_by_placeholder("Enter discount %").fill(v)


@when(parsers.parse('I type the discount amount "{v}"'))
def et_disc_amt(app, v):
    app.page.get_by_placeholder("Enter discount amount").fill(v)


@then("the discount amount field should be disabled")
def et_disc_amt_disabled(app):
    expect(app.page.get_by_placeholder("Enter discount amount")).to_be_disabled()


@when(parsers.parse('I set the number of coupons to "{v}"'))
def et_disc_coupons(app, v):
    app.page.get_by_placeholder("coupons to be alloted").fill(v)


@when(parsers.parse('I set the maximum uses per buyer to "{v}"'))
def et_disc_per_user(app, v):
    app.page.get_by_placeholder("Unlimited").fill(v)


@when(parsers.parse('I set the discount validity to end before it starts'))
def et_disc_bad_range(app):
    form = discount_form(app)
    dates = form.locator("input[type=date]")
    dates.nth(1).fill(dates.nth(0).input_value())
    times = form.locator("input[type=time]")
    times.nth(0).fill("10:00")
    times.nth(1).fill("09:00")


@when(parsers.parse('I set the discount validity from today to {days:d} days from now'))
def et_disc_good_range(app, days):
    import datetime as dt
    form = discount_form(app)
    dates = form.locator("input[type=date]")
    today = dt.date.today()
    dates.nth(0).fill(today.isoformat())
    dates.nth(1).fill((today + dt.timedelta(days=days)).isoformat())
    times = form.locator("input[type=time]")
    times.nth(0).fill("00:00")
    times.nth(1).fill("22:00")


@then(parsers.parse('the discount "Save" button should be {state}'))
def et_disc_save_state(app, state):
    btn = discount_form(app).get_by_role("button", name="Save", exact=True)
    expect(btn).to_be_disabled() if state == "disabled" else expect(btn).to_be_enabled()


@when('I save the discount')
def et_disc_save(app):
    discount_form(app).get_by_role("button", name="Save", exact=True).click()
    app.settle(1200)


@then(parsers.parse('the discount "{name}" should show "{text}"'))
def et_disc_card_text(app, name, text):
    expect(discount_card(app, name)).to_contain_text(text, timeout=15_000)


@when(parsers.parse('I switch the discount "{name}" off'))
def et_disc_toggle(app, name):
    discount_card(app, name).get_by_role("switch").click()
    app.settle(1000)


@when(parsers.parse('I delete the discount "{name}"'))
def et_disc_delete(app, name):
    accept_next_dialog(app)
    discount_card(app, name).get_by_role("button", name="Delete discount").click()
    app.settle(1000)


@then(parsers.parse('the discount "{name}" should not be listed'))
def et_disc_gone(app, name):
    expect(app.page.locator("p.font-semibold", has_text=name)).to_have_count(0, timeout=15_000)


# ---- Check In ------------------------------------------------------------------------------
@when(parsers.parse('I open the check-in tab "{label}"'))
def et_checkin_tab(app, label):
    app.page.locator("main").get_by_role("button", name=label, exact=True).click()
    app.settle(800)


@when(parsers.parse('I name the gate "{name}"'))
def et_gate_name(app, name):
    labelled(app.page.locator("main"), "Gate Name").fill(name)


@when(parsers.parse('I assign the ticket type "{tt}" to it'))
def et_gate_assign(app, tt):
    app.page.locator("main").get_by_label(tt, exact=True).first.check()


@then(parsers.parse('the gate list should show "{text}"'))
def et_gate_count(app, text):
    app.expect_text(text)


@when(parsers.parse('I add the check-in staff "{name}" with mobile "{phone}" at gate "{gate}" at any time'))
def et_add_staff(app, name, phone, gate):
    main = app.page.locator("main")
    main.get_by_placeholder("Enter staff name").fill(name)
    main.get_by_placeholder("Enter mobile number").fill(phone)
    labelled(main, "Gate").select_option(label=gate)
    # Empty date and times = the code works on any day at any time (the defaults limit it to
    # the event date, 09:00-23:00).
    main.locator("input[type=date]").fill("")
    for t in main.locator("input[type=time]").all():
        t.fill("")
    main.get_by_role("button", name="Add Staff").click()
    app.settle(1200)


@then(parsers.parse('the staff "{name}" should be listed with a login code'))
def et_staff_listed(app, name):
    row = app.page.locator("main table tbody tr").filter(has_text=name).first
    expect(row).to_be_visible(timeout=15_000)
    code = row.locator("button.font-mono").inner_text().strip()
    assert len(code) >= 6, f"Unexpected login code {code!r}"
    app.vars["staff_code"] = code


@when("the staff member signs in to the check-in app with that code")
def et_staff_signs_in(app):
    # Same tab on purpose: in the GitHub Pages build each tab runs its own in-browser
    # database, so a login in a second tab would not be seen by this one.
    back = app.path
    app.go("/checkin")
    app.page.get_by_label("Access code").fill(app.vars["staff_code"])
    app.page.get_by_role("button", name="Continue").click()
    app.page.wait_for_url(re.compile(r".*/checkin/.+"), timeout=30_000)
    app.settle(1000)
    app.vars["staff_home"] = app.page.url
    app.go(back)
    app.settle(1000)


@then(parsers.parse('the live staff list should show "{name}" as "{state}"'))
def et_staff_state(app, name, state):
    item = app.page.locator("main button").filter(has_text=name).filter(has_text=state).first
    expect(item).to_be_visible(timeout=20_000)


@then(parsers.parse('the entry point "{gate}" should show "{state}"'))
def et_gate_state(app, gate, state):
    row = app.page.locator("main div.flex.items-center.gap-3.py-3").filter(has=app.page.locator("p", has_text=re.compile("^" + re.escape(gate) + "$"))).first
    expect(row).to_contain_text(state, timeout=20_000)


# ---- Settings / cancellation ---------------------------------------------------------------
@then("there should be no visibility switch")
def et_no_visibility_switch(app):
    expect(app.page.locator("main").get_by_role("switch")).to_have_count(0)
    expect(app.page.locator("main input[type=checkbox]")).to_have_count(0)


@when("I open the cancel event form")
def et_open_cancel(app):
    app.page.locator("main").get_by_role("button", name="Cancel Event").click()
    expect(dialog(app)).to_be_visible()


@when(parsers.parse('I choose the cancellation reason "{reason}"'))
def et_cancel_reason(app, reason):
    sel = dialog(app).locator("select")
    if reason == "first":
        sel.select_option(index=1)
    else:
        sel.select_option(label=reason)


@when(parsers.parse('I describe the cancellation as "{text}"'))
def et_cancel_desc(app, text):
    dialog(app).get_by_placeholder("Please provide more details about the cancellation...").fill(text)


@when(parsers.parse('I attach the file "{name}" to the cancellation'))
def et_cancel_attach(app, name):
    path = make_png(name) if name.lower().endswith(".png") else make_file(name)
    dialog(app).locator("input[type=file]").set_input_files(path)
    app.settle(400)


@then(parsers.parse('the cancellation "{label}" button should be {state}'))
def et_cancel_btn(app, label, state):
    btn = dialog(app).get_by_role("button", name=label, exact=True)
    expect(btn).to_be_disabled() if state == "disabled" else expect(btn).to_be_enabled()


@when("I submit the cancellation request")
def et_cancel_submit(app):
    dialog(app).get_by_role("button", name="Submit Request").click()
    app.settle(1500)


@then("my cancellation request should show its CR request ID")
def et_cancel_rid(app):
    expect(app.page.locator("main").get_by_text(re.compile(r"Request ID: CR-\d{5}"))).to_be_visible(timeout=15_000)



# ---- offline tickets: own quantity, regular price -------------------------------------------
def ticket_cell(app, name: str, col: str) -> Locator:
    return ticket_row(app, name).locator(f"td[data-col='{col}']")


@when(parsers.parse('I note the "{name}" ticket\'s price and availability'))
def et_note_ticket(app, name):
    row = ticket_row(app, name)
    expect(row).to_be_visible(timeout=15_000)
    app.vars["tt_price"] = row.locator("td").nth(1).inner_text().strip()
    app.vars["tt_available"] = ticket_cell(app, name, "available").inner_text().strip()


@when(parsers.parse('I add {qty:d} offline tickets of the type "{name}"'))
def et_add_offline_of(app, qty, name):
    app.page.get_by_role("button", name="Add offline ticket").click()
    panel = app.page.locator("div.fixed.inset-0").filter(has_text="Add Offline Ticket").last
    expect(panel).to_be_visible()
    date_sel = labelled(panel, "Select Event Date")
    if date_sel.is_enabled() and date_sel.locator("option").count() > 1:
        date_sel.select_option(index=1)
    types = labelled(panel, "Select Ticket Type")
    opt = types.locator("option", has_text=re.compile("^" + re.escape(name) + " · "))
    types.select_option(opt.first.get_attribute("value"))
    app.vars["offline_option"] = opt.first.inner_text()
    for _ in range(qty - 1):
        panel.get_by_role("button", name="Increase").click()
    panel.get_by_role("button", name="Add Ticket").click()
    app.settle(1500)


@then(parsers.parse('the offline ticket type choice should show the regular price of "{name}"'))
def et_offline_option_price(app, name):
    price = int(float(app.vars["tt_price"].replace(",", "")))
    assert f"₹{price:,}".replace(",", ",") in app.vars["offline_option"] or f"₹{price}" in app.vars["offline_option"], app.vars["offline_option"]


@then("every offline ticket should cost the noted regular price")
def et_offline_prices(app):
    price = int(float(app.vars["tt_price"].replace(",", "")))
    cells = offline_rows(app).locator("td[data-col='price']")
    n = cells.count()
    assert n > 0
    for i in range(n):
        txt = cells.nth(i).inner_text().replace(",", "").replace("₹", "").strip()
        assert txt and float(txt) == price, f"offline ticket {i + 1} costs {cells.nth(i).inner_text()!r}, expected ₹{price}"


@then(parsers.parse('the "{name}" ticket\'s availability should be unchanged'))
def et_avail_unchanged(app, name):
    expect(ticket_cell(app, name, "available")).to_have_text(app.vars["tt_available"], timeout=15_000)


# ---- early bird taken from the quantity -----------------------------------------------------
@when("I open the Tickets tab of this event")
def et_open_tickets_of_new(app):
    m = re.search(r"/organizer/events/(\d+)", app.page.url)
    assert m, app.page.url
    app.go(f"/organizer/events/{m.group(1)}/tickets")
    expect(app.page.get_by_role("heading", name="Tickets")).to_be_visible(timeout=30_000)
    app.settle(800)


@then(parsers.parse('the ticket "{name}" should show quantity "{qty}" and available "{avail}"'))
def et_ticket_qty_avail(app, name, qty, avail):
    expect(ticket_cell(app, name, "qty")).to_contain_text(qty, timeout=15_000)
    assert ticket_cell(app, name, "qty").inner_text().split("\n")[0].strip() == qty, ticket_cell(app, name, "qty").inner_text()
    expect(ticket_cell(app, name, "available")).to_have_text(avail)


@then(parsers.parse('the ticket "{name}" early-bird column should say "{text}"'))
def et_ticket_eb(app, name, text):
    expect(ticket_cell(app, name, "eb-qty")).to_contain_text(text)


@then(parsers.parse('the ticket "{name}" quantity should note "{text}"'))
def et_ticket_qty_note(app, name, text):
    expect(ticket_cell(app, name, "qty")).to_contain_text(text)
