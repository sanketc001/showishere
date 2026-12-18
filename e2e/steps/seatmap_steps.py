"""Steps for the seat map: the built-in seat map creator (public/seat-editor, opened full screen
from the wizard's "Seat Map & Ticket" step), the attendee preview in the wizard and the
"View Seat Map" dialog on the public event page.

The creator is a separate page in an <iframe title="Seat map editor">; it talks to the portal
with postMessage. Seeded layouts kept on the server: "Mahajati Sadan – Main hall" (8 rows x 14,
112 seats: VIP, Gold, Regular, 2 wheelchair) and "Rabindra Sadan – Auditorium" (10 x 16).
Seeded live events at those venues already have the layout as their seat map.
"""
from __future__ import annotations

import re

from playwright.sync_api import FrameLocator, Locator, expect
from pytest_bdd import parsers, then, when

from steps.event_tabs_steps import dialog


def creator(app) -> Locator:
    return app.page.get_by_role("dialog", name="Seat Map Creator")


def editor(app) -> FrameLocator:
    return app.page.frame_locator("iframe[title='Seat map editor']")


def preview(app) -> Locator:
    return app.page.locator("main div.card").first.get_by_test_id("seat-map")


def seat_count(map_: Locator) -> int:
    return map_.locator("[data-seat]").count()


# ---- wizard: seat map section ------------------------------------------------------------
@then("the seat map section should have no image upload")
def sm_no_image_upload(app):
    card = app.page.locator("main div.card").first
    expect(card.get_by_text("Seat map image")).to_have_count(0)
    expect(card.locator("input[type=file][accept='image/*']")).to_have_count(0)
    expect(card.locator("input[type=file][accept*='json']")).to_have_count(1)


@then("the seat map preview should be empty")
def sm_preview_empty(app):
    card = app.page.locator("main div.card").first
    expect(card.get_by_test_id("seat-map-empty")).to_be_visible(timeout=15_000)
    expect(card.get_by_test_id("seat-map")).to_have_count(0)


@when("I open the seat map creator")
def sm_open(app):
    card = app.page.locator("main div.card").first
    card.get_by_role("button", name=re.compile(r"^(Open Seat Map Creator|Edit seat map)$")).click()
    expect(creator(app)).to_be_visible()
    expect(editor(app).locator("#sih-use-plan")).to_be_visible(timeout=30_000)


@then("the seat map creator should be open without its welcome dialog")
def sm_open_no_welcome(app):
    expect(editor(app).locator("#modal-backdrop")).to_be_hidden()
    expect(editor(app).get_by_text("Welcome to the ShowIsHere seating map editor!")).to_be_hidden()


def venue_input(app) -> Locator:
    return editor(app).locator("input[placeholder='e.g. Grand Theater']")


@then(parsers.parse('the seat map creator should show the venue name "{name}"'))
def sm_venue(app, name):
    expect(venue_input(app)).to_have_value(name, timeout=15_000)


@when("I open the saved layouts in the seat map creator")
def sm_open_saved(app):
    editor(app).locator("#btn-load").click()
    expect(editor(app).locator("#sih-template-list")).to_be_visible()


@then(parsers.parse('the seat map creator should offer the saved layout "{name}"'))
def sm_offers(app, name):
    expect(editor(app).locator(".sih-template", has_text=name)).to_be_visible(timeout=15_000)


@when(parsers.parse('I load the saved layout "{name}" in the seat map creator'))
def sm_load(app, name):
    tpl = editor(app).locator(".sih-template", has_text=name)
    if not tpl.is_visible():
        sm_open_saved(app)
    tpl.click()
    expect(editor(app).locator("#modal-backdrop")).to_be_hidden()
    app.page.wait_for_timeout(500)


@then(parsers.parse("the seat map creator should show {n:d} seats"))
def sm_creator_seats(app, n):
    expect(editor(app).locator("#zones-layer .seat-group")).to_have_count(n, timeout=15_000)


@when("I use the seat map from the creator")
def sm_use(app):
    editor(app).locator("#sih-use-plan").click()


@when("I close the seat map creator")
def sm_close(app):
    app.page.get_by_role("button", name="Close seat map creator").click()


@then("the seat map creator should be closed")
def sm_closed(app):
    expect(creator(app)).to_have_count(0, timeout=15_000)


@then(parsers.parse("the seat map preview should show {n:d} seats"))
def sm_preview_seats(app, n):
    expect(preview(app).locator("[data-seat]")).to_have_count(n, timeout=15_000)


@then(parsers.parse('the seat map preview legend should list "{names}"'))
def sm_preview_legend(app, names):
    for name in [x.strip() for x in names.split(",")]:
        expect(preview(app).locator("span", has_text=re.compile("^" + re.escape(name))).first).to_be_visible()


def point_at(app, map_: Locator, seat: int, row: str) -> None:
    target = map_.locator(f"[data-seat^='Row {row} · Seat {seat} ·']").first
    target.hover()
    app.page.wait_for_timeout(200)


@when(parsers.parse('I point at seat {seat:d} of row "{row}" in the seat map preview'))
def sm_point_preview(app, seat, row):
    point_at(app, preview(app), seat, row)


@then(parsers.parse('the seat map tooltip should say "{text}"'))
def sm_tooltip(app, text):
    expect(app.page.get_by_role("tooltip").filter(has_text=text).first).to_be_visible(timeout=5_000)


@when("I remove the seat map")
def sm_remove(app):
    app.page.locator("main div.card").first.get_by_role("button", name="Remove seat map").click()
    app.settle(800)


# ---- public event page --------------------------------------------------------------------
def public_map(app) -> Locator:
    return dialog(app).get_by_test_id("seat-map")


@when("I open the seat map of the event")
def sm_public_open(app):
    app.page.get_by_role("button", name="View Seat Map").filter(visible=True).first.click()
    expect(public_map(app)).to_be_visible(timeout=15_000)


@then(parsers.parse("the event seat map should show {n:d} seats"))
def sm_public_seats(app, n):
    expect(public_map(app).locator("[data-seat]")).to_have_count(n)


@when(parsers.parse('I point at seat {seat:d} of row "{row}" in the event seat map'))
def sm_public_point(app, seat, row):
    point_at(app, public_map(app), seat, row)


@when(parsers.parse('I click seat {seat:d} of row "{row}" in the event seat map'))
def sm_public_click(app, seat, row):
    public_map(app).locator(f"[data-seat^='Row {row} · Seat {seat} ·']").first.click()
    app.page.wait_for_timeout(300)


@then("no seat should be selected in the event seat map")
def sm_public_none_selected(app):
    m = public_map(app)
    expect(m.locator("[aria-pressed=true], [aria-selected=true], .is-selected")).to_have_count(0)
    # A general-entry map has no seat buttons at all.
    expect(m.get_by_role("button")).to_have_count(0)
