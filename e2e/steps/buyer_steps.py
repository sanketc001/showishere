"""Steps for ticket buyers: sign in, ticket selection, attendee details, payment, account."""
import re

from playwright.sync_api import expect
from pytest_bdd import given, parsers, then, when

from support import personas

BUYER_CODE = re.compile(r"Demo code: (\d{6})")


def read_buyer_otp(app, timeout=60_000) -> str:
    """Buyer-side OTP toasts read 'Demo code: 123456' (organizer ones read 'Demo OTP: ...')."""
    seen = list(app.seen_otps)
    app.page.wait_for_function(
        """seen => [...document.querySelectorAll('[role=status]')]
             .some(t => { const m = t.innerText.match(/Demo code: (\\d{6})/); return m && !seen.includes(m[1]) })""",
        arg=seen,
        timeout=timeout,
    )
    for t in app.toasts():
        m = BUYER_CODE.search(t)
        if m and m.group(1) not in app.seen_otps:
            app.seen_otps.add(m.group(1))
            return m.group(1)
    raise AssertionError("OTP toast disappeared before it could be read")


def _dialog(app):
    return app.page.get_by_role("dialog").filter(visible=True).last


def sign_in_with_mobile(app, phone):
    """Completes the sign-in modal (already open) with a mobile number."""
    d = _dialog(app)
    d.get_by_placeholder("Continue with mobile number").fill(phone)
    d.get_by_role("button", name="Continue", exact=True).click()
    app.type_otp(read_buyer_otp(app))
    expect(app.page.get_by_role("dialog").filter(has_text="Get In")).to_have_count(0, timeout=30_000)
    app.settle(800)


def _ticket_row(app, name):
    row = app.page.locator("div.rounded-md.border").filter(has=app.page.locator("p", has_text=re.compile(r"^" + re.escape(name) + r"$"))).first
    expect(row).to_be_visible(timeout=30_000)
    return row


def _open_sign_in(app):
    """Desktop has a Sign in button in the header; on a phone the account page asks to sign in."""
    btn = app.page.locator("header").get_by_role("button", name="Sign in").filter(visible=True)
    if btn.count():
        btn.first.click()
    else:
        app.go("/account")
    expect(app.page.get_by_placeholder("Continue with mobile number").filter(visible=True).first).to_be_visible(timeout=20_000)


# ---- sign in -------------------------------------------------------------------------------
@given("I am signed in as the demo buyer")
def signed_in_demo(app):
    app.go("/")
    _open_sign_in(app)
    sign_in_with_mobile(app, personas.GUEST_PHONE)
    app.expect_toast("Welcome back")


@given("I am signed in as a new buyer")
def signed_in_new(app):
    app.go("/")
    _open_sign_in(app)
    phone = personas.new_phone()
    app.vars["buyer_phone"] = phone
    sign_in_with_mobile(app, phone)


@when("I click Sign in in the header")
def click_header_sign_in(app):
    app.page.locator("header").get_by_role("button", name="Sign in").filter(visible=True).first.click()
    app.settle()


@then("the sign-in window should be open")
def login_open(app):
    expect(app.page.get_by_role("dialog").filter(has_text="Continue with Email").first).to_be_visible(timeout=15_000)


@when(parsers.parse('I enter the mobile number "{phone}" in the sign-in window'))
def enter_mobile(app, phone):
    _dialog(app).get_by_placeholder("Continue with mobile number").fill(phone)


@when("I enter a new mobile number in the sign-in window")
def enter_new_mobile(app):
    phone = personas.new_phone()
    app.vars["buyer_phone"] = phone
    _dialog(app).get_by_placeholder("Continue with mobile number").fill(phone)


@when(parsers.parse('I enter the email "{email}" in the sign-in window'))
def enter_email(app, email):
    _dialog(app).get_by_placeholder("you@example.com").fill(email)


@when("I enter the OTP shown in the demo message")
def enter_buyer_otp(app):
    app.type_otp(read_buyer_otp(app))


@when(parsers.parse('I enter the wrong OTP "{code}"'))
def enter_wrong_otp(app, code):
    read_buyer_otp(app)  # make sure the code was sent before typing a wrong one
    app.type_otp(code)


@then("the sign-in window should be closed")
def login_closed(app):
    expect(app.page.get_by_role("dialog").filter(has_text="Continue with Email")).to_have_count(0, timeout=30_000)
    expect(app.page.get_by_role("dialog").filter(has_text="Enter the 6-digit code")).to_have_count(0, timeout=30_000)


@when("I open the user menu")
def open_user_menu(app):
    app.page.locator("header").get_by_role("button", name=re.compile(r"^Hi,|Demo|Guest")).filter(visible=True).first.click()
    app.settle()


# ---- ticket selection -------------------------------------------------------------------------
@when(parsers.parse('I add one "{ticket}" ticket'))
def add_ticket(app, ticket):
    row = _ticket_row(app, ticket)
    add = row.get_by_role("button", name="Add", exact=True)
    if add.count():
        add.click()
    else:
        row.get_by_role("button", name=f"Add one {ticket}").click()
    app.settle(300)


@when(parsers.parse('I add {n:d} "{ticket}" tickets'))
def add_tickets(app, n, ticket):
    for _ in range(n):
        add_ticket(app, ticket)


@when(parsers.parse('I remove one "{ticket}" ticket'))
def remove_ticket(app, ticket):
    _ticket_row(app, ticket).get_by_role("button", name=f"Remove one {ticket}").click()
    app.settle(300)


@then(parsers.parse('the "{ticket}" ticket count should be {n:d}'))
def ticket_count(app, ticket, n):
    row = _ticket_row(app, ticket)
    if n == 0:
        expect(row.get_by_role("button", name="Add", exact=True)).to_be_visible()
    else:
        expect(row.locator("span.text-\\[14px\\]")).to_have_text(str(n))


@then(parsers.parse('I cannot add more "{ticket}" tickets'))
def cannot_add_more(app, ticket):
    expect(_ticket_row(app, ticket).get_by_role("button", name=f"Add one {ticket}")).to_be_disabled()


@then(parsers.parse('the booking bar should show "{tickets}" for "{amount}"'))
def booking_bar(app, tickets, amount):
    bar = app.page.locator("div.fixed.bottom-0").filter(visible=True).last
    expect(bar).to_contain_text(tickets)
    expect(bar).to_contain_text(amount)


@when(parsers.parse("I pick show number {n:d}"))
def pick_slot(app, n):
    app.page.locator("div.mt-3.flex.flex-wrap.gap-2 > button").nth(n - 1).click()
    app.settle(400)


@then(parsers.parse("there should be {n:d} shows to choose from"))
def slot_count(app, n):
    expect(app.page.locator("div.mt-3.flex.flex-wrap.gap-2 > button")).to_have_count(n)


@then(parsers.parse('the ticket "{ticket}" should show the early-bird price "{price}" instead of "{regular}"'))
def early_bird(app, ticket, price, regular):
    row = _ticket_row(app, ticket)
    expect(row).to_contain_text(price)
    expect(row.locator(".line-through")).to_have_text(regular)
    expect(row).to_contain_text("Early bird")


# ---- attendee details -------------------------------------------------------------------------
@when("I save the attendee details")
def save_attendee(app):
    app.page.get_by_role("button", name="Save", exact=True).filter(visible=True).first.click()
    app.settle(400)


@then(parsers.parse('attendee {n:d} should be saved as "{name}"'))
def attendee_saved(app, n, name):
    expect(app.page.get_by_role("button", name=f"Edit attendee {n}").filter(visible=True).first).to_be_visible()
    app.expect_text(name)


@when(parsers.parse('I apply the coupon "{code}"'))
def apply_coupon(app, code):
    box = app.page.get_by_label("Coupon code").filter(visible=True).first
    box.fill(code)
    box.press("Enter")
    app.settle(1500)


@then(parsers.parse('the order summary should show a discount for "{code}"'))
def discount_line(app, code):
    app.expect_text(f"Discount ({code})")


# ---- payment ------------------------------------------------------------------------------
@when("I click the Pay button")
def click_pay(app):
    app.page.get_by_role("button", name=re.compile(r"^Pay ₹")).click()
    app.settle(1500)


@then("the Pay button should be disabled")
def pay_disabled(app):
    expect(app.page.get_by_role("button", name=re.compile(r"^Pay ₹"))).to_be_disabled()


@then("the Pay button should be enabled")
def pay_enabled(app):
    expect(app.page.get_by_role("button", name=re.compile(r"^Pay ₹"))).to_be_enabled()


@then("I should see a ticket QR code")
def qr_visible(app):
    expect(app.page.locator("svg").filter(has=app.page.locator("path")).first).to_be_visible()
    expect(app.page.get_by_text(re.compile(r"Ticket|Booking ID")).first).to_be_visible()


@when("I remember the booking ID")
def remember_booking(app):
    m = re.search(r"/booking/([^/?#]+)", app.page.url)
    assert m, f"Not on a booking page: {app.page.url}"
    app.vars["booking_id"] = m.group(1)


@then("I should see the remembered booking ID")
def see_booking(app):
    app.expect_text(app.vars["booking_id"])


@when("I search the resend form for the remembered booking ID")
def resend_booking(app):
    app.fill("Email address or Booking ID", app.vars["booking_id"])


# ---- account ------------------------------------------------------------------------------
@when(parsers.parse('I click the heart on the event page'))
def click_heart(app):
    app.page.get_by_role("button", name=re.compile("wishlist")).filter(visible=True).first.click()
    app.settle(800)


@given("the event is not in my wishlist")
def ensure_not_wishlisted(app):
    filled = app.page.get_by_role("button", name="Remove from wishlist").filter(visible=True)
    expect(app.page.get_by_role("button", name=re.compile("wishlist")).filter(visible=True).first).to_be_visible(timeout=20_000)
    if filled.count():
        filled.first.click()
        app.expect_toast("Removed from your wishlist")
        app.settle(500)


@then(parsers.parse('the wishlist heart should be "{state}"'))
def heart_state(app, state):
    name = "Remove from wishlist" if state == "filled" else "Add to wishlist"
    expect(app.page.get_by_role("button", name=name).filter(visible=True).first).to_be_visible(timeout=15_000)


@when(parsers.parse('I click "{text}" in the account menu'))
def account_menu(app, text):
    app.page.locator("aside").get_by_role("link", name=text).filter(visible=True).first.click()
    app.settle(800)


@when("I click Sign Out in the account menu")
def account_sign_out(app):
    app.page.locator("aside").get_by_role("button", name="Sign Out").filter(visible=True).first.click()
    app.settle(800)
