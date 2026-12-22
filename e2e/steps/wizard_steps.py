"""Steps for the 6-step "Create new event" wizard (/organizer/events/new).

Steps: Event Details -> Artist & Content -> Date & Venue -> Seat Map & Ticket -> Event Features -> Event Contact.
The footer has Back / Save as Draft / <next step name> (or Submit on the last step).
"""
from __future__ import annotations

import datetime as dt
import random
import re

from playwright.sync_api import Locator, expect
from pytest_bdd import given, parsers, then, when

from steps.event_tabs_steps import dialog, event_card, labelled, make_file, make_png

STEP_NAMES = ["Event Details", "Artist & Content", "Date & Venue", "Seat Map & Ticket", "Event Features", "Event Contact"]


def card(app) -> Locator:
    return app.page.locator("main div.card").first


def footer(app) -> Locator:
    return card(app).locator("div.sticky.bottom-0").last


def next_button(app) -> Locator:
    return footer(app).locator("button").last


def future(days: int) -> str:
    return (dt.date.today() + dt.timedelta(days=days)).isoformat()


def expect_step(app, name: str) -> None:
    expect(card(app).locator("h2").first).to_have_text(name, timeout=30_000)


def go_next(app) -> None:
    current = card(app).locator("h2").first.inner_text()
    btn = next_button(app)
    expect(btn).to_be_enabled(timeout=15_000)
    btn.click()
    idx = STEP_NAMES.index(current)
    if idx < len(STEP_NAMES) - 1:
        expect_step(app, STEP_NAMES[idx + 1])
    app.settle(600)


def start_wizard(app) -> None:
    app.go("/organizer/events/new")
    expect_step(app, "Event Details")


def pick_language(app, lang: str) -> None:
    labelled(card(app), "Event Language").select_option(lang)
    app.page.wait_for_timeout(150)


def upload_banner(app) -> None:
    card(app).locator("input[type=file]").first.set_input_files(make_png("banner.png", 32, 18))
    app.page.wait_for_timeout(300)


def fill_details(app, title: str, cat: str = "Music", sub: str = "Concerts", etype: str | None = "Rock", complete: bool = True) -> None:
    """Fills step 1. With complete=False the (mandatory) event format and description are left empty."""
    app.page.get_by_placeholder("Enter event title").fill(title)
    card(app).get_by_role("button", name=cat, exact=True).click()
    labelled(card(app), "Event Sub-Category").select_option(label=sub)
    types = labelled(card(app), "Event Type")
    if etype and types.is_enabled() and types.locator("option", has_text=etype).count():
        types.select_option(etype)
    elif types.is_enabled() and types.locator("option").count() > 1:
        types.select_option(index=1)
    pick_language(app, "English")
    if complete:
        card(app).get_by_label("Live Event", exact=True).check()
        card(app).get_by_placeholder("Describe your event…").fill("An end-to-end test event.")
    upload_banner(app)
    app.vars["wizard_title"] = title


def add_known_artist(app, name: str = "Anirban Sen") -> None:
    box = card(app).get_by_placeholder("Search artist by name…")
    box.click()
    box.fill(name.split()[0])
    opt = card(app).locator("button").filter(has_text=name).first
    expect(opt).to_be_visible(timeout=15_000)
    opt.click()
    app.page.wait_for_timeout(300)


def fill_single_date(app, days_ahead: int = 20, start: str = "18:00", end: str = "21:00") -> None:
    c = card(app)
    labelled(c, "Start date").fill(future(days_ahead))
    labelled(c, "Start time").fill(start)
    labelled(c, "End time").fill(end)


def fill_venue(app) -> None:
    c = card(app)
    c.get_by_placeholder("e.g. Mahajati Sadan").fill("E2E Hall")
    c.get_by_placeholder("e.g. 138, Chittaranjan Ave").fill("1 Test Road")
    labelled(c, "City").select_option(label="Kolkata")


def fill_sale_dates(d, days: int = 15) -> None:
    """Every field of the ticket form is mandatory, including the sale start and end. The sale must
    end by the start of the show: the "Sale end" field's max is the show's start."""
    now = dt.datetime.now().replace(second=0, microsecond=0)
    end = now + dt.timedelta(days=days)
    show = labelled(d, "Sale end").get_attribute("max")
    if show:
        end = min(end, dt.datetime.fromisoformat(show))
    labelled(d, "Sale start").fill(now.strftime("%Y-%m-%dT%H:%M"))
    labelled(d, "Sale end").fill(end.strftime("%Y-%m-%dT%H:%M"))


def add_ticket(app, name="Regular", price="500", qty="100") -> None:
    card(app).get_by_role("button", name="Add ticket type").first.click()
    d = dialog(app)
    labelled(d, "Ticket name").fill(name)
    labelled(d, "Price (₹)").fill(price)
    labelled(d, "Quantity").fill(qty)
    fill_sale_dates(d)
    d.get_by_role("button", name="Add ticket").click()
    expect(app.page.get_by_role("dialog")).to_have_count(0, timeout=15_000)
    app.settle(800)


def set_min_age(app, label: str = "All ages") -> None:
    """The minimum age limit is mandatory ("All ages" has to be picked on purpose)."""
    labelled(card(app), "Minimum Age Limit").select_option(label=label)
    app.page.wait_for_timeout(150)


def guide_rows(app) -> Locator:
    return card(app).locator("div.border-b.py-4").filter(has=app.page.locator("input[type=radio], select"))


def answer_guide(app) -> None:
    rows = guide_rows(app)
    for i in range(rows.count()):
        row = rows.nth(i)
        radios = row.locator("input[type=radio]")
        if radios.count():
            radios.first.check()
        else:
            row.locator("select").select_option(index=1)
    app.page.wait_for_timeout(300)


def build_until(app, target: str, title: str | None = None, cat: str = "Music", sub: str = "Concerts") -> None:
    """Creates a new event through the wizard, completing every step before `target`."""
    title = title or f"E2E Event {random.randint(1000, 9999)}"
    start_wizard(app)
    fill_details(app, title, cat, sub, "Rock" if cat == "Music" else None)
    if target == "Event Details":
        return
    go_next(app)
    if target == "Artist & Content":
        return
    add_known_artist(app)
    go_next(app)
    if target == "Date & Venue":
        return
    fill_single_date(app)
    fill_venue(app)
    go_next(app)
    if target == "Seat Map & Ticket":
        return
    add_ticket(app)
    go_next(app)
    if target == "Event Features":
        return
    set_min_age(app)
    answer_guide(app)
    go_next(app)


# ---- getting to a step -----------------------------------------------------------------
@given("I start creating a new event")
@when("I start creating a new event")
def wz_start(app):
    start_wizard(app)


@given(parsers.parse('I have a new event in the wizard at the "{step}" step'))
def wz_at_step(app, step):
    build_until(app, step)
    expect_step(app, step)


@given(parsers.parse('I have a new "{cat}" event of sub-category "{sub}" in the wizard at the "{step}" step'))
def wz_at_step_cat(app, cat, sub, step):
    build_until(app, step, cat=cat, sub=sub)
    expect_step(app, step)


@then(parsers.parse('the event guide should ask "{question}"'))
def wz_guide_asks(app, question):
    expect(guide_rows(app).filter(has_text=question)).to_have_count(1, timeout=15_000)


@then(parsers.parse('the event guide should not ask "{question}"'))
def wz_guide_not_asks(app, question):
    expect(guide_rows(app).first).to_be_visible(timeout=15_000)
    expect(guide_rows(app).filter(has_text=question)).to_have_count(0)


@then(parsers.parse('the attendee form should offer "{label}"'))
def wz_form_offers(app, label):
    expect(card(app).locator("label").filter(has_text=label).locator("input[type=checkbox]")).to_have_count(1, timeout=15_000)


@then(parsers.parse('the attendee form should not offer "{label}"'))
def wz_form_not_offers(app, label):
    expect(card(app).get_by_text("Event form")).to_be_visible(timeout=15_000)
    expect(card(app).locator("label").filter(has_text=label)).to_have_count(0)


@when("I start another new event and go to the artist step")
def wz_second_event(app):
    # Through the real link, the way an organizer starts the next event.
    app.go("/organizer/events")
    app.page.get_by_role("button", name="CREATE NEW EVENT").first.click()
    expect_step(app, "Event Details")
    fill_details(app, f"E2E Second Event {random.randint(1000, 9999)}")
    go_next(app)


@then(parsers.parse('the wizard should be on the "{step}" step'))
def wz_on_step(app, step):
    expect_step(app, step)


@when("I continue to the next wizard step")
def wz_continue_next(app):
    go_next(app)


@when("I press the wizard's next button")
def wz_press_next(app):
    next_button(app).click()
    app.settle(1000)


@then("the wizard's next button should be disabled")
def wz_next_disabled(app):
    expect(next_button(app)).to_be_disabled()


@then("the wizard's next button should be enabled")
def wz_next_enabled(app):
    expect(next_button(app)).to_be_enabled(timeout=10_000)


@when("I save the wizard step as a draft")
def wz_save_draft(app):
    footer(app).get_by_role("button", name="Save as Draft").click()
    app.settle(1200)


@when("I go back one wizard step")
def wz_wizard_back(app):
    footer(app).get_by_role("button", name="Back").click()
    app.settle(600)


@then(parsers.parse('the wizard step tab "{label}" should be marked as current'))
def wz_tab_current(app, label):
    tab = app.page.locator("header nav[aria-label='Event steps'] button").filter(has_text=label)
    expect(tab).to_have_class(re.compile("text-accent"))


def step_tabs(app) -> Locator:
    return app.page.locator("nav[aria-label='Event steps']").filter(visible=True).first.locator("button")


@then("every wizard step tab should be locked")
def wz_tabs_locked(app):
    tabs = step_tabs(app)
    expect(tabs).to_have_count(len(STEP_NAMES))
    for i in range(len(STEP_NAMES)):
        expect(tabs.nth(i)).to_be_disabled()


@then(parsers.parse('the wizard step tab "{label}" should be marked as done'))
def wz_tab_done(app, label):
    expect(step_tabs(app).filter(has_text=label).locator("svg")).to_have_count(1)


@when(parsers.parse('I try to click the wizard step tab "{label}"'))
def wz_try_tab(app, label):
    step_tabs(app).filter(has_text=label).click(force=True)
    app.settle(500)


@then(parsers.parse('the wizard step tab "{label}" should not be reachable yet'))
def wz_tab_unreachable(app, label):
    tab = app.page.locator("nav[aria-label='Event steps'] button").filter(visible=True).filter(has_text=label)
    expect(tab).to_be_disabled()


# ---- step 1: details ---------------------------------------------------------------------
@when(parsers.parse("I type an event title of {n:d} characters"))
def wz_long_title(app, n):
    f = app.page.get_by_placeholder("Enter event title")
    f.click()
    f.fill("")
    app.page.keyboard.type("T" * n, delay=5)


@then(parsers.parse("the event title should be cut to {n:d} characters"))
def wz_title_len(app, n):
    v = app.page.get_by_placeholder("Enter event title").input_value()
    assert len(v) == n, f"Title has {len(v)} characters"


@then(parsers.parse('the title counter should read "{text}"'))
def wz_title_counter(app, text):
    expect(card(app).locator("label").filter(has=app.page.get_by_placeholder("Enter event title")).locator("span").last).to_have_text(text)


@when(parsers.parse('I type the event title "{title}"'))
def wz_type_title(app, title):
    app.page.get_by_placeholder("Enter event title").fill(title)
    app.vars["wizard_title"] = title


@then(parsers.parse('the wizard field "{label}" should be disabled'))
def wz_wfield_disabled(app, label):
    expect(labelled(card(app), label)).to_be_disabled()


@then(parsers.parse('the wizard field "{label}" should be enabled'))
def wz_wfield_enabled(app, label):
    expect(labelled(card(app), label)).to_be_enabled()


@then(parsers.parse('the wizard field "{label}" should show "{text}"'))
def wz_wfield_shows(app, label, text):
    expect(labelled(card(app), label).locator("option:checked")).to_have_text(text)


@when(parsers.parse('I pick the event category "{name}"'))
def wz_pick_category(app, name):
    card(app).get_by_role("button", name=name, exact=True).click()
    app.page.wait_for_timeout(200)


@when(parsers.parse('I pick the wizard option "{value}" for "{label}"'))
def wz_pick_option(app, value, label):
    labelled(card(app), label).select_option(label=value)
    app.page.wait_for_timeout(200)


@then(parsers.parse('the wizard field "{label}" should offer "{values}"'))
def wz_field_offers(app, label, values):
    opts = [o.strip() for o in labelled(card(app), label).locator("option").all_inner_texts()]
    for v in [x.strip() for x in values.split(",")]:
        assert v in opts, f"{v!r} not in {opts}"


@then(parsers.parse('the wizard field "{label}" should not offer "{values}"'))
def wz_field_not_offers(app, label, values):
    opts = [o.strip() for o in labelled(card(app), label).locator("option").all_inner_texts()]
    for v in [x.strip() for x in values.split(",")]:
        assert v not in opts, f"{v!r} unexpectedly in {opts}"


@when(parsers.parse('I add the event languages "{langs}"'))
def wz_add_langs(app, langs):
    for l in [x.strip() for x in langs.split(",")]:
        pick_language(app, l)


@when(parsers.parse('I remove the event language "{lang}"'))
def wz_remove_lang(app, lang):
    card(app).get_by_role("button", name=f"Remove {lang}").click()


@then(parsers.parse("{n:d} event languages should be selected"))
def wz_lang_count(app, n):
    expect(card(app).locator("span.bg-tint", has=app.page.locator("button[aria-label^='Remove ']"))).to_have_count(n)


@when(parsers.parse('I choose the event format "{label}"'))
def wz_choose_format(app, label):
    card(app).get_by_label(label, exact=True).check()


@then(parsers.parse('the event format "{label}" should be selected'))
def wz_format_selected(app, label):
    expect(card(app).get_by_label(label, exact=True)).to_be_checked()


@when("I upload a banner image")
def wz_banner(app):
    upload_banner(app)


@when("I try to upload a text file as the banner")
def wz_bad_banner(app):
    card(app).locator("input[type=file]").first.set_input_files(make_file("notes.txt"))
    app.settle(300)


@then("the banner preview should be shown")
def wz_banner_preview(app):
    expect(card(app).locator("button img").first).to_be_visible()


@then(parsers.parse('the image hints should mention "{a}" and "{b}"'))
def wz_ratio_hints(app, a, b):
    expect(card(app)).to_contain_text(a)
    expect(card(app)).to_contain_text(b)


@when(parsers.parse('I fill the event details for "{title}"'))
def wz_fill_all_details(app, title):
    fill_details(app, title)


# ---- step 2: artists & hashtags ----------------------------------------------------------
@then("the hashtags should be generated automatically")
def wz_hashtags_auto(app):
    first = card(app).get_by_placeholder("#hashtag 1")
    expect(first).not_to_have_value("", timeout=15_000)
    vals = [card(app).get_by_placeholder(f"#hashtag {i}").input_value() for i in range(1, 6)]
    app.vars["hashtags"] = vals
    assert any(v.startswith("#") for v in vals), vals


@then(parsers.parse('one of the hashtags should be "{tag}"'))
def wz_hashtag_is(app, tag):
    vals = [card(app).get_by_placeholder(f"#hashtag {i}").input_value() for i in range(1, 6)]
    assert tag in vals, vals


@when("I clear every hashtag")
def wz_clear_tags(app):
    for i in range(1, 6):
        card(app).get_by_placeholder(f"#hashtag {i}").fill("")


@when("I press Auto-generate for the hashtags")
def wz_regen_tags(app):
    card(app).get_by_role("button", name="Auto-generate").click()


@when(parsers.parse('I type the hashtag "{tag}" in box {n:d}'))
def wz_type_tag(app, tag, n):
    card(app).get_by_placeholder(f"#hashtag {n}").fill(tag)


@then(parsers.parse('hashtag box {n:d} should read "{tag}"'))
def wz_tag_reads(app, n, tag):
    expect(card(app).get_by_placeholder(f"#hashtag {n}")).to_have_value(tag)


@when(parsers.parse('I search for the artist "{name}" and add them'))
def wz_search_add_artist(app, name):
    add_known_artist(app, name)


@then(parsers.parse('the artist "{name}" should be in the line-up'))
def wz_artist_listed(app, name):
    expect(card(app).get_by_role("button", name=f"View {name}")).to_be_visible(timeout=15_000)


@when(parsers.parse('I remove the artist "{name}" from the line-up'))
def wz_remove_artist(app, name):
    card(app).get_by_role("button", name=f"Remove {name}").click()


@when("I open the add artist form")
def wz_open_artist_form(app):
    card(app).get_by_role("button", name="Add Artist").click()
    expect(dialog(app)).to_be_visible()


@then(parsers.parse('the artist role list should include "{roles}"'))
def wz_roles_include(app, roles):
    opts = labelled(dialog(app), "Role").locator("option").all_inner_texts()
    for r in [x.strip() for x in roles.split(",")]:
        assert r in opts, f"{r} not in {opts}"


@when(parsers.parse('I fill the new artist "{name}" as "{role}" with a bio of {n:d} characters'))
def wz_fill_artist(app, name, role, n):
    d = dialog(app)
    labelled(d, "Name").fill(name)
    labelled(d, "Role").select_option(role)
    bio = labelled(d, "Bio")
    bio.click()
    bio.fill("")
    app.page.keyboard.type("b" * n, delay=1)
    app.vars["new_artist"] = name


@then(parsers.parse('the artist bio should hold {n:d} characters and the counter read "{text}"'))
def wz_bio_len(app, n, text):
    d = dialog(app)
    assert len(labelled(d, "Bio").input_value()) == n
    expect(d.get_by_text(text, exact=True)).to_be_visible()


@when("I save the new artist")
def wz_save_artist(app):
    dialog(app).get_by_role("button", name="Add Artist").click()
    expect(app.page.get_by_role("dialog")).to_have_count(0, timeout=15_000)
    app.settle(600)


@when("I open the artist's profile from the line-up")
def wz_view_artist(app):
    card(app).get_by_role("button", name=f"View {app.vars['new_artist']}").click()
    expect(dialog(app)).to_be_visible()


@then(parsers.parse('the artist profile should show the role "{role}"'))
def wz_profile_role(app, role):
    expect(dialog(app)).to_contain_text(role)


# ---- step 3: date & venue ----------------------------------------------------------------
@when(parsers.parse("I set a single date {days:d} days from now from {start} to {end}"))
def wz_single_date(app, days, start, end):
    fill_single_date(app, days, start, end)


@when(parsers.parse("I set a single event from {a:d} to {b:d} days from now, {start} to {end}"))
def wz_single_span(app, a, b, start, end):
    c = card(app)
    labelled(c, "Start date").fill(future(a))
    labelled(c, "End date").fill(future(b))
    labelled(c, "Start time").fill(start)
    labelled(c, "End time").fill(end)


def short_date(days: int) -> str:
    d = dt.date.today() + dt.timedelta(days=days)
    return f"{d.strftime('%a')}, {d.day} {d.strftime('%b')}"


@then(parsers.parse("the shows should all be on the date {days:d} days from now"))
def wz_shows_on(app, days):
    text = card(app).get_by_test_id("shows-summary").inner_text()
    shows = [x.strip() for x in text.split(":", 1)[1].split(",") if x.strip()]
    # each show reads "Thu, 7 Jan 10:00 AM" – split on ", " also splits the weekday, so rebuild.
    joined = text.split(":", 1)[1]
    want = short_date(days)
    count = int(text.split()[0])
    assert joined.count(want) == count, f"expected all {count} shows on {want}: {text!r}"
    assert shows


@then(parsers.parse('the duration should read "{text}"'))
def wz_duration(app, text):
    expect(card(app).get_by_text(re.compile(r"^Duration : ")).first).to_contain_text(text)


@when("I fill the venue details")
def wz_venue(app):
    fill_venue(app)


@when(parsers.parse('I enter the Google link "{link}"'))
def wz_google_link(app, link):
    card(app).get_by_placeholder("https://maps.app.goo.gl/…").fill(link)


@then("the location map should be shown")
def wz_map_shown(app):
    expect(card(app).locator("iframe[title='Venue location']")).to_be_visible(timeout=10_000)


@then("the location map should be empty")
def wz_map_empty(app):
    expect(card(app).locator("iframe[title='Venue location']")).to_have_count(0)
    expect(card(app)).to_contain_text("Enter Venue Name, City, or PIN above to load Google Maps")


@when("I reset the location")
def wz_reset_location(app):
    card(app).get_by_role("button", name="Reset Location").click()


@then("the venue fields should be empty")
def wz_venue_empty(app):
    expect(card(app).get_by_placeholder("e.g. Mahajati Sadan")).to_have_value("")
    expect(card(app).get_by_placeholder("e.g. 138, Chittaranjan Ave")).to_have_value("")
    expect(card(app).get_by_placeholder("https://maps.app.goo.gl/…")).to_have_value("")


@when(parsers.parse('I choose the schedule "{label}"'))
def wz_schedule(app, label):
    card(app).locator("label").filter(has_text=label).locator("input[type=radio]").check()


@when(parsers.parse('I choose the repeat "{mode}"'))
def wz_repeat(app, mode):
    card(app).get_by_role("button", name=mode, exact=True).click()


@when(parsers.parse("I set a daily run from {a:d} to {b:d} days from now"))
def wz_daily_range(app, a, b):
    c = card(app)
    labelled(c, "Start date").fill(future(a))
    labelled(c, "End date").fill(future(b))


@when(parsers.parse('I set time slot {n:d} from {start} to {end}'))
def wz_time_slot(app, n, start, end):
    c = card(app)
    starts = c.locator("label").filter(has=app.page.locator("span.label", has_text=re.compile(r"^Start time"))).locator("input[type=time]")
    ends = c.locator("label").filter(has=app.page.locator("span.label", has_text=re.compile(r"^End time"))).locator("input[type=time]")
    starts.nth(n - 1).fill(start)
    ends.nth(n - 1).fill(end)


@when("I add another time slot")
def wz_add_time(app):
    card(app).get_by_role("button", name="Add another time").last.click()


@when("I add another date")
def wz_add_date(app):
    card(app).get_by_role("button", name="Add another date").click()


@when(parsers.parse("I set weekly date {n:d} to {days:d} days from now"))
def wz_weekly_date(app, n, days):
    card(app).locator("input[type=date]").nth(n - 1).fill(future(days))


@then(parsers.parse('the wizard should say "{text}"'))
def wz_wizard_says(app, text):
    expect(card(app).get_by_text(text, exact=False).first).to_be_visible(timeout=10_000)


@then(parsers.parse('the wizard should not say "{text}"'))
def wz_wizard_not_says(app, text):
    expect(card(app).get_by_text(text, exact=False)).to_have_count(0)


# ---- step 4: seat map & tickets ------------------------------------------------------------
@when(parsers.parse('I choose the seat map mode "{label}"'))
def wz_seat_mode(app, label):
    card(app).get_by_label(label, exact=True).check()


@then(parsers.parse('the seat map creator link should point to "{host}"'))
def wz_seat_link(app, host):
    href = card(app).get_by_role("link", name="Open Seat Map Creator").get_attribute("href")
    assert host in (href or ""), href


@when("I upload a seat map file exported from the creator")
def wz_seat_json(app):
    card(app).locator("input[type=file][accept*='json']").set_input_files(make_file("seatmap.json", b'{"name": "Hall", "zones": []}'))
    app.settle(500)


@when("I open the add ticket dialog")
def wz_open_ticket_dialog(app):
    card(app).get_by_role("button", name="Add ticket type").first.click()
    expect(dialog(app)).to_be_visible()


@when(parsers.parse('I fill the ticket "{name}" priced {price} with quantity {qty}'))
def wz_fill_ticket(app, name, price, qty):
    d = dialog(app)
    labelled(d, "Ticket name").fill(name)
    labelled(d, "Price (₹)").fill(price)
    labelled(d, "Quantity").fill(qty)
    fill_sale_dates(d)


@when(parsers.parse('I type only the ticket name "{name}" price {price} and quantity {qty}'))
def wz_fill_ticket_no_dates(app, name, price, qty):
    d = dialog(app)
    labelled(d, "Ticket name").fill(name)
    labelled(d, "Price (₹)").fill(price)
    labelled(d, "Quantity").fill(qty)


@when("I set the ticket sale start and end")
def wz_ticket_dates(app):
    fill_sale_dates(dialog(app))


@then(parsers.parse('the ticket dialog field "{label}" should be marked as required'))
def wz_ticket_required(app, label):
    pat = re.compile(r"^\s*" + re.escape(label) + r"\s*\*\s*$")
    expect(dialog(app).locator("span.label").filter(has_text=pat)).to_have_count(1)


@when(parsers.parse("I add an early-bird price {price} for {qty} tickets running for {days:d} days"))
def wz_fill_eb(app, price, qty, days):
    d = dialog(app)
    cb = d.get_by_label("Offer an early-bird price")
    if not cb.is_checked():
        cb.check()
    labelled(d, "EB price (₹)").fill(price)
    labelled(d, "EB quantity").fill(qty)
    now = dt.datetime.now().replace(second=0, microsecond=0)
    labelled(d, "EB start").fill(now.strftime("%Y-%m-%dT%H:%M"))
    labelled(d, "EB end").fill((now + dt.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M"))


@when(parsers.parse("I add an early-bird price {price} for {qty} tickets that ended yesterday"))
def wz_fill_eb_past(app, price, qty):
    d = dialog(app)
    cb = d.get_by_label("Offer an early-bird price")
    if not cb.is_checked():
        cb.check()
    labelled(d, "EB price (₹)").fill(price)
    labelled(d, "EB quantity").fill(qty)
    now = dt.datetime.now().replace(second=0, microsecond=0)
    # The early-bird offer runs inside the ticket sale, so the sale started before it.
    sale_start = labelled(d, "Sale start")
    if sale_start.is_enabled():
        sale_start.fill((now - dt.timedelta(days=6)).strftime("%Y-%m-%dT%H:%M"))
    labelled(d, "EB start").fill((now - dt.timedelta(days=5)).strftime("%Y-%m-%dT%H:%M"))
    labelled(d, "EB end").fill((now - dt.timedelta(days=1)).strftime("%Y-%m-%dT%H:%M"))


@when("I tick the option to use the same ticket for every date")
def wz_copy_all(app):
    dialog(app).locator("label").filter(has_text="Same ticket for this event").locator("input[type=checkbox]").check()


@when(parsers.parse('I pick the ticket date "{which}"'))
def wz_pick_ticket_date(app, which):
    sel = labelled(dialog(app), "Date & time")
    sel.select_option(index=1 if which == "first" else 2)


@then("the ticket dialog should ask for a date and time")
def wz_asks_date(app):
    expect(labelled(dialog(app), "Date & time")).to_be_visible()


@then("the ticket date should default to the first date")
def wz_date_default(app):
    sel = labelled(dialog(app), "Date & time")
    assert sel.input_value(), "No date preselected"
    assert sel.locator("option:checked").inner_text() == sel.locator("option").nth(1).inner_text()


@when("I add the ticket")
def wz_add_the_ticket(app):
    dialog(app).get_by_role("button", name="Add ticket").click()
    expect(app.page.get_by_role("dialog")).to_have_count(0, timeout=15_000)
    app.page.wait_for_timeout(500)  # short on purpose: the confirmation toast only stays ~3 s


@then(parsers.parse('the wizard ticket table should list "{name}"'))
def wz_table_lists(app, name):
    expect(card(app).locator("table td", has_text=name).first).to_be_visible(timeout=15_000)


@then(parsers.parse('every date group should list the ticket "{name}"'))
def wz_every_group(app, name):
    groups = card(app).locator("section")
    n = groups.count()
    assert n >= 2, f"Expected a group per date, found {n}"
    for i in range(n):
        expect(groups.nth(i).locator("td", has_text=name).first).to_be_visible()


@when("I tick that this is a free event")
def wz_free_event(app):
    # Ticking it opens the package dialog; the box is ticked once a package is picked.
    card(app).get_by_label("This is a free event (registration only)").click()


@then("the ticket price should be fixed at 0")
def wz_price_zero(app):
    f = labelled(dialog(app), "Price (₹)")
    expect(f).to_be_disabled()
    expect(f).to_have_value("0")


# ---- step 5: features --------------------------------------------------------------------
@then(parsers.parse('the minimum age choices should run from "{low}" to "{high}"'))
def wz_ages(app, low, high):
    opts = labelled(card(app), "Minimum Age Limit").locator("option").all_inner_texts()
    assert opts[0] == "Select age limit" and opts[1] == "All ages", opts
    assert opts[2] == low and opts[-1] == high, (opts[2], opts[-1])
    assert "2 yrs" not in opts and "81 yrs" not in opts


@when(parsers.parse('I set the minimum age to "{age}"'))
def wz_set_age(app, age):
    labelled(card(app), "Minimum Age Limit").select_option(label=age)


@then(parsers.parse("the event guide should ask {n:d} questions"))
def wz_guide_count(app, n):
    expect(guide_rows(app)).to_have_count(n, timeout=15_000)


@when("I answer every event guide question")
def wz_answer_all(app):
    answer_guide(app)


@when(parsers.parse('I answer the event guide question "{q}" with "{a}"'))
def wz_answer_one(app, q, a):
    row = guide_rows(app).filter(has_text=q).first
    if row.locator("input[type=radio]").count():
        row.get_by_label(a, exact=True).check()
    else:
        row.locator("select").select_option(label=a)


@when(parsers.parse('I pick the attendee form question "{label}"'))
def wz_pick_form_q(app, label):
    card(app).locator("label").filter(has_text=label).locator("input[type=checkbox]").check()
    app.page.wait_for_timeout(200)


@then(parsers.parse('the attendee form question "{label}" should show its options "{opts}"'))
def wz_form_q_opts(app, label, opts):
    box = card(app).locator("div.rounded-lg.border").filter(has_text=label).first
    vals = [i.input_value() for i in box.locator("input.input").all()]
    for o in [x.strip() for x in opts.split(",")]:
        assert o in vals, f"{o} not in {vals}"


# ---- step 6: contact, preview and submit -------------------------------------------------
@when(parsers.parse('I enter the event contact "{name}" with mobile "{phone}"'))
def wz_contact(app, name, phone):
    c = card(app)
    c.get_by_placeholder("Name").fill(name)
    c.get_by_placeholder("Mobile").fill(phone)


@when(parsers.parse('I enter the event contact email "{email}"'))
def wz_contact_email(app, email):
    card(app).get_by_placeholder("Email").fill(email)


@when("I open the preview")
def wz_open_preview(app):
    btn = next_button(app)
    expect(btn).to_have_text("Submit")
    btn.click()
    expect(dialog(app)).to_contain_text("Preview your event", timeout=15_000)


@then(parsers.parse('the preview should show the sections "{names}"'))
def wz_preview_sections(app, names):
    d = dialog(app)
    for n in [x.strip() for x in names.split(",")]:
        expect(d.locator("h4", has_text=re.compile("^" + re.escape(n) + "$", re.I))).to_have_count(1)


@then("the preview should show the event title")
def wz_preview_title(app):
    expect(dialog(app)).to_contain_text(app.vars["wizard_title"])


@then(parsers.parse('the preview should show "{text}"'))
def wz_preview_text(app, text):
    expect(dialog(app)).to_contain_text(text)


@when("I submit the event for approval")
def wz_submit(app):
    dialog(app).get_by_role("button", name="Submit for approval").click()
    app.page.wait_for_url(re.compile(r".*/organizer/events/?$"), timeout=60_000)
    app.settle(1000)


@then(parsers.parse('my new event should be listed in My Events as "{badge}"'))
def wz_new_event_listed(app, badge):
    c = event_card(app, app.vars["wizard_title"])
    expect(c).to_be_visible(timeout=20_000)
    expect(c.locator("span.absolute.top-0.z-10")).to_have_text(badge)


@when("I reopen my new event from My Events")
def wz_reopen(app):
    app.go("/organizer/events")
    c = event_card(app, app.vars["wizard_title"])
    c.locator("h3").click()
    app.page.wait_for_url(re.compile(r".*/organizer/events/\d+.*"), timeout=30_000)
    app.settle(1000)


@then(parsers.parse('the ticket dialog button "{label}" should be enabled'))
def wz_dlg_btn_enabled(app, label):
    expect(dialog(app).get_by_role("button", name=label, exact=True)).to_be_enabled()


# ---- feedback 19 Dec: mandatory description & format, optional artists, sale dates -------------
@then("no event format should be selected yet")
def wz_no_format(app):
    for label in ("Live Event", "Virtual Event"):
        expect(card(app).get_by_label(label, exact=True)).not_to_be_checked()


@when(parsers.parse('I fill the event details for "{title}" except the description and format'))
def wz_fill_details_partly(app, title):
    fill_details(app, title, complete=False)


@then(parsers.parse('the wizard label "{label}" should be marked as required'))
def wz_label_required(app, label):
    pat = re.compile(r"^\s*" + re.escape(label) + r"\s*\*")
    expect(card(app).locator("span.label").filter(has_text=pat).first).to_be_visible()


@when(parsers.parse('I type the event description "{text}"'))
def wz_type_desc(app, text):
    card(app).get_by_placeholder("Describe your event…").fill(text)


@when(parsers.parse('I add the wizard ticket "{name}" priced {price} with quantity {qty}'))
def wz_add_wizard_ticket(app, name, price, qty):
    add_ticket(app, name, price, qty)


@when(parsers.parse("I set the ticket sale end to {days:d} days from now"))
def wz_sale_end_days(app, days):
    now = dt.datetime.now().replace(second=0, microsecond=0)
    labelled(dialog(app), "Sale end").fill((now + dt.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M"))


@when(parsers.parse("I add an early-bird price {price} for {qty} tickets starting {days:d} days before the sale"))
def wz_eb_before_sale(app, price, qty, days):
    d = dialog(app)
    cb = d.get_by_label("Offer an early-bird price")
    if not cb.is_checked():
        cb.check()
    labelled(d, "EB price (₹)").fill(price)
    labelled(d, "EB quantity").fill(qty)
    start = dt.datetime.fromisoformat(labelled(d, "Sale start").input_value())
    labelled(d, "EB start").fill((start - dt.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M"))
    labelled(d, "EB end").fill((start + dt.timedelta(days=1)).strftime("%Y-%m-%dT%H:%M"))


@then("the ticket types should come before the seat map")
def wz_tickets_first(app):
    heads = [t.strip() for t in card(app).locator("h4").all_inner_texts()]
    t = next(i for i, h in enumerate(heads) if h.startswith("Ticket Type"))
    m = next(i for i, h in enumerate(heads) if h.startswith("Seat Map configuration"))
    assert t < m, heads
