"""Steps for organizer login and the organizer portal shell (rail, header, dashboard, profile)."""
from __future__ import annotations

import re

from playwright.sync_api import expect
from pytest_bdd import given, parsers, then, when

from steps.kyc_steps import make_file
from support import personas

BENEFITS = ["Start Without the Stress", "Go Live in Minutes", "See Every Sale Details"]


def phone_input(app):
    return app.page.get_by_placeholder("Enter your mobile no")


def type_login_otp(app, code: str):
    app.page.locator("input[aria-label='Digit 1']").filter(visible=True).first.click()
    app.page.keyboard.type(code, delay=40)
    app.settle(1200)


# ---- login page ------------------------------------------------------------------------------
@given("I am on the organizer login page")
def on_login(app):
    app.go("/organizer/login")
    expect(phone_input(app)).to_be_visible(timeout=60_000)


@when(parsers.parse('I type "{text}" as my mobile number'))
def type_phone(app, text):
    phone_input(app).fill("")
    phone_input(app).type(text, delay=20)


@when("I type a mobile number nobody has used")
def type_new_phone(app):
    phone = personas.new_phone()
    app.vars["phone"] = phone
    phone_input(app).fill(phone)


@when("I type the approved organizer's mobile number")
def type_bengal(app):
    app.vars["phone"] = personas.BENGAL_WAVE
    phone_input(app).fill(personas.BENGAL_WAVE)


@then(parsers.parse('the mobile number field should contain "{value}"'))
def phone_value(app, value):
    expect(phone_input(app)).to_have_value(value)


@when("I click Send OTP")
def send_otp(app):
    app.page.get_by_role("button", name="Send OTP").click()
    app.settle(800)


@then("the OTP boxes should be shown")
def otp_boxes(app):
    expect(app.page.locator("input[aria-label^='Digit']")).to_have_count(6, timeout=30_000)


@then('I should see the "OTP sent" confirmation for my number')
def sent_banner(app):
    expect(app.page.get_by_text(f"Successfully sent an OTP to {app.vars['phone']}")).to_be_visible(timeout=15_000)


@when("I enter the login OTP I received")
def enter_login_otp(app):
    code = app.vars.pop("login_otp", None) or app.next_otp()
    type_login_otp(app, code)


@when("I note the login OTP I received")
def note_login_otp(app):
    app.vars["login_otp"] = app.next_otp()
    app.vars["old_login_otp"] = app.vars["login_otp"]


@when(parsers.parse('I enter "{code}" as the login OTP'))
def enter_wrong_otp(app, code):
    if not app.vars.get("login_otp"):
        app.vars["login_otp"] = app.next_otp()  # remember the real code before its toast fades
    type_login_otp(app, code)


@when("I enter the earlier login OTP")
def enter_earlier(app):
    type_login_otp(app, app.vars["old_login_otp"])


@when("I click Resend OTP")
def resend(app):
    app.vars.pop("login_otp", None)
    app.page.get_by_role("button", name="Resend OTP").click()
    app.settle(800)


@then(parsers.parse('the login should fail with "{text}"'))
def login_error(app, text):
    expect(app.page.locator("p.text-red-600", has_text=text).first).to_be_visible(timeout=20_000)


@then(parsers.parse("the resend timer should show about {n:d} seconds"))
def resend_timer(app, n):
    t = app.page.get_by_text(re.compile(r"Resend in \d+s")).first
    expect(t).to_be_visible(timeout=10_000)
    secs = int(re.search(r"(\d+)", t.inner_text()).group(1))
    assert n - 6 <= secs <= n, f"Timer shows {secs}s, expected about {n}s"
    app.vars["timer"] = secs


@then("the resend timer should be counting down")
def timer_counting(app):
    app.page.wait_for_timeout(2500)
    t = app.page.get_by_text(re.compile(r"Resend in \d+s")).first
    secs = int(re.search(r"(\d+)", t.inner_text()).group(1))
    assert secs < app.vars["timer"], f"Timer did not move: {secs}s"


@then("Resend OTP should not be available yet")
def no_resend(app):
    expect(app.page.get_by_role("button", name="Resend OTP")).to_have_count(0)


@when("I wait for the resend timer to run out")
def wait_timer(app):
    expect(app.page.get_by_role("button", name="Resend OTP")).to_be_visible(timeout=75_000)


@when("I wait for the OTP to expire")
def wait_expire(app):
    app.page.wait_for_timeout(62_000)


@when("I click Back on the OTP screen")
def otp_back(app):
    app.page.get_by_role("button", name="Back", exact=True).click()
    app.settle()


@then("the benefits panel should list all three benefits")
def benefits_panel(app):
    expect(app.page.get_by_text("Benefits of using")).to_be_visible()
    for b in BENEFITS:
        expect(app.page.get_by_role("heading", name=b).filter(visible=True).first).to_be_visible()


@then(parsers.parse('the benefit slider should show "{title}"'))
def slider_shows(app, title):
    def on_screen():
        h = app.page.get_by_role("heading", name=title).first
        box = h.bounding_box()
        vw = app.page.viewport_size["width"]
        return box is not None and 0 <= box["x"] < vw - 40
    for _ in range(40):
        if on_screen():
            return
        app.page.wait_for_timeout(250)
    raise AssertionError(f'"{title}" is not the slide on screen')


@then("the benefit slider should have no logo and no dots")
def slider_bare(app):
    slider = app.page.get_by_test_id("benefit-slider")
    expect(slider).to_be_visible()
    expect(slider.locator("img")).to_have_count(0)
    expect(slider.get_by_role("button")).to_have_count(0)


@then("the benefits panel should not show a logo")
def benefits_no_logo(app):
    panel = app.page.get_by_test_id("benefits")
    expect(panel).to_be_visible()
    expect(panel.locator("img")).to_have_count(0)
    expect(panel.get_by_role("link")).to_have_count(0)


@then("the benefits panel should be centred in its half of the page")
def benefits_centred(app):
    panel = app.page.get_by_test_id("benefits")
    outer = panel.bounding_box()
    inner = panel.locator("> div").first.bounding_box()
    assert outer and inner
    left, right = inner["x"] - outer["x"], (outer["x"] + outer["width"]) - (inner["x"] + inner["width"])
    top, bottom = inner["y"] - outer["y"], (outer["y"] + outer["height"]) - (inner["y"] + inner["height"])
    assert abs(left - right) < 40, f"not centred horizontally: {left:.0f} vs {right:.0f}"
    assert abs(top - bottom) < 40, f"not centred vertically: {top:.0f} vs {bottom:.0f}"


@then("the logo above the login form should link to the home page")
def form_logo_home(app):
    link = app.page.get_by_role("link", name="ShowIsHere home").filter(visible=True)
    expect(link).to_have_count(1)
    expect(link.locator("img, svg").first).to_be_visible()
    href = (link.get_attribute("href") or "").rstrip("/")
    home = app.base_path.rstrip("/")  # "" locally, "/showishere" on GitHub Pages
    assert href == home, f"logo links to {href!r}, not the home page {home or '/'!r}"


@then("the OTP entry should be shown")
def otp_entry_shown(app):
    expect(app.page.get_by_text("One-time password")).to_be_visible(timeout=10_000)


@then("the support email should be shown")
def support_email(app):
    expect(app.page.get_by_role("link", name="showishereofficial@gmail.com")).to_be_visible()


@then('the old "Sent to" text should not be shown')
def no_sent_to(app):
    expect(app.page.get_by_text(re.compile(r"^Sent to", re.I))).to_have_count(0)


# password sign-in
@when("I switch to password sign-in")
def to_password(app):
    app.page.get_by_role("button", name="Sign in", exact=True).click()
    app.settle()


@when(parsers.parse('I type "{pw}" as my password'))
def type_password(app, pw):
    app.page.get_by_placeholder("Enter password").first.fill(pw)


@when("I click Proceed to sign in")
def proceed_signin(app):
    app.page.get_by_role("button", name="Proceed").click()
    app.settle(1500)


@when(parsers.parse('I set "{pw}" as the new password twice'))
def reset_pw(app, pw):
    boxes = app.page.get_by_placeholder("Enter password")
    boxes.nth(0).fill(pw)
    boxes.nth(1).fill(pw)


# ---- portal shell ----------------------------------------------------------------------------
def rail(app):
    # Desktop rail lives in the <aside>; on phones it is inside the menu drawer.
    return app.page.locator("aside, .fixed.inset-0").filter(visible=True).first


@when(parsers.parse('I open "{label}" from the side rail'))
def open_rail(app, label):
    app.page.locator(f"[aria-label='{label}']").filter(visible=True).first.click()
    app.settle(1200)


@then(parsers.parse('the side rail should have "{label}"'))
def rail_has(app, label):
    expect(app.page.locator(f"[aria-label='{label}']").filter(visible=True).first).to_be_visible()


@when(parsers.parse('I open "{label}" from the dashboard menu'))
def open_side(app, label):
    app.page.locator("aside, [class*='w-[250px]']").get_by_role("link", name=label, exact=True).filter(visible=True).first.click()
    app.settle(1200)


@then(parsers.parse('the page title should be "{text}"'))
def page_title(app, text):
    expect(app.page.locator("main").get_by_role("heading", name=text).first).to_be_visible(timeout=20_000)


@then("the portal header and footer should stay in place when I scroll")
def fixed_shell(app):
    main = app.page.locator("main").first
    main.evaluate("el => el.scrollTo(0, el.scrollHeight)")
    app.page.wait_for_timeout(500)
    vh = app.page.viewport_size["height"]
    head = app.page.locator("header").first.bounding_box()
    foot = app.page.locator("footer").first.bounding_box()
    assert abs(head["y"]) <= 1, f"Header moved to y={head['y']}"
    assert abs(foot["y"] + foot["height"] - vh) <= 2, f"Footer is not at the bottom (ends at {foot['y'] + foot['height']}, screen {vh})"
    expect(app.page.get_by_text("ShowIsHere © 2026")).to_be_in_viewport()


@when("I open the account menu")
def account_menu(app):
    app.page.locator("header button").filter(visible=True).last.click()
    app.page.wait_for_timeout(300)


@when("I open the portal menu")
def open_drawer(app):
    app.page.get_by_role("button", name="Open menu").click()
    app.page.wait_for_timeout(500)


@then(parsers.parse('the KYC notice should say "{text}"'))
def kyc_notice(app, text):
    expect(app.page.locator("main").get_by_text(text).first).to_be_visible(timeout=20_000)


def create_action(app):
    return app.page.locator("main").get_by_text("CREATE NEW EVENT", exact=False).filter(visible=True).first


@then("the CREATE NEW EVENT action should be inactive")
def create_inactive(app):
    el = create_action(app)
    expect(el).to_be_visible(timeout=20_000)
    host = el.locator("xpath=ancestor-or-self::*[self::button or self::a or @aria-disabled][1]")
    disabled = host.evaluate("e => e.disabled === true || e.getAttribute('aria-disabled') === 'true'")
    assert disabled, "CREATE NEW EVENT is clickable"


@then("the CREATE NEW EVENT action should be active")
def create_active(app):
    el = create_action(app)
    expect(el).to_be_visible(timeout=20_000)
    host = el.locator("xpath=ancestor-or-self::*[self::button or self::a or @aria-disabled][1]")
    disabled = host.evaluate("e => e.disabled === true || e.getAttribute('aria-disabled') === 'true'")
    assert not disabled, "CREATE NEW EVENT is inactive"


@then(parsers.parse('the CREATE NEW EVENT action should explain "{reason}"'))
def create_reason(app, reason):
    el = create_action(app)
    host = el.locator("xpath=ancestor-or-self::*[self::button or self::a or @aria-disabled][1]")
    assert reason in (host.get_attribute("title") or "") or app.page.get_by_text(reason).count() > 0, f"No hint '{reason}'"


@when("I click CREATE NEW EVENT")
def click_create(app):
    create_action(app).click()
    app.settle(1500)


@when("I save a minimal draft event in the wizard")
def minimal_draft(app):
    p = app.page
    expect(p.get_by_placeholder("Enter event title")).to_be_visible(timeout=30_000)
    p.get_by_placeholder("Enter event title").fill("KYC Pending Test Night")
    p.get_by_role("button", name="Music", exact=True).click()
    sub = p.locator("label:has-text('Event Sub-Category') select")
    sub.select_option(index=1)
    typ = p.locator("label:has-text('Event Type') select")
    if typ.is_enabled() and typ.locator("option").count() > 1:
        typ.select_option(index=1)
    p.locator("div:has(> span:has-text('Event Language')) select").select_option(index=1)
    # The event format and the full description are mandatory too.
    p.get_by_label("Live Event", exact=True).check()
    p.get_by_placeholder("Describe your event…").fill("A KYC pending test event.")
    p.locator("input[type=file][accept*='image']").first.set_input_files(make_file("a banner image"))
    p.wait_for_timeout(500)
    p.get_by_role("button", name="Save as Draft").click()
    app.expect_toast("Saved as draft", timeout=30_000)
    app.settle()


# ---- profile -------------------------------------------------------------------------------
@when(parsers.parse('I open the "{tab}" profile tab'))
def profile_tab(app, tab):
    app.page.locator("main nav").get_by_role("button", name=tab).click()
    app.settle()


@then(parsers.parse('the profile should show "{label}" as "{value}"'))
def profile_info(app, label, value):
    item = app.page.locator("main div", has=app.page.locator(f"p.text-xs:text-is('{label}')")).last
    expect(item.locator("p").nth(1)).to_contain_text(value, timeout=15_000)


@then(parsers.parse('the profile should show a "{label}" date'))
def profile_date(app, label):
    item = app.page.locator("main div", has=app.page.locator(f"p.text-xs:text-is('{label}')")).last
    txt = item.locator("p").nth(1).inner_text()
    assert re.search(r"\d{1,2} \w{3} \d{4}", txt), f"{label} shows {txt!r}"


@then(parsers.parse('the profile KYC badge should say "{text}"'))
def kyc_badge(app, text):
    expect(app.page.locator("main span.rounded-full", has_text=text).first).to_be_visible(timeout=20_000)


@then("the KYC in progress banner should be shown")
def progress_banner(app):
    expect(app.page.locator(".fixed.bottom-6", has_text="Your KYC Verification is in progress.")).to_be_visible(timeout=15_000)


@when(parsers.parse('I set "{value}" as the profile {field}'))
def edit_profile_field(app, value, field):
    loc = app.page.locator(f"main label:has(span.label:text-is('{field}')) :is(input,textarea,select)").first
    loc.fill(value)


@when(parsers.parse('I enter "{pw}" in both password fields'))
def both_pw(app, pw):
    app.page.locator("main input[type=password], main input[type=text]").nth(0).fill(pw)
    app.page.locator("main label:has(span:text-is('Confirm password')) input").fill(pw)


@when(parsers.parse('I enter "{a}" and "{b}" in the password fields'))
def diff_pw(app, a, b):
    app.page.locator("main input[type=password], main input[type=text]").nth(0).fill(a)
    app.page.locator("main label:has(span:text-is('Confirm password')) input").fill(b)


# ---- sessions --------------------------------------------------------------------------------
@when("I sign out from the side rail")
def sign_out_rail(app):
    app.page.locator("[aria-label='Sign out']").filter(visible=True).first.click()
    app.settle(1200)


@when("I log in again with the same mobile number")
def login_again(app):
    app.organizer_login(app.vars["phone"])


@given("I am not signed in")
def not_signed_in(app):
    app.go("/")


@then("the mobile number field should still have my number")
def phone_kept(app):
    expect(phone_input(app)).to_have_value(app.vars["phone"])
