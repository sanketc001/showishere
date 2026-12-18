"""Steps for the Django admin and the admin <-> organizer approval flows.

On the GitHub Pages build the admin is rendered by the React AdminShell into an
<iframe title="ShowIsHere admin">, so every admin locator goes through `frame(app)`.
"""
from __future__ import annotations

import random
import re

from playwright.sync_api import expect
from pytest_bdd import given, parsers, then, when

from support import personas

ADMIN_FRAME = "iframe[title='ShowIsHere admin']"

# Admin index link text -> path, used to open a list directly when the index link is not visible.
ADMIN_LISTS = {
    "Organizers": "/admin/catalog/organizer/",
    "Events": "/admin/catalog/event/",
    "Event types": "/admin/catalog/eventtype/",
    "Guide questions": "/admin/catalog/guidequestion/",
    "Form questions": "/admin/catalog/formquestion/",
    "Cancellation requests": "/admin/catalog/cancellationrequest/",
    "Seat map templates": "/admin/catalog/seatmaptemplate/",
}


# ---- helpers (candidates for support/app.py) -------------------------------------------------
def frame(app):
    return app.page.frame_locator(ADMIN_FRAME)


def wait_admin(app, timeout: int = 60_000):
    """Wait until the admin shell finished its request and the iframe has content."""
    app.page.wait_for_function(
        """sel => { const f = document.querySelector(sel);
                    const d = f && f.contentDocument;
                    return !!(d && d.body && d.body.innerText.trim().length > 0) &&
                           !document.querySelector('.animate-spin') }""",
        arg=ADMIN_FRAME,
        timeout=timeout,
    )
    app.page.wait_for_timeout(400)


def admin_text(app) -> str:
    wait_admin(app)
    return frame(app).locator("body").inner_text()


def admin_login(app, user: str, password: str):
    app.go("/admin/")
    wait_admin(app)
    f = frame(app)
    expect(f.locator("#id_username")).to_be_visible(timeout=60_000)
    f.locator("#id_username").fill(user)
    f.locator("#id_password").fill(password)
    f.locator("input[type=submit], button[type=submit]").first.click()
    app.page.wait_for_timeout(800)
    wait_admin(app)


def open_admin_list(app, name: str):
    target = ADMIN_LISTS[name]
    if app.path.rstrip("/") == target.rstrip("/") and "?" not in app.page.url:
        # The shell only re-fetches when the address changes, so step away first.
        app.go("/admin/")
        wait_admin(app)
    app.go(target)
    wait_admin(app)
    expect(frame(app).locator("#content").first).to_be_visible(timeout=30_000)


def admin_search(app, q: str):
    f = frame(app)
    f.locator("#searchbar").fill(q)
    f.locator("#searchbar").press("Enter")
    app.page.wait_for_timeout(800)
    wait_admin(app)


def admin_row(app, text: str):
    return frame(app).locator("#result_list tbody tr", has_text=text).first


def run_action(app, label: str):
    f = frame(app)
    f.locator("select[name=action]").select_option(label=label)
    f.locator("button[name=index], input[name=index]").first.click()
    app.page.wait_for_timeout(800)
    wait_admin(app)


def admin_message(app, text: str):
    expect(frame(app).locator(".messagelist, ul.messagelist, .errornote, .errorlist").filter(has_text=text).first).to_be_visible(timeout=30_000)


def open_my_event(app, title: str):
    """Open an organizer event's overview from the My Events cards."""
    app.go("/organizer/events")
    card = app.page.get_by_text(title, exact=True).filter(visible=True).first
    expect(card).to_be_visible(timeout=30_000)
    card.click()
    app.page.wait_for_url(re.compile(r".*/organizer/events/\d+.*"), timeout=30_000)
    app.vars["event_path"] = re.search(r"/organizer/events/\d+", app.page.url).group(0)
    app.settle(800)


def org_login(app, phone: str):
    """Like App.organizer_login, but reads the OTP toast straight after clicking Send OTP.
    App.click() settles for up to 5 s (networkidle), longer than the 3.5 s the toast stays."""
    app.go("/organizer/login")
    app.page.get_by_placeholder("Enter your mobile no").fill(phone)
    app.clickable("Send OTP").click()
    app.type_otp(app.next_otp())
    app.page.wait_for_url(re.compile(r".*/organizer(?!/login).*"), timeout=60_000)
    app.settle(1000)


# ---- KYC submitted through the organizer UI --------------------------------------------------
def _pdf(tmp_path):
    p = tmp_path / "document.pdf"
    p.write_bytes(b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n"
                  b"trailer<</Root 1 0 R>>\n%%EOF\n")
    return str(p)


def submit_kyc(app, name: str, tmp_path):
    """Drives the 3-step KYC form as a brand-new organizer, ending on the success popup."""
    p = app.page
    phone = personas.new_phone()
    app.vars["phone"] = phone
    org_login(app, phone)
    expect(p.get_by_text("Complete your KYC")).to_be_visible(timeout=60_000)
    p.get_by_placeholder("e.g. Bengal Wave Studios").fill(name)
    p.get_by_placeholder("E.G. ABCDE1234F").fill("ABCDE1234F")
    p.locator("[data-field=gst_number] input").fill("27ABCDE1234F1Z5")
    p.locator("[data-field=state] select").select_option("Maharashtra")
    p.get_by_placeholder("Building, street, area, city, PIN").fill("12 Test Road, Pune 411001")
    p.get_by_placeholder("Enter full name").fill("Test Person")
    p.get_by_placeholder("Enter email address").fill(personas.new_email("kyc"))
    ph = p.locator("[data-field=contact_phone] input")
    if not ph.input_value():
        ph.fill(phone)
    p.locator("[data-field=contact_email]").get_by_role("button", name="Verify").click()
    app.type_otp(app.next_otp())
    expect(p.locator("[data-field=contact_email]").get_by_text("Verified")).to_be_visible(timeout=60_000)
    p.locator("[data-field=bank_account_name] input").fill("Test Person")
    p.locator("[data-field=bank_account_type] select").select_option("savings")
    p.locator("[data-field=bank_name] select").select_option("State Bank of India")
    p.locator("[data-field=bank_account_number] input").fill("123456789012")
    p.locator("[data-field=confirm_account] input").fill("123456789012")
    p.get_by_placeholder("e.g. SBIN0001234").fill("SBIN0001234")
    p.locator("footer").get_by_role("button", name="Proceed").click()
    expect(p.get_by_text("browse").first).to_be_visible(timeout=60_000)
    doc = _pdf(tmp_path)
    p.locator("input[type=file]").nth(0).set_input_files(doc)
    expect(p.get_by_text("Uploaded").first).to_be_visible(timeout=60_000)
    p.locator("input[type=file]").nth(1).set_input_files(doc)
    expect(p.get_by_text("Uploaded")).to_have_count(2, timeout=60_000)
    p.locator("footer").get_by_role("button", name="Proceed").click()
    expect(p.get_by_role("button", name="Create your signature")).to_be_visible(timeout=120_000)
    p.locator("main").evaluate("el => el.scrollTop = el.scrollHeight")
    p.wait_for_timeout(800)
    p.get_by_role("button", name="Create your signature").click()
    c = p.locator("canvas").filter(visible=True).first
    bb = c.bounding_box()
    p.mouse.move(bb["x"] + 30, bb["y"] + 80)
    p.mouse.down()
    for i in range(20):
        p.mouse.move(bb["x"] + 30 + i * 15, bb["y"] + 80 + (25 if i % 2 else -25))
    p.mouse.up()
    p.locator(".max-w-md button.w-full").last.click()
    expect(p.get_by_text("Delete Signature")).to_be_visible(timeout=60_000)
    p.locator("footer").get_by_role("button", name="Sign Agreement").click()
    p.get_by_role("button", name="Submit", exact=True).click()
    expect(p.get_by_text("KYC Submitted Successfully!")).to_be_visible(timeout=60_000)
    p.get_by_role("button", name="Go to profile").click()
    app.settle(800)


@given(parsers.parse('a new organizer "{name}" has submitted their KYC for admin review'))
def given_kyc_submitted(app, name, tmp_path):
    app.vars["org_name"] = f"{name} {random.randint(1000, 9999)}"
    submit_kyc(app, app.vars["org_name"], tmp_path)


# ---- admin sign-in -----------------------------------------------------------------------------
@given("I open the admin site")
@when("I open the admin site")
def open_admin(app):
    app.go("/admin/")
    wait_admin(app)


@then("the admin sign-in form should be shown")
def admin_login_form(app):
    f = frame(app)
    expect(f.locator("#id_username")).to_be_visible(timeout=60_000)
    expect(f.locator("#id_password")).to_be_visible()


@when(parsers.parse('I sign in to the admin as "{user}" with password "{password}"'))
def admin_sign_in_as(app, user, password):
    f = frame(app)
    f.locator("#id_username").fill(user)
    f.locator("#id_password").fill(password)
    f.locator("input[type=submit], button[type=submit]").first.click()
    app.page.wait_for_timeout(800)
    wait_admin(app)


@given("I am signed in to the admin")
@when("I sign in to the admin with the admin account")
def admin_sign_in(app):
    admin_login(app, personas.ADMIN_USER, personas.ADMIN_PASSWORD)
    expect(frame(app).get_by_text("Manage events, bookings, artists").first).to_be_visible(timeout=30_000)


@then(parsers.parse('the admin page should show "{text}"'))
def admin_shows(app, text):
    wait_admin(app)
    expect(frame(app).get_by_text(text, exact=False).first).to_be_visible(timeout=30_000)


@then(parsers.parse('the admin page should not show "{text}"'))
def admin_not_shows(app, text):
    wait_admin(app)
    expect(frame(app).get_by_text(text, exact=False)).to_have_count(0, timeout=10_000)


@then(parsers.parse('the admin should report "{text}"'))
def admin_reports(app, text):
    admin_message(app, text)


@then("the admin shell should show the admin badge and a link back to the site")
def admin_shell_chrome(app):
    expect(app.page.get_by_text("Admin", exact=True).first).to_be_visible()
    expect(app.page.get_by_role("link", name=re.compile("Open site"))).to_be_visible()


@when("I sign out of the admin")
def admin_sign_out(app):
    f = frame(app)
    btn = f.locator("#logout-form button, form[action*=logout] button, a[href*=logout]").first
    btn.click()
    app.page.wait_for_timeout(800)
    wait_admin(app)


# ---- lists, search, actions --------------------------------------------------------------------
@when(parsers.parse('I open the admin "{name}" list'))
def when_open_list(app, name):
    open_admin_list(app, name)


@when(parsers.parse('I click the admin link "{text}"'))
def admin_click_link(app, text):
    frame(app).get_by_role("link", name=text).first.click()
    app.page.wait_for_timeout(800)
    wait_admin(app)


@when(parsers.parse('I search the admin list for "{q}"'))
def when_search(app, q):
    admin_search(app, q)


@when("I search the admin list for the new organizer")
def search_new_org(app):
    admin_search(app, app.vars["org_name"])


@then(parsers.parse('the admin list should have a row "{text}" showing "{value}"'))
def row_shows(app, text, value):
    expect(admin_row(app, text)).to_contain_text(value, timeout=30_000)


@then(parsers.parse('the new organizer should be listed with KYC status "{value}"'))
def new_org_row(app, value):
    # Re-open the list: after an action the shell does not refresh the page (see admin_actions.feature).
    open_admin_list(app, "Organizers")
    admin_search(app, app.vars["org_name"])
    expect(admin_row(app, app.vars["org_name"])).to_contain_text(value, timeout=30_000)


@then(parsers.parse('the admin "{name}" list should show "{text}" with "{value}"'))
def list_row_after_action(app, name, text, value):
    open_admin_list(app, name)
    admin_search(app, text)
    expect(admin_row(app, text)).to_contain_text(value, timeout=30_000)


@then(parsers.parse('the admin page should refresh and report "{text}"'))
def admin_refresh_report(app, text):
    admin_message(app, text)
    expect(frame(app).locator("input.action-select:checked")).to_have_count(0)


@when(parsers.parse('I tick the admin row "{text}"'))
def tick_row(app, text):
    admin_row(app, text).locator("input.action-select").check()


@when("I tick the new organizer in the admin list")
def tick_new_org(app):
    admin_row(app, app.vars["org_name"]).locator("input.action-select").check()


@when(parsers.parse('I run the admin action "{label}"'))
def when_action(app, label):
    run_action(app, label)


@when(parsers.parse('I open the admin row "{text}"'))
def open_row(app, text):
    admin_row(app, text).locator("th a, td a").first.click()
    app.page.wait_for_timeout(800)
    wait_admin(app)


@when("I open the new organizer in the admin")
def open_new_org(app):
    open_row(app, app.vars["org_name"])


@when(parsers.parse('I fill the admin field "{label}" with "{value}"'))
def admin_fill(app, label, value):
    f = frame(app)
    field = f.get_by_label(label, exact=True)
    if field.count() == 0:
        field = f.get_by_label(label)
    field = field.first
    if field.evaluate("e => e.tagName") == "SELECT":
        field.select_option(label=value)
    else:
        field.fill(value)


@when(parsers.parse('I choose "{value}" in the admin field "{label}"'))
def admin_choose(app, value, label):
    f = frame(app)
    sel = f.get_by_label(label, exact=True).first
    opts = sel.locator("option").all_inner_texts()
    match = next((o for o in opts if o.strip() == value), None) or next((o for o in opts if value in o), None)
    assert match, f"No option like {value!r} in {label}: {opts[:20]}"
    sel.select_option(label=match)


@when(parsers.parse('I fill the admin inline row {n:d} field "{field}" with "{value}"'))
def admin_inline(app, n, field, value):
    f = frame(app)
    f.locator(f"[name$='-{n - 1}-{field}']").first.fill(value)


@when("I save the admin form")
def admin_save(app):
    frame(app).locator("input[name=_save]").click()
    app.page.wait_for_timeout(1000)
    wait_admin(app)


# ---- organizer side of approval flows ----------------------------------------------------------
def fresh_open(app, path):
    """Full page load: the organizer would see the admin's decision on their next visit, not in an
    already-open tab (the portal caches the profile in memory)."""
    app.page.goto(app.url(path), wait_until="domcontentloaded")
    app.wait_ready()
    app.settle(1500)


@when("the new organizer opens the organizer portal")
def org_opens_portal(app):
    fresh_open(app, "/organizer")


@when("the new organizer opens the KYC form")
def org_opens_kyc(app):
    fresh_open(app, "/organizer/kyc")


@when(parsers.parse('the organizer comes back to "{path}"'))
def org_comes_back(app, path):
    fresh_open(app, path)


@when(parsers.parse('I open my event "{title}"'))
def when_open_my_event(app, title):
    open_my_event(app, title)


@when(parsers.parse('I open the "{tab}" tab of my event'))
def open_event_tab(app, tab):
    slug = {"Overview": "", "Export list": "/attendees", "Event Details": "/details", "Tickets": "/tickets",
            "Discount": "/discount", "Check In": "/checkin", "Settings": "/settings"}[tab]
    app.go(app.vars["event_path"] + slug)
    app.settle(1500)


CARD_LABELS = ["LIVE", "PENDING APPROVAL", "COMPLETE", "CANCELLED", "DRAFT", "REJECTED"]


@then(parsers.parse('the My Events card "{title}" should show the status "{status}"'))
def card_status(app, title, status):
    app.go("/organizer/events")
    title_el = app.page.get_by_text(title, exact=True).filter(visible=True).first
    expect(title_el).to_be_visible(timeout=30_000)
    # Walk up from the title to the nearest element holding a status ribbon: that is the card.
    label = title_el.evaluate(
        """(el, labels) => { for (let n = el.parentElement; n; n = n.parentElement) {
               const hit = [...n.querySelectorAll('*')].find(x => labels.includes((x.textContent || '').trim()) && x.children.length === 0);
               if (hit) return hit.textContent.trim(); } return null }""",
        CARD_LABELS,
    )
    assert label == status.upper(), f"Card '{title}' shows {label!r}, expected {status.upper()!r}"


@when(parsers.parse('I change the live event title to "{title}" and send it for approval'))
def change_title(app, title):
    p = app.page
    p.get_by_role("button", name="Edit section").click()
    field = p.get_by_placeholder("Enter event title")
    field.fill(title)
    app.vars["new_title"] = title
    p.get_by_role("button", name="Send for approval").click()
    app.expect_toast("Changes sent for approval")


@when(parsers.parse('I request cancellation of my event because "{reason}"'))
def request_cancel(app, reason):
    p = app.page
    p.get_by_role("button", name="Cancel Event").first.click()
    dialog = p.locator("[role=dialog], .max-w-lg").filter(has_text="Cancel Event").last
    sel = dialog.locator("select").first
    opts = sel.locator("option").all_inner_texts()
    choice = next((o for o in opts if reason.lower() in o.lower()), opts[1])
    sel.select_option(label=choice)
    dialog.get_by_placeholder("Please provide more details about the cancellation...").fill(
        "Automated end-to-end test: please process this cancellation request.")
    dialog.get_by_role("button", name="Submit Request").click()
    app.settle(1500)


@then("the cancellation request should show a request ID")
def cancel_has_id(app):
    expect(app.page.get_by_text(re.compile(r"CR-\d{5}")).first).to_be_visible(timeout=30_000)
    app.vars["cr_id"] = re.search(r"CR-\d{5}", app.text()).group(0)


@when("I open the cancellation request in the admin")
def open_cr(app):
    open_admin_list(app, "Cancellation requests")
    open_row(app, app.vars["cr_id"])


@when("I tick the cancellation request in the admin list")
def tick_cr(app):
    open_admin_list(app, "Cancellation requests")
    tick_row(app, app.vars["cr_id"])


@then("the organizer should see the request ID of their cancellation")
def sees_cr(app):
    app.expect_text(app.vars["cr_id"])


@when("I sign in as the approved organizer")
def sign_in_bengal(app):
    org_login(app, personas.BENGAL_WAVE)


@then(parsers.parse('the public page of the event should show the title "{title}"'))
def public_title(app, title):
    app.go("/search?q=" + title.split()[0])
    expect(app.page.get_by_text(title).first).to_be_visible(timeout=30_000)


# ---- admin-managed lists shown to organizers ---------------------------------------------------
@given(parsers.parse('a unique name "{prefix}"'))
def unique_name(app, prefix):
    app.vars["unique"] = f"{prefix} {random.randint(10000, 99999)}"


@when(parsers.parse('I fill the admin field "{label}" with the unique name'))
def admin_fill_unique(app, label):
    admin_fill(app, label, app.vars["unique"])


@then("the admin list should show the unique name")
def list_has_unique(app):
    expect(frame(app).locator("#result_list").get_by_text(app.vars["unique"]).first).to_be_visible(timeout=30_000)


@when(parsers.parse('I start a new event in the wizard with category "{cat}" and sub-category "{sub}"'))
def wizard_cat(app, cat, sub):
    app.go("/organizer/events/new")
    p = app.page
    p.get_by_role("button", name=cat, exact=True).click()
    sel = p.locator("label:has-text('Event Sub-Category') select")
    sel.select_option(label=sub)
    app.settle(400)


@then("the wizard event type list should offer the unique name")
def wizard_offers(app):
    sel = app.page.locator("label:has-text('Event Type') select")
    expect(sel.locator("option", has_text=app.vars["unique"])).to_have_count(1, timeout=15_000)


@then("the event features should list the unique name")
def features_list_unique(app):
    app.page.get_by_role("button", name="Features", exact=True).or_(app.page.get_by_role("tab", name="Features")).first.click()
    app.settle(800)
    expect(app.page.get_by_text(app.vars["unique"]).first).to_be_visible(timeout=30_000)



# ---- approvals panel on the admin home ------------------------------------------------------
def approval_group(app, title: str):
    wait_admin(app)
    return frame(app).locator(f"section.sih-approval[data-group='{title}']")


@then(parsers.parse('the admin approvals panel should show {n:d} for "{title}"'))
def approvals_count(app, n, title):
    expect(approval_group(app, title).locator(".sih-count")).to_have_text(str(n), timeout=30_000)


@then(parsers.parse('the admin approvals panel group "{title}" should list "{text}"'))
def approvals_lists(app, title, text):
    expect(approval_group(app, title).locator("li", has_text=text)).to_have_count(1)


@then(parsers.parse('the public event page should show the title "{title}"'))
def admin_public_page(app, title):
    app.page.wait_for_url(lambda u: "/event/" in u, timeout=30_000)
    expect(app.page.get_by_role("heading", name=title).first).to_be_visible(timeout=30_000)


@when("I open the event page link of the first admin row")
def admin_open_event_page(app):
    wait_admin(app)
    frame(app).locator("#result_list a.sih-site-link").first.click()


@then(parsers.parse('the admin link "{text}" should show the document'))
def admin_doc_link(app, text):
    link = frame(app).get_by_role("link", name=text).first
    expect(link).to_be_visible(timeout=15_000)
    link.click()
    box = app.page.get_by_test_id("doc-preview")
    expect(box).to_be_visible(timeout=15_000)
    shown = box.locator("iframe, img").first
    expect(shown).to_be_visible()
    assert (shown.get_attribute("src") or "").startswith("blob:"), shown.get_attribute("src")
    app.page.get_by_role("dialog").get_by_role("button", name="Close").click()
    expect(box).to_have_count(0)
