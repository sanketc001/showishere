"""Steps for the organizer feedback of 22 Dec: free events with a Free or Premium package, the
Premium package payment (₹500 + 18% GST), the mandatory minimum age, the city list, the wizard
step bar, seat counts in the seat map creator, seat map zoom and choosing seats when booking.
"""
from __future__ import annotations

import re

from playwright.sync_api import Locator, expect
from pytest_bdd import parsers, then, when

from steps.event_tabs_steps import dialog, labelled
from steps.seatmap_steps import cat_rows, editor, public_map
from steps.wizard_steps import card, fill_sale_dates


# ---- package chooser (wizard, Seat Map & Ticket) --------------------------------------------
def chooser(app) -> Locator:
    return app.page.get_by_role("dialog").filter(has=app.page.get_by_test_id("package-chooser"))


@then("the package dialog should be open")
def pk_open(app):
    expect(chooser(app)).to_be_visible(timeout=15_000)


@then("the package dialog should have no close button")
def pk_no_close(app):
    expect(chooser(app).get_by_role("button", name="Close")).to_have_count(0)
    app.page.keyboard.press("Escape")
    app.page.wait_for_timeout(300)
    expect(chooser(app)).to_be_visible()


@then(parsers.parse('the package dialog button "{label}" should be disabled'))
def pk_btn_disabled(app, label):
    expect(chooser(app).get_by_role("button", name=label, exact=True)).to_be_disabled()


@then(parsers.parse('the package comparison should list "{facility}" as "{free}" for Free and "{premium}" for Premium'))
def pk_compare(app, facility, free, premium):
    row = chooser(app).get_by_test_id("package-comparison").locator("tr").filter(has_text=facility).first
    cells = row.locator("td")
    for i, want in ((1, free), (2, premium)):
        cell = cells.nth(i)
        if want in ("yes", "no"):
            expect(cell.get_by_label("Included" if want == "yes" else "Not included")).to_have_count(1)
        else:
            expect(cell).to_have_text(want)


@when(parsers.parse('I pick the "{name}" package and proceed'))
def pk_pick(app, name):
    d = chooser(app)
    d.get_by_test_id(f"package-{name.lower()}").click()
    d.get_by_role("button", name="Proceed", exact=True).click()
    expect(chooser(app)).to_have_count(0, timeout=15_000)
    app.settle(800)


@then(parsers.parse('the wizard should show the "{name}" package'))
def pk_badge(app, name):
    expect(card(app).get_by_test_id("package-badge")).to_contain_text(name, timeout=15_000)


@then(parsers.parse('the seat map mode "{label}" should not be offered'))
def pk_no_seat_mode(app, label):
    expect(card(app).get_by_label(label, exact=True)).to_have_count(0)


@then(parsers.parse('the seat map mode "{label}" should be offered'))
def pk_seat_mode(app, label):
    expect(card(app).get_by_label(label, exact=True)).to_have_count(1)


@when(parsers.parse('I fill the free ticket "{name}" with quantity {qty}'))
def pk_fill_free_ticket(app, name, qty):
    d = dialog(app)
    labelled(d, "Ticket name").fill(name)
    expect(labelled(d, "Price (₹)")).to_be_disabled()
    labelled(d, "Quantity").fill(qty)
    fill_sale_dates(d)


@then("I cannot add another ticket type")
def pk_no_add_ticket(app):
    expect(card(app).get_by_role("button", name="Add ticket type")).to_have_count(0)


@when("I note the event I am creating")
def pk_note_event(app):
    m = re.search(r"/organizer/events/(\d+)", app.page.url)
    assert m, app.page.url
    app.vars["event_id"] = int(m.group(1))


@then(parsers.parse('the page should say "{text}" for the Free package'))
def pk_free_note(app, text):
    expect(app.page.get_by_test_id("free-package-note").filter(visible=True).first).to_contain_text(text, timeout=15_000)


@then(parsers.parse('the gate name should be fixed to "{name}"'))
def pk_gate_fixed(app, name):
    f = labelled(app.page.locator("main"), "Gate Name")
    expect(f).to_be_disabled()
    expect(f).to_have_value(name)


# ---- Premium payment -------------------------------------------------------------------------
@then(parsers.parse('the package payment should show "{label}" of "{amount}"'))
def pk_fee_row(app, label, amount):
    fee = dialog(app).get_by_test_id("package-fee")
    expect(fee.locator("tr").filter(has_text=label).first).to_contain_text(amount)


@then(parsers.parse('the package payment should not show "{label}"'))
def pk_fee_no_row(app, label):
    expect(dialog(app).get_by_test_id("package-fee").locator("tr").filter(has_text=label)).to_have_count(0)


@when("I press Submit for approval in the preview")
def pk_press_submit(app):
    dialog(app).get_by_role("button", name="Submit for approval").click()
    expect(app.page.get_by_role("dialog").filter(has_text="Pay for the Premium package")).to_be_visible(timeout=15_000)


@when(parsers.parse('I pay the package fee with the UPI ID "{upi}"'))
def pk_pay(app, upi):
    d = app.page.get_by_role("dialog").filter(has_text="Pay for the Premium package")
    d.get_by_placeholder("name@bank").fill(upi)
    d.get_by_role("button", name=re.compile(r"^Pay ")).click()
    app.page.wait_for_url(re.compile(r".*/organizer/events/?$"), timeout=60_000)
    app.settle(500)


# ---- Event Features: minimum age -------------------------------------------------------------
# ("I set the minimum age to ..." lives in wizard_steps.)


# ---- Date & Venue: city list ------------------------------------------------------------------
@then(parsers.parse('the city list should offer "{names}"'))
def pk_cities(app, names):
    opts = labelled(card(app), "City").locator("option").all_inner_texts()
    for n in (x.strip() for x in names.split(",")):
        assert n in opts, f"{n} not in the city list ({len(opts)} options)"


@then("the city list should be in alphabetical order")
def pk_cities_sorted(app):
    opts = labelled(card(app), "City").locator("option").all_inner_texts()[1:]
    assert opts == sorted(opts, key=str.lower), opts[:10]


# ---- wizard step bar ---------------------------------------------------------------------------
@then("the current wizard step tab should have no background or side border")
def pk_tab_plain(app):
    tab = app.page.locator("header nav[aria-label='Event steps'] button[aria-current=step]")
    expect(tab).to_have_count(1)
    style = tab.evaluate("el => { const s = getComputedStyle(el); return [s.backgroundColor, s.borderLeftWidth] }")
    assert style[0] in ("rgba(0, 0, 0, 0)", "transparent") and style[1] == "0px", style
    expect(tab.locator("span").first).to_have_class(re.compile("bg-accent"))


@then(parsers.parse('the phone step bar should show only "{label}"'))
def pk_phone_tabs(app, label):
    tabs = app.page.locator("nav[aria-label='Event steps']").filter(visible=True).first.locator("button")
    expect(tabs).to_have_count(1)
    expect(tabs.first).to_contain_text(label)


@then("the wizard should not scroll sideways")
def pk_main_no_scroll(app):
    over = app.page.evaluate("(() => { const m = document.querySelector('main'); return m ? m.scrollWidth - m.clientWidth : 0 })()")
    assert over <= 1, f"The wizard is {over}px wider than the screen"


# ---- seat map creator: seats marked out of the ticket quantity ----------------------------------
@then(parsers.parse('the seat map creator should show "{text}" for "{name}"'))
def pk_cat_count(app, text, name):
    row = cat_rows(app).filter(has=editor(app).locator(".tree-row-name", has_text=name)).first
    expect(row.get_by_test_id("cat-seat-count")).to_have_text(text, timeout=15_000)


# ---- seat map zoom ------------------------------------------------------------------------------
@when(parsers.parse('I zoom the event seat map in {n:d} times'))
def pk_zoom_in(app, n):
    for _ in range(n):
        public_map(app).get_by_role("button", name="Zoom in").click()
        app.page.wait_for_timeout(150)


@when("I zoom the event seat map out")
def pk_zoom_out(app):
    public_map(app).get_by_role("button", name="Zoom out").click()
    app.page.wait_for_timeout(150)


@then(parsers.parse('the event seat map should be zoomed to {z}x'))
def pk_zoomed(app, z):
    expect(public_map(app).locator("[data-zoom]")).to_have_attribute("data-zoom", z)


def wheel_seat_centre(app) -> tuple[float, float]:
    b = app.page.locator(f"[data-testid=seat-map] [data-seat^='{app.vars['wheel_seat']}'] > rect").first.bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


@when(parsers.parse('I scroll the mouse wheel up over seat {seat:d} of row "{row}" in the seat map'))
def pk_wheel_in(app, seat, row):
    wheel_in_over(app, f"Row {row} · Seat {seat} ·")


@when(parsers.parse('I scroll the mouse wheel up over a free "{category}" seat'))
def pk_wheel_in_free(app, category):
    # A seat in the middle of the free ones, so the zoomed map has room to move every way.
    seats = seat_page_map(app).locator(f"[data-state=free][data-seat*='· {category} ·']")
    label = seats.nth(seats.count() // 2).get_attribute("data-seat")
    wheel_in_over(app, " · ".join(label.split(" · ")[:2]) + " ·")


def wheel_in_over(app, seat: str) -> None:
    app.vars["wheel_seat"] = seat
    seat_page_map(app).scroll_into_view_if_needed()
    app.page.wait_for_timeout(400)
    app.vars["wheel_at"] = wheel_seat_centre(app)
    app.page.mouse.move(*app.vars["wheel_at"])
    for _ in range(3):
        app.page.mouse.wheel(0, -100)
        app.page.wait_for_timeout(150)


@then("the seat map should be zoomed in")
def pk_wheel_zoomed(app):
    z = float(seat_page_map(app).locator("[data-zoom]").get_attribute("data-zoom"))
    assert z > 1.5, f"zoomed to {z}x"


@then("that seat should still be under the mouse pointer")
def pk_wheel_anchor(app):
    (x, y), (px, py) = wheel_seat_centre(app), app.vars["wheel_at"]
    assert abs(x - px) <= 4 and abs(y - py) <= 4, f"seat at {x:.0f},{y:.0f}, pointer at {px:.0f},{py:.0f}"


@when(parsers.parse("I drag the seat map by {dx:d} px left and {dy:d} px up"))
def pk_drag(app, dx, dy):
    # The press starts on the seat, so a drag that also picked it would show.
    x, y = app.vars["drag_from"] = wheel_seat_centre(app)
    app.page.mouse.move(x, y)
    app.page.mouse.down()
    app.page.mouse.move(x - dx, y - dy, steps=8)
    app.page.mouse.up()
    app.page.wait_for_timeout(200)


@then(parsers.parse("the seat map should have moved by {dx:d} px left and {dy:d} px up"))
def pk_dragged(app, dx, dy):
    (x, y), (fx, fy) = wheel_seat_centre(app), app.vars["drag_from"]
    assert abs(fx - x - dx) <= 3 and abs(fy - y - dy) <= 3, f"moved {fx - x:.0f} left, {fy - y:.0f} up"


@when("I scroll the mouse wheel down over the seat map until it is fully zoomed out")
def pk_wheel_out(app):
    view = seat_page_map(app).locator("[data-zoom]")
    for _ in range(15):
        if view.get_attribute("data-zoom") == "1":
            break
        app.page.mouse.wheel(0, 100)
        app.page.wait_for_timeout(150)


@when("I click that seat in the zoomed seat map")
def pk_click_zoomed(app):
    app.page.mouse.click(*wheel_seat_centre(app))
    app.page.wait_for_timeout(200)


@then("that seat should not be picked")
def pk_seat_not_picked(app):
    expect(seat_page_map(app).locator(f"[data-seat^='{app.vars['wheel_seat']}']")).not_to_have_attribute("data-state", "picked")


@then("that seat should be picked")
def pk_seat_picked(app):
    expect(seat_page_map(app).locator(f"[data-seat^='{app.vars['wheel_seat']}']")).to_have_attribute("data-state", "picked")


# ---- booking: choose your seats -----------------------------------------------------------------
def seat_page_map(app) -> Locator:
    return app.page.get_by_test_id("seat-map").first


@then("I should be asked to choose my seats")
def pk_on_seats(app):
    expect(app.page.get_by_role("heading", name="Choose Your Seats")).to_be_visible(timeout=30_000)
    expect(seat_page_map(app)).to_be_visible()


@when(parsers.parse('I pick {n:d} free "{category}" seat'))
@when(parsers.parse('I pick {n:d} free "{category}" seats'))
def pk_pick_seats(app, n, category):
    seats = seat_page_map(app).locator(f"[data-state=free][data-seat*='· {category} ·']")
    picked = []
    for _ in range(n):
        s = seats.first
        picked.append(s.get_attribute("data-seat-key"))
        s.click()
        app.page.wait_for_timeout(200)
    app.vars["picked_seats"] = picked


@then(parsers.parse('the seat count for "{category}" should read "{text}"'))
def pk_need(app, category, text):
    expect(app.page.get_by_test_id("seat-needs")).to_contain_text(f"{category}: {text}")


@then(parsers.parse('no more "{category}" seats can be picked'))
def pk_no_more(app, category):
    expect(seat_page_map(app).locator(f"[data-state=free][data-seat*='· {category} ·']")).to_have_count(0)


@then(parsers.parse('"{category}" seats should not be pickable'))
def pk_not_pickable(app, category):
    expect(seat_page_map(app).locator(f"[data-state=free][data-seat*='· {category} ·']")).to_have_count(0)


@then("some seats should already be booked")
def pk_some_taken(app):
    expect(seat_page_map(app).locator("[data-state=taken]").first).to_be_visible()


@then("the picked seats should be shown in the booking bar")
def pk_bar_seats(app):
    bar = app.page.get_by_test_id("picked-seats")
    for k in app.vars["picked_seats"]:
        expect(bar).to_contain_text(k)


@then("the order summary should list the picked seats")
def pk_summary_seats(app):
    for k in app.vars["picked_seats"]:
        expect(app.page.get_by_text(re.compile(r"Seats?: .*" + re.escape(k))).first).to_be_visible()


@then("the confirmation should list the picked seats")
def pk_confirm_seats(app):
    for k in app.vars["picked_seats"]:
        expect(app.page.get_by_text(k, exact=False).first).to_be_visible(timeout=30_000)
