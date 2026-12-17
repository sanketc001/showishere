"""Generic steps every feature can use. Area-specific steps live in steps/<area>_steps.py.

Text in quotes is matched against what the user sees on screen.
"""
import re

from playwright.sync_api import expect
from pytest_bdd import given, parsers, then, when

from support import personas


# ---- navigation ------------------------------------------------------------------------
@given(parsers.parse('I open "{path}"'))
@when(parsers.parse('I open "{path}"'))
def open_path(app, path):
    app.go(path)


@given("I open the home page")
@when("I open the home page")
def open_home(app):
    app.go("/")


@when("I reload the page")
def reload_page(app):
    app.reload()


@when("I go back")
def go_back(app):
    app.page.go_back()
    app.settle()


@then(parsers.parse('the address should contain "{fragment}"'))
def url_contains(app, fragment):
    expect(app.page).to_have_url(re.compile(".*" + re.escape(fragment) + ".*"), timeout=30_000)


@then(parsers.parse('I should be on "{path}"'))
def url_is(app, path):
    target = (app.base_path + path).rstrip("/")  # "/" on a sub-path site is ".../showishere" or ".../showishere/"
    expect(app.page).to_have_url(re.compile(re.escape(target) + r"/?([?#].*)?$"), timeout=30_000)


# ---- clicking and typing ---------------------------------------------------------------
@when(parsers.parse('I click "{text}"'))
@given(parsers.parse('I click "{text}"'))
def click(app, text):
    app.click(text)


@when(parsers.parse('I click "{text}" in the header'))
def click_header(app, text):
    app.page.locator("header").get_by_text(text, exact=True).filter(visible=True).first.click()
    app.settle()


@when(parsers.parse('I fill "{label}" with "{value}"'))
@given(parsers.parse('I fill "{label}" with "{value}"'))
def fill(app, label, value):
    app.fill(label, value)


@when(parsers.parse('I clear "{label}"'))
def clear(app, label):
    app.field(label).fill("")


@when(parsers.parse('I select "{value}" in "{label}"'))
def select(app, value, label):
    app.fill(label, value)


@when(parsers.parse('I check "{label}"'))
def check(app, label):
    app.page.get_by_label(label, exact=False).filter(visible=True).first.check()
    app.settle()


@when(parsers.parse('I press "{key}"'))
def press(app, key):
    app.page.keyboard.press(key)
    app.settle()


@when(parsers.parse("I wait {seconds:d} seconds"))
def wait_seconds(app, seconds):
    app.page.wait_for_timeout(seconds * 1000)


@when("I scroll to the bottom of the page")
def scroll_bottom(app):
    app.page.evaluate("""() => {
        window.scrollTo(0, document.body.scrollHeight);
        document.querySelectorAll('main, [class*=overflow-y-auto]').forEach(e => e.scrollTop = e.scrollHeight);
    }""")
    app.settle(600)


# ---- what is on screen -----------------------------------------------------------------
@then(parsers.parse('I should see "{text}"'))
def see(app, text):
    app.expect_text(text)


@then(parsers.parse('I should not see "{text}"'))
def not_see(app, text):
    app.expect_no_text(text)


@then(parsers.parse('I should see a toast "{text}"'))
def toast(app, text):
    app.expect_toast(text)


@then(parsers.parse('I should see the heading "{text}"'))
def heading(app, text):
    expect(app.page.get_by_role("heading", name=text).filter(visible=True).first).to_be_visible(timeout=15_000)


@then(parsers.parse('the "{text}" button should be disabled'))
def button_disabled(app, text):
    expect(app.page.get_by_role("button", name=text).filter(visible=True).first).to_be_disabled()


@then(parsers.parse('the "{text}" button should be enabled'))
def button_enabled(app, text):
    expect(app.page.get_by_role("button", name=text).filter(visible=True).first).to_be_enabled()


@then(parsers.parse('the "{label}" field should be read-only'))
def field_readonly(app, label):
    f = app.field(label)
    assert f.get_attribute("readonly") is not None or f.is_disabled(), f"{label} is editable"


@then(parsers.parse('the "{label}" field should contain "{value}"'))
def field_value(app, label, value):
    expect(app.field(label)).to_have_value(re.compile(".*" + re.escape(value) + ".*"))


@then("the page should have no errors")
def no_page_errors(request):
    from conftest import REC
    rec = request.node.stash[REC]
    assert not rec["page_errors"], "JavaScript errors: " + "; ".join(rec["page_errors"])


@then("the page should not scroll sideways")
def no_horizontal_scroll(app):
    over = app.page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    assert over <= 1, f"Page is {over}px wider than the screen"


# ---- people ------------------------------------------------------------------------------
@given("I am logged in as the approved organizer")
def login_bengal(app):
    app.organizer_login(personas.BENGAL_WAVE)


@given(parsers.parse('I am logged in as organizer "{phone}"'))
def login_org(app, phone):
    app.organizer_login(phone)


@given("I am logged in as a new organizer")
def login_new_org(app):
    phone = personas.new_phone()
    app.vars["phone"] = phone
    app.organizer_login(phone)
