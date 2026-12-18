"""Steps for the organizer KYC form (/organizer/kyc): profile, documents and agreement."""
from __future__ import annotations

import re
import struct
import tempfile
import zlib
from pathlib import Path

from playwright.sync_api import expect
from pytest_bdd import given, parsers, then, when

from support import personas

# Field names a reader sees -> data-field keys on the KYC form.
KYC_FIELDS = {
    "Organization name": "name",
    "PAN": "pan_number",
    "GST number": "gst_number",
    "GST declaration": "gst_declaration",
    "State": "state",
    "Address": "address",
    "Contact name": "contact_name",
    "Contact email": "contact_email",
    "Contact mobile": "contact_phone",
    "Account holder name": "bank_account_name",
    "Account type": "bank_account_type",
    "Bank name": "bank_name",
    "Account number": "bank_account_number",
    "Confirm account number": "confirm_account",
    "IFSC": "bank_ifsc",
    "PAN card": "pan_document",
    "Cancelled cheque": "cheque_document",
}

# Inputs of the profile step, by what the reader calls them.
KYC_INPUTS = {
    "Organization name": "[data-field=name] input",
    "PAN": "[data-field=pan_number] input",
    "GST number": "[data-field=gst_number] input",
    "State": "[data-field=state] select",
    "Address": "[data-field=address] textarea",
    "Contact name": "[data-field=contact_name] input",
    "Contact email": "[data-field=contact_email] input",
    "Contact mobile": "[data-field=contact_phone] input",
    "Account holder name": "[data-field=bank_account_name] input",
    "Account type": "[data-field=bank_account_type] select",
    "Bank name": "[data-field=bank_name] select",
    "Account number": "[data-field=bank_account_number] input",
    "Confirm account number": "[data-field=confirm_account] input",
    "IFSC": "[data-field=bank_ifsc] input",
}

ORG_NAME = "Rangmanch Test Productions"
ORG_PAN = "ABCDE1234F"
ORG_ADDRESS = "12 Park Street, Kolkata 700016"


# ---- test files --------------------------------------------------------------------------
_TMP = Path(tempfile.mkdtemp(prefix="e2e-files-"))


def png_bytes(w: int = 240, h: int = 90, rgb=(26, 43, 107)) -> bytes:
    """A real PNG image (solid colour with a white stripe), made without Pillow."""
    rows = []
    for y in range(h):
        stripe = h // 3 <= y < h // 3 + 6
        px = bytes((255, 255, 255) if stripe else rgb) * w
        rows.append(b"\x00" + px)
    raw = zlib.compress(b"".join(rows), 9)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", raw) + chunk(b"IEND", b"")


PDF_BYTES = (
    b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
    b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
)


def make_file(kind: str) -> str:
    """Files used in upload steps, created on first use."""
    makers = {
        "a small PDF": ("pan-card.pdf", lambda: PDF_BYTES),
        "a small JPG": ("cheque.jpg", lambda: png_bytes()),  # the server only checks the extension
        "a PNG image": ("pan-card.png", lambda: png_bytes()),
        "a text file": ("notes.txt", lambda: b"not a document"),
        "a 3 MB PDF": ("big-scan.pdf", lambda: PDF_BYTES + b"0" * (3 * 1024 * 1024)),
        "a signature image": ("signature.png", lambda: png_bytes(300, 100, (20, 20, 60))),
        "a banner image": ("banner.png", lambda: png_bytes(320, 180, (200, 60, 40))),
    }
    name, make = makers[kind]
    p = _TMP / name
    if not p.exists():
        p.write_bytes(make())
    return str(p)


# ---- helpers -----------------------------------------------------------------------------
def kyc_box(app, field: str):
    return app.page.locator(f"[data-field={KYC_FIELDS[field]}]").first


def kyc_input(app, field: str):
    return app.page.locator(KYC_INPUTS[field]).first


def footer_button(app, name: str):
    return app.page.locator("footer").get_by_role("button", name=name, exact=True).first


def set_kyc_value(app, field: str, value: str):
    el = kyc_input(app, field)
    if el.evaluate("e => e.tagName") == "SELECT":
        if field == "Account type":
            el.select_option(label=value)
        else:
            el.select_option(value)
    else:
        el.fill(value)
    app.page.wait_for_timeout(100)


def verify_contact_email(app, email: str):
    set_kyc_value(app, "Contact email", email)
    kyc_box(app, "Contact email").get_by_role("button", name="Verify").click()
    code = app.next_otp()
    app.page.locator("[role=dialog] input[aria-label='Digit 1']").click()
    app.page.keyboard.type(code, delay=30)
    expect(kyc_box(app, "Contact email").get_by_text("Verified")).to_be_visible(timeout=30_000)
    app.settle()


def fill_profile_step(app, with_gst: bool = True):
    set_kyc_value(app, "Organization name", ORG_NAME)
    set_kyc_value(app, "PAN", ORG_PAN)
    if with_gst:
        set_kyc_value(app, "GST number", "19ABCDE1234F1Z5")
    set_kyc_value(app, "State", "West Bengal")
    set_kyc_value(app, "Address", ORG_ADDRESS)
    set_kyc_value(app, "Contact name", "Anita Sen")
    email = personas.new_email("kyc")
    app.vars["kyc_email"] = email
    verify_contact_email(app, email)
    set_kyc_value(app, "Account holder name", "Anita Sen")
    set_kyc_value(app, "Account type", "Current")
    set_kyc_value(app, "Bank name", "State Bank of India")
    set_kyc_value(app, "Account number", "123456789012")
    set_kyc_value(app, "Confirm account number", "123456789012")
    set_kyc_value(app, "IFSC", "SBIN0001234")


def upload_into(app, field: str, kind: str):
    box = kyc_box(app, field)
    box.locator("input[type=file]").set_input_files(make_file(kind))
    app.page.wait_for_timeout(500)
    app.settle(800)


def scroll_kyc_to_end(app):
    app.page.locator("main").first.evaluate("el => el.scrollTo(0, el.scrollHeight)")
    app.page.wait_for_timeout(600)


def draw_signature(app):
    c = app.page.locator("[role=dialog] canvas").first
    c.scroll_into_view_if_needed()
    bb = c.bounding_box()
    x, y = bb["x"] + 30, bb["y"] + bb["height"] / 2
    app.page.mouse.move(x, y)
    app.page.mouse.down()
    for i in range(24):
        app.page.mouse.move(x + i * 12, y + (22 if i % 2 else -22), steps=2)
    app.page.mouse.up()
    app.page.wait_for_timeout(200)


def sign_agreement(app):
    expect(app.page.get_by_role("button", name="Create your signature")).to_be_visible(timeout=60_000)
    scroll_kyc_to_end(app)
    app.page.get_by_role("button", name="Create your signature").click()
    draw_signature(app)
    app.page.get_by_role("button", name="Submit Signature").click()
    expect(app.page.get_by_role("button", name="Delete Signature")).to_be_visible(timeout=30_000)
    app.settle()


def reach_kyc_form(app):
    phone = personas.new_phone()
    app.vars["phone"] = phone
    app.organizer_login(phone)
    expect(app.page).to_have_url(re.compile(r".*/organizer/kyc"), timeout=30_000)
    expect(app.page.get_by_text("Complete your KYC")).to_be_visible(timeout=30_000)


def complete_profile_step(app):
    fill_profile_step(app)
    footer_button(app, "Proceed").click()
    expect(app.page.get_by_text("Upload PAN card")).to_be_visible(timeout=30_000)
    app.settle()


def complete_documents_step(app):
    upload_into(app, "PAN card", "a small PDF")
    expect(kyc_box(app, "PAN card").get_by_text("Uploaded").first).to_be_visible(timeout=30_000)
    upload_into(app, "Cancelled cheque", "a small JPG")
    expect(kyc_box(app, "Cancelled cheque").get_by_text("Uploaded").first).to_be_visible(timeout=30_000)
    footer_button(app, "Proceed").click()
    expect(app.page.get_by_role("button", name="Create your signature")).to_be_visible(timeout=60_000)
    app.settle()


def submit_kyc(app):
    footer_button(app, "Sign Agreement").click()
    expect(app.page.get_by_role("heading", name="Signed agreement")).to_be_visible(timeout=15_000)
    app.page.locator("[role=dialog]").get_by_role("button", name="Submit", exact=True).click()
    expect(app.page.get_by_text("KYC Submitted Successfully!")).to_be_visible(timeout=60_000)


# ---- Given ---------------------------------------------------------------------------------
@given("I am a new organizer on the KYC form")
def new_org_on_kyc(app):
    reach_kyc_form(app)


@given("I have filled in every KYC profile detail")
def given_profile_filled(app):
    fill_profile_step(app)


@given("I have completed the KYC profile step")
def given_profile_done(app):
    complete_profile_step(app)


@given("I have uploaded both KYC documents")
def given_docs_done(app):
    complete_documents_step(app)


@given("I have signed the agreement")
def given_signed(app):
    sign_agreement(app)


@given("I am a new organizer who has submitted the KYC")
def given_submitted(app):
    reach_kyc_form(app)
    complete_profile_step(app)
    complete_documents_step(app)
    sign_agreement(app)
    submit_kyc(app)
    app.page.get_by_role("button", name="Go to profile").click()
    expect(app.page).to_have_url(re.compile(r".*/organizer/profile"), timeout=30_000)
    app.settle()


# ---- step 1: profile -------------------------------------------------------------------------
@when(parsers.parse('I enter "{value}" as the KYC {field}'))
def enter_kyc(app, value, field):
    set_kyc_value(app, field, value)


@when("I click Proceed on the KYC form")
def kyc_proceed(app):
    footer_button(app, "Proceed").click()
    app.settle(700)


@when("I click Save details on the KYC form")
def kyc_save(app):
    footer_button(app, "Save details").click()
    app.settle(800)


@when("I click Back on the KYC form")
def kyc_back(app):
    footer_button(app, "Back").click()
    app.settle(600)


@then("the KYC fields below should be flagged")
def kyc_flagged_table(app, datatable):
    for field, message in datatable[1:]:
        box = kyc_box(app, field)
        expect(box.get_by_text(message, exact=True).first).to_be_visible(timeout=10_000)


@then(parsers.parse('the KYC {field} should be flagged with "{message}"'))
def kyc_flagged(app, field, message):
    expect(kyc_box(app, field).get_by_text(message, exact=True).first).to_be_visible(timeout=10_000)


@then(parsers.parse("the KYC {field} should not be flagged"))
def kyc_not_flagged(app, field):
    expect(kyc_box(app, field).locator(".text-red-500")).to_have_count(0, timeout=10_000)


@then(parsers.parse("the cursor should be in the KYC {field}"))
def kyc_focus(app, field):
    app.page.wait_for_timeout(600)
    got = app.page.evaluate("document.activeElement?.closest('[data-field]')?.dataset.field || ''")
    assert got == KYC_FIELDS[field], f"Focus is on '{got}', expected {KYC_FIELDS[field]}"


@then(parsers.parse("the KYC {field} should be scrolled into view"))
def kyc_in_view(app, field):
    app.page.wait_for_timeout(800)
    expect(kyc_box(app, field)).to_be_in_viewport()


@then(parsers.parse('the KYC {field} should contain "{value}"'))
def kyc_value(app, field, value):
    expect(kyc_input(app, field)).to_have_value(value)


@then(parsers.parse("the KYC {field} should be locked"))
def kyc_locked(app, field):
    el = kyc_input(app, field)
    assert el.get_attribute("readonly") is not None, f"{field} is still editable"


@then(parsers.parse("the KYC {field} should show as verified"))
def kyc_verified(app, field):
    expect(kyc_box(app, field).get_by_text("Verified")).to_be_visible(timeout=15_000)


@then("the GST declaration box should not be shown")
def gst_box_hidden(app):
    expect(app.page.locator("[data-field=gst_declaration]")).to_have_count(0)


@then("the GST declaration box should be shown")
def gst_box_shown(app):
    expect(app.page.locator("[data-field=gst_declaration]")).to_be_visible()


@then(parsers.parse("the KYC stepper should show step {n:d} as current"))
def stepper_current(app, n):
    names = ["Create profile", "Upload document", "Sign Agreement"]
    expect(app.page.get_by_text(names[n - 1], exact=True).filter(visible=True).first).to_be_visible(timeout=15_000)
    expect(app.page.locator("span.bg-accent", has_text=str(n)).filter(visible=True).first).to_be_visible(timeout=15_000)


# GST declaration popup
@when("I open the GST declaration")
def open_gst(app):
    kyc_box(app, "GST declaration").get_by_role("button", name="GST Declaration").click()
    expect(app.page.get_by_role("dialog")).to_be_visible()


@when("I tick the GST declaration box on the form")
def tick_gst_form(app):
    kyc_box(app, "GST declaration").locator("input[type=checkbox]").click()
    app.settle()


@then("the GST declaration popup should be open")
def gst_popup_open(app):
    expect(app.page.get_by_role("dialog").get_by_role("heading", name="GST Declaration")).to_be_visible()


@then("the GST declaration checkbox should be disabled")
def gst_cb_disabled(app):
    expect(app.page.locator("[role=dialog] input[type=checkbox]")).to_be_disabled()


@then("the GST declaration checkbox should be enabled")
def gst_cb_enabled(app):
    expect(app.page.locator("[role=dialog] input[type=checkbox]")).to_be_enabled()


@then("the Proceed button of the GST declaration should be disabled")
def gst_proceed_disabled(app):
    expect(app.page.get_by_role("dialog").get_by_role("button", name="Proceed")).to_be_disabled()


@when("I scroll the GST declaration to the end")
def gst_scroll(app):
    app.page.locator("[role=dialog] .overflow-y-auto").first.evaluate("el => el.scrollTo(0, el.scrollHeight)")
    app.page.wait_for_timeout(400)


@when("I tick the GST declaration checkbox")
def gst_tick(app):
    app.page.locator("[role=dialog] input[type=checkbox]").check()


@when("I click Proceed on the GST declaration")
def gst_proceed(app):
    app.page.get_by_role("dialog").get_by_role("button", name="Proceed").click()
    app.settle()


@when("I click Cancel on the GST declaration")
def gst_cancel(app):
    app.page.get_by_role("dialog").get_by_role("button", name="Cancel").click()
    app.settle()


@then("the GST declaration should be accepted on the form")
def gst_accepted(app):
    expect(kyc_box(app, "GST declaration").locator("input[type=checkbox]")).to_be_checked()


@then("the GST declaration should not be accepted on the form")
def gst_not_accepted(app):
    expect(kyc_box(app, "GST declaration").locator("input[type=checkbox]")).not_to_be_checked()


# Email verification
@when("I enter a new contact email")
def new_contact_email(app):
    email = personas.new_email("kyc")
    app.vars["kyc_email"] = email
    set_kyc_value(app, "Contact email", email)


@then("the Verify link should not be shown for the contact email")
def no_verify_link(app):
    expect(kyc_box(app, "Contact email").get_by_role("button", name="Verify")).to_have_count(0)


@when("I click Verify next to the contact email")
def click_verify(app):
    kyc_box(app, "Contact email").get_by_role("button", name="Verify").click()
    expect(app.page.get_by_role("dialog").get_by_text("Verify Email Address")).to_be_visible()


@when("I enter a wrong email OTP")
def wrong_email_otp(app):
    app.vars["email_otp"] = app.next_otp()  # keep the real code for a later step
    app.page.locator("[role=dialog] input[aria-label='Digit 1']").click()
    app.page.keyboard.type("000000", delay=30)
    app.settle(800)


@when("I enter the email OTP I received")
def right_email_otp(app):
    code = app.vars.pop("email_otp", None) or app.next_otp()
    app.page.locator("[role=dialog] input[aria-label='Digit 1']").click()
    app.page.keyboard.type(code, delay=30)
    app.settle(1200)


@then(parsers.parse('the email verification should say "{text}"'))
def email_verify_error(app, text):
    expect(app.page.get_by_role("dialog").get_by_text(text)).to_be_visible(timeout=15_000)


@then("the email verification popup should close")
def email_popup_closed(app):
    expect(app.page.get_by_role("dialog")).to_have_count(0, timeout=15_000)


# ---- step 2: documents -----------------------------------------------------------------------
@when(parsers.parse('I upload {kind} as the {field}'))
def upload_doc(app, kind, field):
    upload_into(app, field, kind)


@then(parsers.parse('the {field} upload should show "{text}"'))
def upload_shows(app, field, text):
    expect(kyc_box(app, field).get_by_text(text).first).to_be_visible(timeout=30_000)


@then(parsers.parse("the {field} upload should have a View link"))
def upload_view(app, field):
    expect(kyc_box(app, field).get_by_role("button", name="View", exact=True)).to_be_visible(timeout=30_000)


@when(parsers.parse("I click View on the {field} upload"))
def upload_click_view(app, field):
    kyc_box(app, field).get_by_role("button", name="View", exact=True).click()


def doc_preview(app):
    box = app.page.get_by_test_id("doc-preview")
    expect(box).to_be_visible(timeout=15_000)
    return box


@then("the document preview should show a PDF")
def doc_preview_pdf(app):
    frame = doc_preview(app).locator("iframe")
    expect(frame).to_be_visible()
    assert (frame.get_attribute("src") or "").startswith("blob:"), frame.get_attribute("src")


@then("the document preview should show the image")
def doc_preview_image(app):
    img = doc_preview(app).locator("img")
    expect(img).to_be_visible()
    app.page.wait_for_function("el => el.complete && el.naturalWidth > 0", arg=img.element_handle(), timeout=10_000)


@when("I close the document preview")
def doc_preview_close(app):
    app.page.get_by_role("dialog").get_by_role("button", name="Close").click()
    expect(app.page.get_by_test_id("doc-preview")).to_have_count(0)


@when(parsers.parse('I open the "{name}" document on my profile'))
def profile_open_doc(app, name):
    app.page.get_by_role("button", name=name, exact=True).click()


@then("the signed agreement review should be wide")
def review_wide(app):
    box = app.page.get_by_role("dialog").bounding_box()
    vw = app.page.viewport_size["width"]
    assert box and box["width"] >= min(1100, vw * 0.85), f"review dialog is {box and box['width']}px wide (viewport {vw})"


@then("the KYC GST number field should not be shown")
def gst_field_hidden(app):
    expect(app.page.locator("[data-field=gst_number]")).to_have_count(0)


@then("the KYC GST number field should be shown")
def gst_field_shown(app):
    expect(app.page.locator("[data-field=gst_number] input")).to_be_visible()


@when("I untick the GST declaration on the form")
def untick_gst(app):
    kyc_box(app, "GST declaration").locator("input[type=checkbox]").uncheck()


@then(parsers.parse('the KYC GST number placeholder should be "{text}"'))
def gst_placeholder(app, text):
    expect(kyc_input(app, "GST number")).to_have_attribute("placeholder", text)


@then("the KYC Bank name should be a drop-down")
def bank_is_select(app):
    assert kyc_input(app, "Bank name").evaluate("e => e.tagName") == "SELECT"


def bank_options(app):
    return [o.strip() for o in kyc_input(app, "Bank name").locator("option").all_inner_texts()]


@then(parsers.parse('the KYC bank list should offer "{names}"'))
def bank_offers(app, names):
    opts = bank_options(app)
    for n in [x.strip() for x in names.split(",")]:
        assert n in opts, f"{n!r} not in {opts}"


@then(parsers.parse('the KYC bank list should not offer "{name}"'))
def bank_not_offers(app, name):
    assert name not in bank_options(app)


@then(parsers.parse("the KYC bank list should have {n:d} banks"))
def bank_count(app, n):
    opts = [o for o in bank_options(app) if o != "Select bank"]
    assert len(opts) == n, f"{len(opts)} banks: {opts}"


@when(parsers.parse("I remove the uploaded {field}"))
def remove_doc(app, field):
    kyc_box(app, field).get_by_role("button", name="Remove file").click()
    app.settle(800)


@then(parsers.parse("the {field} upload should be empty"))
def upload_empty(app, field):
    expect(kyc_box(app, field).get_by_role("link", name="View")).to_have_count(0, timeout=15_000)
    expect(kyc_box(app, field).get_by_text("Uploaded")).to_have_count(0)


# ---- step 3: agreement -----------------------------------------------------------------------
@then(parsers.parse('the agreement should mention "{text}"'))
def agreement_mentions(app, text):
    expect(app.page.locator("article").get_by_text(text).first).to_be_visible(timeout=60_000)


@then("the agreement should show my organization details")
def agreement_org(app):
    art = app.page.locator("article")
    expect(art.get_by_text(ORG_NAME).first).to_be_visible(timeout=60_000)
    expect(art.get_by_text(ORG_PAN).first).to_be_attached()
    expect(art.get_by_text(ORG_ADDRESS).first).to_be_attached()


@then("I should be asked to scroll to the end before signing")
def must_scroll(app):
    expect(app.page.get_by_role("button", name="Create your signature")).to_be_disabled(timeout=60_000)
    expect(app.page.get_by_text("Scroll to the end to sign")).to_be_visible()


@when("I scroll the agreement to the end")
def scroll_agreement(app):
    scroll_kyc_to_end(app)


@then("I should be able to create my signature")
def can_sign(app):
    expect(app.page.get_by_role("button", name="Create your signature")).to_be_enabled()


@when("I click Create your signature")
def open_pad(app):
    app.page.get_by_role("button", name="Create your signature").click()
    expect(app.page.get_by_role("dialog").get_by_text("Sign the agreement")).to_be_visible()


@then("the signature pad should show my name and today's date")
def pad_details(app):
    d = app.page.get_by_role("dialog")
    expect(d.get_by_text("Name:")).to_be_visible()
    expect(d.get_by_text("Anita Sen")).to_be_visible()
    expect(d.get_by_text("Date:")).to_be_visible()


@then("the Submit Signature button should be disabled")
def submit_sig_disabled(app):
    expect(app.page.get_by_role("button", name="Submit Signature")).to_be_disabled()


@when("I draw my signature")
def draw(app):
    draw_signature(app)


@when("I switch the signature pad to Upload")
def pad_upload_mode(app):
    app.page.get_by_role("dialog").get_by_role("button", name="Upload", exact=True).click()


@when("I choose a signature image")
def choose_sig(app):
    app.page.locator("[role=dialog] input[type=file]").set_input_files(make_file("a signature image"))
    expect(app.page.get_by_alt_text("Signature preview")).to_be_visible(timeout=15_000)


@when("I click Submit Signature")
def submit_sig(app):
    app.page.get_by_role("button", name="Submit Signature").click()
    app.settle(1000)


@then("my signature should appear on the agreement")
def sig_on_agreement(app):
    expect(app.page.get_by_alt_text("Your signature").first).to_be_visible(timeout=30_000)
    expect(app.page.get_by_role("button", name="Delete Signature")).to_be_visible()


@then("the agreement should show when and from where it was signed")
def signed_meta(app):
    art = app.page.locator("article")
    signed = art.locator("p", has_text="Signed at:").first.inner_text()
    assert re.search(r"\d", signed), f"No signing time shown: {signed!r}"
    expect(art.locator("p", has_text="Signed with IP:").first).to_be_visible()


@when("I click Delete Signature")
def delete_sig(app):
    app.page.get_by_role("button", name="Delete Signature").click()
    app.settle(1000)


@then("the agreement should not be signed")
def not_signed(app):
    expect(app.page.get_by_role("button", name="Create your signature")).to_be_visible(timeout=15_000)
    expect(app.page.get_by_alt_text("Your signature")).to_have_count(0)


@when("I click Sign Agreement on the KYC form")
def click_sign_agreement(app):
    footer_button(app, "Sign Agreement").click()
    app.settle(800)


@then("the signed agreement should open for review")
def review_open(app):
    d = app.page.get_by_role("dialog")
    expect(d.get_by_role("heading", name="Signed agreement")).to_be_visible(timeout=15_000)
    expect(d.get_by_alt_text("Your signature").first).to_be_visible()


@when("I submit the KYC from the review")
def submit_review(app):
    app.page.get_by_role("dialog").get_by_role("button", name="Submit", exact=True).click()
    app.settle(1500)


@when("I go back from the review")
def back_review(app):
    app.page.get_by_role("dialog").get_by_role("button", name="Back", exact=True).click()
    app.settle()


@then("the KYC submitted popup should be shown")
def submitted_popup(app):
    expect(app.page.get_by_role("dialog").get_by_text("KYC Submitted Successfully!")).to_be_visible(timeout=60_000)


# ---- mobile ------------------------------------------------------------------------------------
@then(parsers.parse('the KYC stepper should show only "{name}"'))
def only_current_step(app, name):
    main = app.page.locator("main")
    for other in ["Create profile", "Upload document", "Sign Agreement"]:
        loc = main.get_by_text(other, exact=True).filter(visible=True)
        if other == name:
            expect(loc.first).to_be_visible(timeout=30_000)
        else:
            expect(loc).to_have_count(0)


@then("the KYC help strip should be visible")
def strip_visible(app):
    expect(app.page.get_by_text("Fill all required fields and verify the contact email to proceed.")).to_be_visible()


@then("the KYC help strip should be hidden")
def strip_hidden(app):
    expect(app.page.get_by_text("Fill all required fields and verify the contact email to proceed.")).to_have_count(0, timeout=5_000)


@when("I scroll down the KYC form")
def scroll_kyc_down(app):
    app.page.locator("main").first.evaluate("el => el.scrollTo(0, 400)")
    app.page.wait_for_timeout(500)


@when("I scroll back to the top of the KYC form")
def scroll_kyc_top(app):
    app.page.locator("main").first.evaluate("el => el.scrollTo(0, 0)")
    app.page.wait_for_timeout(500)


@then("the KYC footer buttons should stay on screen")
def footer_on_screen(app):
    f = app.page.locator("footer").first
    expect(f).to_be_in_viewport()
    vh = app.page.viewport_size["height"]
    box = f.bounding_box()
    assert abs(box["y"] + box["height"] - vh) <= 2, f"Footer ends at {box['y'] + box['height']}, screen is {vh}"


@then("the KYC header should stay at the top")
def header_top(app):
    box = app.page.locator("header").first.bounding_box()
    assert abs(box["y"]) <= 1, f"Header moved to y={box['y']}"


@when(parsers.parse("I clear the KYC {field}"))
def clear_kyc(app, field):
    set_kyc_value(app, field, "")
