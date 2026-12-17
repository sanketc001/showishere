"""Organizer agreement (text from ref_layout/Create KYC/sign agreement _text.docx).

`agreement_blocks(org)` returns a list of blocks rendered both by the KYC page
and by `agreement_pdf(org)`. Inline **bold** markup is allowed in text.

Block types:
  {"type": "title", "text"}            centred heading
  {"type": "h", "text"}                section heading
  {"type": "p", "text"}                paragraph
  {"type": "list", "items": [...]}     indented items (already lettered/numbered)
  {"type": "table", "head": [...], "rows": [[...]]}
  {"type": "signature"}                organizer signatory block
"""
import base64
import io
import re

from django.utils import timezone

SIH_NAME = "Showishere"
SIH_ADDRESS = "16 Feet Road, Boardghar, North 24 Parganas, West Bengal 700110"
VALID_MONTHS = 11


def _d(value, with_time=False):
    if not value:
        return ""
    value = timezone.localtime(value)
    return value.strftime("%d %B %Y, %I:%M %p") if with_time else value.strftime("%d %B %Y")


def org_particulars(org):
    kind = "Individual" if org.is_individual else "Organization"
    bank = ", ".join(filter(None, [
        org.bank_account_name, org.bank_name, f"A/c no. {org.bank_account_number}" if org.bank_account_number else "",
        org.get_bank_account_type_display() if org.bank_account_type else "", f"IFSC {org.bank_ifsc}" if org.bank_ifsc else "",
    ]))
    return {
        "name": org.name or "—",
        "kind": kind,
        "address": org.address or ", ".join(filter(None, [org.city, org.state])) or "—",
        "pan": org.pan_number or "—",
        "gst": org.gst_number or "N/A",
        "signatory": org.contact_name or "—",
        "email": org.contact_email or "—",
        "bank": bank or "—",
    }


CHECKLIST = [
    ("1", "Ticketing", "Ticket format finalized", "M-Ticket / QR Ticket / Digital Ticket"),
    ("2.1", "Event Planning", "Event layout finalized", "Yes"),
    ("2.2", "", "Stage/screen location finalized", "Yes"),
    ("2.3", "", "Seating/zone layout finalized", "Yes"),
    ("2.4", "Timing", "Event timing finalized", "Yes"),
    ("2.5", "", "Gate opening time finalized", "Yes"),
    ("2.6", "", "Event duration communicated", "Yes"),
    ("2.7", "Facilities", "Parking information available", "Yes, where applicable"),
    ("2.8", "", "Washroom availability communicated", "Yes"),
    ("2.9", "", "Food and beverage information communicated", "Yes, where applicable"),
    ("2.10", "Accessibility", "Accessibility/PWD arrangements communicated", "Yes, where applicable"),
    ("3.1", "Parking", "Adequate parking", "Appropriate to venue capacity"),
    ("3.2", "", "Entry/exit and pickup/drop-off areas", "Clearly designated"),
    ("3.3", "Navigation", "Venue and gate information", "Clearly communicated"),
    ("3.4", "Signage", "Directional signage", "Adequate and visible"),
    ("4.1", "Pre-Entry", "Holding/waiting area", "Where reasonably required"),
    ("4.2", "", "Drinking water", "Available where reasonably required"),
    ("5.1", "Entry", "Separate access for applicable zones", "Yes, where applicable"),
    ("5.2", "", "Adequate ingress capacity", "Appropriate to expected attendance"),
    ("5.3", "", "Ticket scanning equipment", "Tested and operational"),
    ("5.4", "", "Manual contingency procedure", "Available"),
    ("6.1", "Viewing", "Unreasonable obstruction of view", "Avoided where applicable"),
    ("6.2", "", "Screens/displays", "Provided where reasonably required"),
    ("7.1", "F&B", "Drinking water availability", "Adequate"),
    ("7.2", "", "Food access", "As communicated to Customers"),
    ("7.3", "", "Menu and pricing visibility", "Clear, where applicable"),
    ("8.1", "Washrooms", "Adequate washroom access", "Appropriate to attendance and Applicable Law"),
    ("8.2", "", "Housekeeping", "Adequate staffing"),
    ("8.3", "Hygiene", "Hand wash / sanitizer", "Available where appropriate"),
    ("9.1", "Emergency", "Emergency exits", "Clearly identified and accessible"),
    ("9.2", "", "First-aid arrangements", "Available"),
    ("9.3", "Security", "Security personnel", "Appropriate to Event risk and attendance"),
    ("10", "On-site Support", "On-site customer helpdesk/contact", "Available"),
    ("11", "Accessibility", "Wheelchair/PWD accessibility", "Where applicable and required"),
    ("12", "Permissions", "Venue and statutory approvals", "Obtained before Event"),
    ("13", "Insurance", "Appropriate insurance", "Obtained where required or commercially appropriate"),
    ("14", "Communication", "Emergency contact persons", "Shared with relevant teams"),
    ("15", "Ticketing", "Final inventory reconciliation", "Completed before gates open"),
]


def agreement_blocks(org, signed_on=None):
    o = org_particulars(org)
    when = signed_on or org.agreement_signed_at or timezone.now()
    entity = (
        "an individual" if org.is_individual
        else "a Company incorporated under the Companies Act, 2013"
    )
    P = lambda text: {"type": "p", "text": text}  # noqa: E731
    H = lambda text: {"type": "h", "text": text}  # noqa: E731
    L = lambda *items: {"type": "list", "items": list(items)}  # noqa: E731
    return [
        {"type": "title", "text": "AGREEMENT"},
        P(f"This agreement is made on this **{_d(when)}** (Signing Date) by and between:"),
        P(f"**The {SIH_NAME}**, a company incorporated under the Indian Companies Act, 2013 having its registered office located at "
          f"{SIH_ADDRESS} (hereinafter referred to as “ShowIsHere”, which expression shall unless repugnant to the context or "
          "meaning thereof be deemed to include a reference to its successors and permitted assigns);"),
        P("And"),
        P(f"**{o['name']}**, {entity} having its registered office located at {o['address']} PAN: {o['pan']} GST: {o['gst']} "
          "(hereinafter referred to as **'Event Organizer'** which expression shall unless repugnant to the context or meaning "
          "thereof be deemed to include a reference to its successors and permitted assigns);"),
        P("ShowIsHere and Event Organizer shall hereinafter be individually referred to as a **'Party'** and collectively as the **'Parties'**."),
        H("Recitals:"),
        L("a. The Event (as defined herein) is owned and organized by the Event Organizer, which has appointed itself/the requisite persons for managing and conducting the Event.",
          "b. ShowIsHere is engaged in the business of providing online ticket booking services through its digital platforms (showishere.com), enabling customers to remotely reserve / book tickets for various entertainment events without the necessity of accessing any physical ticketing outlet or point of sale.",
          "c. The Event Organizer has approached ShowIsHere for availing its ticketing services, pursuant to which the Parties have agreed to enter into this Agreement to set forth the terms and conditions governing the online/remote booking and sale of tickets for the Event and matters incidental thereto."),
        P("**NOW THEREFORE,** in consideration of the mutual covenants, promises and obligations contained herein, the Parties, intending to be legally bound, hereby agree as follows:"),
        H("1. Definitions"),
        P("Unless the context otherwise requires, the following expressions shall have the meanings set out below:"),
        L("1.1 **“Confidential Information”** means and includes all information of a confidential or proprietary nature disclosed by either Party, whether directly or indirectly, to the other Party or its directors, employees, representatives, advisors or consultants, in connection with this Agreement, including, without limitation, business and commercial information, technical information, data, ideas, concepts, know-how, processes, designs, specifications, drawings, software, reports, studies, Intellectual Property Rights and other proprietary information, whether disclosed orally, in writing, electronically, digitally or in any other form.",
          "1.2 **“Customers”** means any individual or entity that purchases, reserves, receives or otherwise obtains a Ticket through the ShowIsHere Platform or through any authorized sales channel.",
          "1.3 **“Event”** means the event or events listed by the Event Organizer through the ShowIsHere Platform.",
          "1.4 **“Event Date”** means the date or dates scheduled by the Event Organizer for the holding of the Event and notified to ShowIsHere from time to time.",
          "1.5 **“Event Content”** means all text, photographs, videos, artwork, logos, trademarks, descriptions, artist information, venue information, schedules, prices and other materials supplied by or on behalf of the Event Organizer.",
          "1.6 **“Venue”** means the physical or virtual location(s) as informed by Event Organizer to ShowIsHere in writing from time to time.",
          "1.7 **“Intellectual Property Rights”** means all rights in and to copyrights, trademarks, trade names, logos, domain names, designs, patents, inventions, databases, software, know-how, trade secrets and all other intellectual property or proprietary rights, whether registered or unregistered, together with all applications, registrations, renewals, extensions and modifications thereof.",
          "1.8 **“Ticket”** means a physical or electronic ticket, reservation, pass, QR code, booking confirmation or other entitlement made through the Platform that permits the holder to attend or access the applicable Event subject to the Event terms.",
          "1.9 **“Losses”** shall mean and include all losses, damages, liabilities, claims, demands, penalties, costs, charges, expenses and disbursements of any nature whatsoever, whether actual or incurred, including reasonable legal fees and expenses arising out of or in connection with the investigation, defence, settlement, appeal or enforcement of any claim, action or proceeding.",
          "1.10 **“Force Majeure Event”** means an event beyond the reasonable control of the affected Party, including natural disasters, flood, fire, epidemic, pandemic, war, terrorism, riots, civil disturbance, governmental restrictions, lockdown, judicial orders, changes in law, technical infrastructure failure, telecommunications failure or other similar circumstances."),
        H("2. Appointment and Services"),
        L("2.1 The Event Organizer hereby appoints ShowIsHere, to provide the following Platform (“Services”) in connection with the Event(s), subject to this Agreement and the applicable Commercial Terms.",
          "2.2 Subject to the terms and conditions of this Agreement, ShowIsHere may provide some or all of the following Ticketing Services:"),
        L("a. facilitate creation and listing of Events on the ShowIsHere Platform;",
          "b. enable creation of Ticket categories, prices, quantities and sale periods;",
          "c. facilitate online and remote sale or reservation of Tickets;",
          "d. provide QR-code, mobile-ticket or other digital ticketing functionality;",
          "e. maintain and manage Ticket inventory through the Creator Dashboard or other systems;",
          "f. provide sales and inventory reports;",
          "g. facilitate ticket validation, redemption or scanning, where such services are agreed;",
          "h. provide access to the Creator Dashboard;",
          "i. collect Ticket amounts on behalf of the Event Organizer, subject to this Agreement;",
          "j. facilitate refunds where applicable;",
          "k. provide customer-facing ticketing communications and transactional notifications;",
          "l. provide promotional, marketing, advertising or discovery services only where separately agreed; and",
          "m. provide box-office, on-ground staffing, equipment or other event-day support only where separately agreed in writing."),
        L("2.3 ShowIsHere is not responsible for booking of Tickets through any medium or at any location or any physical point of sale other than the following platform.",
          "2.4 ShowIsHere may provide promotional or marketing support upon request and subject to separate agreement.",
          "2.5 ShowIsHere does not guarantee any minimum number of Ticket sales, revenue, audience attendance, Event popularity, visibility, marketing performance or commercial success.",
          "2.6 Unless otherwise expressly agreed in writing, ShowIsHere acts as a technology and ticketing service provider facilitating transactions between the Event Organizer and Customers. The Event itself remains the sole responsibility of the Event Organizer.",
          "2.7 ShowIsHere shall use commercially reasonable efforts to maintain the availability and functioning of the ShowIsHere Platform. However, the Platform may occasionally be unavailable due to maintenance, upgrades, network failures, third-party service interruptions, security requirements, force majeure events or other circumstances beyond ShowIsHere's reasonable control."),
        H("3. Right to Review and Delist"),
        L("3.1 ShowIsHere may review Event Content before or after publication. Publication of an Event shall not constitute an endorsement, guarantee or certification of the Event.",
          "3.2 ShowIsHere may refuse to publish, suspend, modify visibility of or remove an Event or Event Content(s) where:"),
        L("a. the information is inaccurate or misleading;", "b. the Event or Content appears to violate Applicable Law;",
          "c. required permissions or documentation are not provided;",
          "d. there is a reasonable concern regarding public safety, fraud or customer harm;",
          "e. the Event may infringe third-party Intellectual Property Rights;", "f. the Event Organizer breaches this Agreement; or",
          "g. ShowIsHere reasonably considers such action necessary to protect Customers, the Platform or its reputation."),
        P("Where reasonably practicable, ShowIsHere shall notify the Event Organizer of such action."),
        H("4. Responsibility of Event Organizer"),
        L("4.1 The Event Organizer shall be solely responsible for end to end activities of the Event.",
          "4.2 Without limitation, the Event Organizer shall:"),
        L("a. provide complete, accurate and up-to-date information regarding the Event;",
          "b. notify ShowIsHere of all discounts, schemes and benefits that it intends to offer in relation to Tickets;",
          "c. obtain, at its sole cost and expense, all necessary approvals, permissions, licenses, no-objection certificates, clearances and statutory authorizations from the relevant governmental and regulatory authorities as may be required for the lawful conduct of the Event and availing of the Services, and any failure to obtain or maintain the same shall constitute a material breach of this Agreement;",
          "d. take all reasonable and necessary steps to ensure the safety, security and welfare of Customers, staff, artists and other attendees;",
          "e. immediately notify ShowIsHere of any postponement, cancellation, venue change, timing change, material change or other circumstance affecting Customers;",
          "f. defend at its cost, any suit, claim or action brought against ShowIsHere in connection with the Services or the Event;",
          "g. be solely responsible for any injury, death, property damage (whether owned or contracted), loss or claim arising from the organization or conduct of the Event, except to the extent caused solely by ShowIsHere's proven wilful misconduct;",
          "h. ensure that the Venue is suitable for the Event and has adequate facilities, access, exits, security, emergency arrangements and other infrastructure reasonably required for the Event;",
          "i. be responsible for handling and resolving all Customer complaints relating to the Event, including those arising from the quality of the Event, cancellation, postponement, entry, Venue conditions, performer-related issues or any other matters within the Organizer’s control;",
          "j. not involve in any illegal or unfair trade business;",
          "k. not deny entry to a Customer holding a valid Ticket except for lawful and reasonable grounds, including fraud, duplication, invalidation, safety requirements or violation of published Event terms;",
          "l. comply with all Applicable Laws relating to the Event, including laws and regulations concerning public safety, fire safety, local permissions, taxation, consumer protection, intellectual property and other applicable requirements."),
        L("4.3 Without prejudice to any rights of ShowIsHere, the Event Organizer shall promptly notify ShowIsHere if it is unable to fulfill its obligations mentioned above, whether or not on account of reasons attributable to it."),
        H("5. Responsibility of ShowIsHere"),
        L("5.1 ShowIsHere shall render the Services in a professional and competent manner."),
        H("6. Consideration and Payment Terms"),
        L("6.1 Subject to the terms of this Agreement, ShowIsHere shall be entitled to charge the Event Organizer a commission fee of **8% (eight percent)** plus applicable Taxes on the total Ticketing Revenue (the “Convenience Fee”). This fee covers applicable payment gateway charges and platform fees and will be automatically deducted from the Event Organizer’s ticket sales payouts.",
          "6.2 ShowIsHere may charge Customers a separate booking or other applicable service fee in addition to the Ticket price, where applicable. Unless otherwise agreed in writing, such fee shall not form part of the Event Organizer's Gross Ticket Revenue.",
          "6.3 Organizer-funded discounts shall be deducted from the Event Organizer's settlement.",
          "6.4 ShowIsHere-funded promotions shall be subject to separately agreed terms.",
          "6.5 Upon completion of the Event, ShowIsHere shall raise an invoice on the Event Organizer for the amount of Consideration.",
          "6.6 ShowIsHere shall settle Net Revenue payable to the Event Organizer within forty-eight (48) hours upon completion of the post-Event reconciliation.",
          "6.7 ShowIsHere may hold a reasonable reserve from settlement amounts where required to cover anticipated refunds, chargebacks, disputes or other financial liabilities.",
          "6.8 The Event Organizer shall promptly notify ShowIsHere of any discrepancy in a settlement statement."),
        H("7. Cancellation of the Event"),
        L("7.1 Any change to the Event Date, Venue, or any material change to the Event schedule may, at ShowIsHere’s discretion, be treated as a cancellation and/or a new Event listing for ticketing purposes.",
          "7.2 The Event Organizer may cancel any particular Event without terminating this Agreement by providing ShowIsHere with an email notice of cancellation at least forty-eight (48) hours before the date from which the Event is intended to be removed from the Ticketing Platform.",
          "7.3 All Ticket bookings made through this Ticketing Platform shall be non-cancellable and non-refundable, except that Tickets shall be eligible for refund in the event of cancellation of the relevant Event.",
          "7.4 In the event of cancellation of the Event for any reason, ShowIsHere shall be entitled to levy a cancellation fee of **5% (five percent)** of the Gross Ticket Revenue, plus applicable Taxes, as specified in Schedule 2, without prejudice to any other rights or remedies available to ShowIsHere under this Agreement or applicable law.",
          "7.5 The Cancellation Charge shall not apply if the cancellation is solely caused by a technical glitch in the Ticketing Platform or an error during the Ticket booking process on the Ticketing Platform.",
          "7.6 If ShowIsHere is required to process any refund of the Ticket price or any other amount to customers (the “Refund Amount”) under Clause 7.3 or otherwise, the Event Organizer shall pay the full Refund Amount to ShowIsHere within three (03) working days of receiving written notice from ShowIsHere.",
          "7.7 If the Event Organizer fails, neglects or refuses to remit the Refund Amount within this period, ShowIsHere may, without prejudice to and in addition to any other rights, recover or adjust the outstanding Refund Amount from the Advance Amount or any other amount payable to the Event Organizer under this Agreement.",
          "7.8 The Event Organizer shall be responsible for all applicable taxes and statutory liabilities arising from such refunds."),
        H("8. Limitation of Liability of ShowIsHere"),
        L("8.1 ShowIsHere shall not be liable to any third party for any direct, indirect, incidental, special, punitive or consequential loss or damage, including loss of profits, revenue, business or opportunities, arising out of or in connection with this Agreement, except as expressly provided herein.",
          "8.2 ShowIsHere shall not be liable for any loss arising from errors, delays, interruptions, defects, non-delivery or failure of its Services.",
          "8.3 The Event Organizer shall be solely responsible for the accuracy of all Event-related information, including Ticket prices and charges, as well as customer support, payments, invoicing, collections, delivery and after-sales services, and shall bear all related costs and expenses."),
        H("9. Intellectual Property Right"),
        L("9.1 Subject to Clause 9.2, each Party agrees and acknowledges to retain all rights, title and ownership in its respective copyrights, trademarks, software, service marks, trade secrets and other intellectual property (“Intellectual Property”).",
          "9.2 Either Party may use the other Party’s name or trademark only for advertisements, promotional materials or other Event-related collateral. The Event Organizer shall obtain ShowIsHere’s prior written approval before using ShowIsHere’s name, trademark or logo and shall use only the approved logos.",
          "9.3 Neither Party shall do anything that may infringe, damage or adversely affect the other Party’s Intellectual Property, rights, reputation or goodwill."),
        H("10. Term, Breach and Termination"),
        L(f"10.1 Unless otherwise mutually agreed and extended in writing by the Parties, this Agreement shall commence on the Effective Date and remain in force for a period of {VALID_MONTHS} (eleven) months, unless terminated earlier in accordance with the terms of this Agreement.",
          "10.2 Either Party may terminate this Agreement by giving thirty (30) days' prior written notice, provided that termination shall not affect Events already sold or obligations accrued before termination unless otherwise agreed.",
          "10.3 ShowIsHere may terminate this Agreement without notice and without any liability at any time in case of any damage and/or threatened damage to its goodwill and/or business reputation by Event Organizer. Additionally, ShowIsHere has a right to de-list the Event at any time for any reason whatsoever without incurring any liability.",
          "10.4 Consequences of termination or expiry of the Agreement:"),
        L("a. ShowIsHere shall be entitled to immediately de-list the Event and discontinue the display of advertisements relating to the Event displayed on its Platforms, if any.",
          "b. Parties shall cease to use the Intellectual Property of the other Party.",
          "c. Pay all the outstanding dues within ten (10) days from termination."),
        L("10.5 Termination of this Agreement shall be without prejudice to any rights accrued by Parties prior to termination hereof."),
        H("11. Force Majeure"),
        L("11.1 Neither Party shall be liable for delay or failure to perform its obligations to the extent caused by an event beyond its reasonable control, including natural disasters, fire, flood, earthquake, epidemic, pandemic, war, terrorism, civil unrest, governmental restrictions, strikes, failure of utilities or communications infrastructure, or other similar events.",
          "11.2 The affected Party shall notify the other Party as soon as reasonably practicable and use reasonable efforts to mitigate the effects of the Force Majeure Event.",
          "11.3 If the Force Majeure Event continues for thirty (30) days, the affected Party may terminate this Agreement by written notice, or the Parties may mutually agree to extend the Agreement on revised terms."),
        H("12. Indemnification"),
        L("12.1 Each Party shall indemnify the other for losses arising from any breach of its representations, warranties, or covenants. Neither Party shall be liable for any indirect or consequential losses.",
          "12.2 This Clause shall survive termination of this Agreement."),
        H("13. Confidentiality"),
        L("13.1 Each Party shall keep all proprietary, confidential information and Intellectual Property received from the other Party (“Confidential Information”) confidential and shall:"),
        L("a. disclose such information only to its employees, officers, directors, agents and contractors on a need-to-know basis, subject to confidentiality obligations;",
          "b. not disclose such information to any third party without the prior written consent of the disclosing Party, except where the information is publicly available or disclosure is required by law or a court/tribunal order."),
        L("13.2 All customer data collected by or in the possession of ShowIsHere shall remain the property of ShowIsHere, and the Event Organizer shall have no right, title or interest in such data.",
          "13.3 This Clause shall survive and remain effective after termination of this Agreement."),
        H("14. Taxes"),
        L("14.1 Each Party shall be responsible for tax(es) applicable to its own income and activities.",
          "14.2 GST and other indirect tax(es) shall be handled in accordance with applicable law.",
          "14.3 Where applicable under prevailing tax laws, ShowIsHere shall deduct TDS from payments or settlements made to the Event Organizer. Such TDS shall be deposited with the Government and reflected in the organizer’s Form 26AS, subject to applicable law."),
        H("15. Governing Law and Dispute Resolution"),
        L("15.1 This Agreement shall be governed by and construed in accordance with the laws of India.",
          "15.2 The Parties shall first attempt to resolve any dispute through good-faith discussions.",
          "15.3 If the dispute is not resolved within thirty (30) days of written notice, the courts at Kolkata, West Bengal shall have exclusive jurisdiction, subject to any mandatory provisions of Applicable Law."),
        H("16. Amendment"),
        P("No amendment to this Agreement shall be effective unless made in writing and accepted by both Parties, except for updates to generally applicable ShowIsHere Platform policies where such updates are permitted by the applicable terms and communicated through the Platform or other reasonable means."),
        H("17. Severability"),
        L("17.1 If any provision or part thereof of this Agreement is held invalid, illegal or unenforceable, the remaining provisions shall continue in full force and effect.",
          "17.2 The Parties shall endeavour to replace the invalid provision with a valid provision that most closely reflects the original commercial intention. No delay or omission by ShowIsHere in enforcing or performing any of the terms or conditions of this Agreement shall be construed as or constitute a waiver of obligations of Event Organizer under this Agreement."),
        {"type": "title", "text": "ANNEXURE A"},
        H("PRE-EVENT OPERATIONAL & COMPLIANCE CHECKLIST"),
        {"type": "table", "head": ["Sl. No.", "Category", "Checkpoint", "Benchmark / Requirement"], "rows": [list(r) for r in CHECKLIST]},
        P("You hereby agree and acknowledge to comply with the benchmark provided in this checklist in relation to the Event."),
        {"type": "title", "text": "SCHEDULE 1"},
        H("PARTICULARS OF THE EVENT ORGANIZER"),
        L(f"a. Name of company/proprietor/individual: **{o['name']}**",
          f"b. Type of company: **{o['kind']}**",
          f"c. Registered office address: {o['address']}",
          f"d. Name of the authorized signatory: {o['signatory']}",
          f"e. GST number: {o['gst']}",
          f"f. PAN Number: {o['pan']}",
          f"g. Bank Account Details: {o['bank']}"),
        {"type": "title", "text": "SCHEDULE 2"},
        H("Commercial Arrangement"),
        L(f"1. Terms: Subject to the provisions of Clause 10, the term of this Agreement shall commence on the Effective Date and shall continue for a period of {VALID_MONTHS} (eleven) months or until all payment obligations of the Parties are fully discharged, whichever is later.",
          "2. Cancellation Charge (As per Clause 7.4 of Agreement if applicable): 5%",
          "3. Payment Terms: 8% Commission",
          "4. Notices: Any notice, request, demand, or other communication under this Agreement shall be in writing and in English, and delivered by hand or email to the addresses specified below, or such other address as notified in writing by either Party."),
        P("**In the case of notice to ShowIsHere, to:**\nAttention: H. Pathak\nE mail: showishereofficial@gmail.com\n"
          "Address: Flat 13G, Tower 16, Alcove New Kolkata Sangam, 449/A/1 & 2, G.T. Road, Mahesh, Hooghly, West Bengal – 712202"),
        P(f"**In the case of notice to Event Organizer, to:**\nAttention: {o['signatory']}\nE mail: {o['email']}\nAddress: {o['address']}"),
        P("IN WITNESS WHEREOF, the duly authorized representatives of the Parties have executed this Agreement on the date, month and year first hereinabove written."),
        {"type": "signature"},
    ]


def signatory(org):
    return {
        "for": org.name or "—",
        "email": org.contact_email or "",
        "name": org.contact_name or "",
        "signed_at": _d(org.agreement_signed_at, True) if org.agreement_signed_at else "",
        "ip": org.agreement_ip or "",
        "signature": org.signature or "",
        "sih_name": SIH_NAME,
        "sih_address": SIH_ADDRESS,
    }


# ---- PDF --------------------------------------------------------------------------

def _md(text):
    from xml.sax.saxutils import escape

    text = escape(text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    return text.replace("\n", "<br/>")


def signature_bytes(data_url):
    if not data_url or "," not in data_url:
        return None
    try:
        return base64.b64decode(data_url.split(",", 1)[1])
    except Exception:
        return None


def agreement_pdf(org):
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=18 * mm,
                            title="ShowIsHere Organizer Agreement", author="ShowIsHere")
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=9.5, leading=13.5, alignment=TA_JUSTIFY, spaceAfter=6)
    item = ParagraphStyle("item", parent=body, leftIndent=12, spaceAfter=3)
    head = ParagraphStyle("head", parent=body, fontName="Helvetica-Bold", fontSize=10.5, spaceBefore=8, alignment=0)
    title = ParagraphStyle("title", parent=body, fontName="Helvetica-Bold", fontSize=13, alignment=TA_CENTER, spaceBefore=10, spaceAfter=10)
    cell = ParagraphStyle("cell", parent=body, fontSize=8, leading=10, alignment=0, spaceAfter=0)
    story = []
    for b in agreement_blocks(org):
        t = b["type"]
        if t == "title":
            story.append(Paragraph(_md(b["text"]), title))
        elif t == "h":
            story.append(Paragraph(_md(b["text"]), head))
        elif t == "p":
            story.append(Paragraph(_md(b["text"]), body))
        elif t == "list":
            story.extend(Paragraph(_md(i), item) for i in b["items"])
        elif t == "table":
            data = [[Paragraph(f"<b>{_md(h)}</b>", cell) for h in b["head"]]] + [[Paragraph(_md(c), cell) for c in r] for r in b["rows"]]
            tbl = Table(data, colWidths=[16 * mm, 32 * mm, 62 * mm, 60 * mm], repeatRows=1)
            tbl.setStyle(TableStyle([
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#9CA3AF")),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF4FD")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]))
            story.extend([tbl, Spacer(1, 8)])
        elif t == "signature":
            s = signatory(org)
            sig = signature_bytes(s["signature"])
            left = [
                Paragraph(f"<b>For {_md(s['for'])}</b>", body),
                Paragraph("<b>Authorized Signatory:</b> " + _md(s["name"]), body),
                Paragraph("<b>Signatory email:</b> " + _md(s["email"]), body),
                Paragraph("<b>Signed at:</b> " + _md(s["signed_at"]), body),
                Paragraph("<b>Signed with IP:</b> " + _md(s["ip"]), body),
            ]
            right = []
            if sig:
                img = Image(io.BytesIO(sig))
                ratio = img.imageHeight / float(img.imageWidth or 1)
                img.drawWidth, img.drawHeight = 50 * mm, min(25 * mm, 50 * mm * ratio)
                right.append(img)
            right.append(Paragraph("Signature", ParagraphStyle("c", parent=body, alignment=TA_CENTER)))
            tbl = Table([[left, right]], colWidths=[105 * mm, 65 * mm])
            tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BOX", (1, 0), (1, 0), 0.4, colors.HexColor("#9CA3AF"))]))
            story.extend([Spacer(1, 6), tbl, Spacer(1, 12)])
            story.append(Paragraph(f"<b>{s['sih_name']}</b><br/>Registered Address: {s['sih_address']}", body))
    doc.build(story)
    return buf.getvalue()
