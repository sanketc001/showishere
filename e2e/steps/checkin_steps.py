"""Steps for the staff check-in app (/checkin) and the organizer's Check In tab.

Seeded data: "Ganer Pahar – Live in Concert" (Bengal Wave, today) has two staff members:
  Asim  - code 1265485AS - Gate 1 - VIP, Diamond, Regular
  Bishu - code 1265485BI - Gate 2 - Premium
About a third of its tickets are already checked in.
"""
from __future__ import annotations

import re

from playwright.sync_api import expect
from pytest_bdd import given, parsers, then, when

from support import personas

CHECKIN_EVENT = "Ganer Pahar – Live in Concert"
STAFF = {"Asim": personas.STAFF_CODE_GATE1, "Bishu": personas.STAFF_CODE_GATE2}


# ---- helpers ---------------------------------------------------------------------------------
def staff_login(app, code: str):
    app.go("/checkin")
    field = app.page.get_by_label("Access code")
    expect(field).to_be_visible(timeout=60_000)
    field.fill(code)
    app.page.get_by_role("button", name=re.compile("Continue")).click()
    app.settle(800)


def record_navigations(app):
    """Remember every client-side route change, so a ticket code passed in ?code= can be read back."""
    app.page.evaluate(
        """() => { if (window.__navLog) return; window.__navLog = [];
                   const push = history.pushState.bind(history);
                   history.pushState = (s, t, u) => { window.__navLog.push(String(u)); return push(s, t, u) } }"""
    )


def last_code(app) -> str:
    log = app.page.evaluate("window.__navLog || []")
    for u in reversed(log):
        m = re.search(r"[?&]code=([^&]+)", u)
        if m:
            return m.group(1)
    raise AssertionError(f"No ticket code seen in navigation: {log}")


def tab(app, name: str):
    app.page.locator("nav").get_by_role("link", name=name).click()
    app.settle(800)


# ---- staff login -----------------------------------------------------------------------------
@given("I open the staff check-in app")
@when("I open the staff check-in app")
def open_checkin(app):
    app.go("/checkin")
    expect(app.page.get_by_label("Access code")).to_be_visible(timeout=60_000)


@when(parsers.parse('I enter the access code "{code}"'))
def enter_code(app, code):
    app.page.get_by_label("Access code").fill(code)


@when("I continue with the access code")
def continue_code(app):
    app.page.get_by_role("button", name=re.compile("Continue")).click()
    app.settle(800)


@then(parsers.parse('the check-in app should say "{text}"'))
def checkin_alert(app, text):
    expect(app.page.get_by_role("alert").filter(has_text=text).first).to_be_visible(timeout=20_000)


@given(parsers.parse("staff member {name} is signed in to the check-in app"))
@when(parsers.parse("staff member {name} signs in to the check-in app"))
def staff_signed_in(app, name):
    staff_login(app, STAFF[name])
    expect(app.page.get_by_text(f"Hello, {name}")).to_be_visible(timeout=30_000)
    record_navigations(app)


@then(parsers.parse('the staff home should greet {name} at "{gate}"'))
def staff_home(app, name, gate):
    expect(app.page.get_by_text(f"Hello, {name}")).to_be_visible(timeout=30_000)
    expect(app.page.get_by_text(f"Staff · {gate}")).to_be_visible()


@then("the staff home should show the event and the scanner")
def staff_home_event(app):
    expect(app.page.get_by_role("heading", name=CHECKIN_EVENT)).to_be_visible(timeout=30_000)
    expect(app.page.get_by_text("Scanner Ready")).to_be_visible()
    expect(app.page.get_by_text(re.compile(r"\d+ tickets synced"))).to_be_visible()


@then(parsers.parse('the staff access should list "{types}"'))
def staff_access(app, types):
    section = app.page.locator("section", has_text="YOUR ACCESS")
    for t in [x.strip() for x in types.split(",")]:
        expect(section.get_by_text(t, exact=True)).to_be_visible()


@then(parsers.parse('the staff access should not list "{t}"'))
def staff_no_access(app, t):
    section = app.page.locator("section", has_text="YOUR ACCESS")
    expect(section.get_by_text(t, exact=True)).to_have_count(0)


@when("I sync the tickets")
def sync(app):
    app.page.get_by_role("button", name="Sync tickets").click()
    app.settle(800)


@when("I log out of the check-in app")
def staff_logout(app):
    app.go("/checkin/home")
    app.page.get_by_role("button", name="Log out").click()
    app.settle(800)


@then("the access code screen should be shown")
def code_screen(app):
    expect(app.page.get_by_label("Access code")).to_be_visible(timeout=20_000)
    expect(app.page.get_by_text("Staff Check-In")).to_be_visible()


@when(parsers.parse('I open the check-in page "{path}" directly'))
def open_checkin_path(app, path):
    app.go(path)
    app.settle(800)


# ---- tabs -------------------------------------------------------------------------------------
@when(parsers.parse('I open the "{name}" tab of the check-in app'))
def open_tab(app, name):
    tab(app, name)


@when("I tap Scanner Ready")
def tap_scanner(app):
    app.page.get_by_text("Scanner Ready").click()
    app.settle(800)


@then("the scanner should offer manual code entry")
def scanner_manual(app):
    expect(app.page.get_by_text("Or enter Code Manually")).to_be_visible(timeout=20_000)
    expect(app.page.get_by_label("Ticket code")).to_be_visible()


@then("the live count should show totals and progress")
def live_totals(app):
    expect(app.page.get_by_role("heading", name="Live Check-in Count")).to_be_visible(timeout=20_000)
    for label in ("Total Attendees", "Remaining", "Progress"):
        expect(app.page.locator("p", has_text=re.compile("^" + label + "$")).first).to_be_visible()
    expect(app.page.get_by_text("Recent Activity")).to_be_visible()


@when("I remember the live checked-in count")
def remember_count(app):
    app.settle(1000)
    app.vars["remaining"] = int(app.page.locator("dd").nth(1).inner_text().replace(",", ""))


@then("the live count should show one ticket fewer remaining")
def count_dropped(app):
    expect(app.page.locator("dd").nth(1)).to_have_text(str(app.vars["remaining"] - 1), timeout=20_000)


# ---- activity ---------------------------------------------------------------------------------
@when(parsers.parse('I filter the activity by "{label}"'))
def filter_activity(app, label):
    app.page.get_by_role("button", name=re.compile("^" + re.escape(label))).click()
    app.settle(800)


@then(parsers.parse('every attendee in the activity list should be "{state}"'))
def all_state(app, state):
    rows = app.page.locator("main ul li")
    expect(rows.first).to_be_visible(timeout=20_000)
    n = rows.count()
    texts = rows.all_inner_texts()
    assert n > 0 and all(state in t for t in texts), f"Not all {n} rows are {state}: {texts[:3]}"


@when(parsers.parse('I search the activity for "{q}"'))
def search_activity(app, q):
    app.page.get_by_label("Search attendees").fill(q)
    app.page.wait_for_timeout(1200)
    app.settle(600)


@then("the activity list should say no attendees were found")
def no_attendees(app):
    expect(app.page.get_by_text("No attendees found.")).to_be_visible(timeout=20_000)


@then(parsers.parse('the activity filters should show counts for "{labels}"'))
def filter_counts(app, labels):
    for label in [x.strip() for x in labels.split(",")]:
        expect(app.page.get_by_role("button", name=re.compile(re.escape(label) + r" \(\d+\)"))).to_be_visible(timeout=20_000)


@when("I tap the first pending attendee")
def tap_pending(app):
    filter_activity(app, "Pending")
    row = app.page.locator("main ul li button").first
    expect(row).to_be_visible(timeout=20_000)
    app.vars["attendee"] = row.locator("p").first.inner_text().strip()
    row.click()
    app.settle(1200)
    app.vars["code"] = last_code(app)


# ---- verifying tickets --------------------------------------------------------------------------
@then("the ticket should be verified and waiting for entry")
def pending_view(app):
    expect(app.page.get_by_text("Check In Pending")).to_be_visible(timeout=20_000)
    expect(app.page.get_by_text("Ticket Verified", exact=True)).to_be_visible()
    expect(app.page.get_by_text(CHECKIN_EVENT).first).to_be_visible()


@when("I allow entry")
def allow(app):
    app.page.get_by_role("button", name=re.compile("ALLOW ENTRY")).click()
    app.settle(800)


@then("the attendee should be checked in successfully")
def success(app):
    expect(app.page.get_by_text("Checked In Successfully")).to_be_visible(timeout=20_000)
    if app.vars.get("attendee"):
        expect(app.page.get_by_text(app.vars["attendee"]).first).to_be_visible()


@when("I scan the next ticket")
def scan_next(app):
    app.page.get_by_role("button", name="Scan next ticket").click()
    app.settle(600)


@when("I flag the ticket")
def flag(app):
    app.page.get_by_role("button", name=re.compile("Flag")).click()
    app.settle(600)


@when(parsers.parse('I enter the ticket code "{code}" manually'))
def manual_code(app, code):
    app.go("/checkin/scan") if "/checkin/scan" not in app.page.url else None
    app.page.get_by_label("Ticket code").fill(code)
    app.page.get_by_role("button", name="Verify").click()
    app.settle(1000)


@when("I enter the same ticket code manually")
def manual_same(app):
    manual_code(app, app.vars["code"])


@then(parsers.parse('the scanner should warn "{head}"'))
def scanner_alert(app, head):
    expect(app.page.get_by_role("alert").filter(has_text=head).first).to_be_visible(timeout=20_000)


@then("the Verify button should stay disabled until a code is typed")
def verify_disabled(app):
    expect(app.page.get_by_role("button", name="Verify")).to_be_disabled()
    app.page.get_by_label("Ticket code").fill("x")
    expect(app.page.get_by_role("button", name="Verify")).to_be_enabled()
    expect(app.page.get_by_label("Ticket code")).to_have_value("X")
    app.page.get_by_label("Ticket code").fill("")


@when("I take a pending ticket code from Gate 1 and sign in as Bishu")
def gate1_code_then_bishu(app):
    tap_pending(app)
    expect(app.page.get_by_text("Check In Pending")).to_be_visible(timeout=20_000)
    app.page.get_by_role("button", name="Back").click()
    staff_logout(app)
    staff_signed_in(app, "Bishu")


# ---- organizer view ------------------------------------------------------------------------------
@when("I open the Check In tab of the check-in event as the organizer")
def org_checkin_tab(app):
    from steps.admin_steps import org_login
    org_login(app, personas.BENGAL_WAVE)
    app.go("/organizer/events")
    app.page.get_by_text(CHECKIN_EVENT, exact=True).filter(visible=True).first.click()
    app.page.wait_for_url(re.compile(r".*/organizer/events/\d+.*"), timeout=30_000)
    path = re.search(r"/organizer/events/\d+", app.page.url).group(0)
    app.go(path + "/checkin")
    app.settle(1500)
    # The live view (gates + staff online) is on the "Overview" sub-tab of Check In.
    app.page.get_by_role("tab", name="Overview").or_(app.page.get_by_role("button", name="Overview", exact=True)).first.click()
    app.settle(1000)


@then(parsers.parse("the organizer should see staff {name} as {state}"))
def staff_state(app, name, state):
    row = app.page.locator("section", has_text="Live Staffs").get_by_role("button").filter(has_text=name).first
    expect(row).to_be_visible(timeout=30_000)
    expect(row).to_contain_text(state)


@then(parsers.parse('the organizer should see "{gate}" as {state}'))
def gate_state(app, gate, state):
    row = app.page.locator("section", has_text="Entry Points").locator("div.flex", has_text=gate).first
    expect(row).to_contain_text(state, timeout=30_000)
