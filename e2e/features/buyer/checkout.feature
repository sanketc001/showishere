@buyer
Feature: Attendee details, coupons and payment
  After choosing tickets the buyer fills one form per attendee, can apply a coupon and
  pays on the checkout page; the e-receipt and M-Ticket follow.

  Scenario: Paid booking with a coupon, paid by UPI
    Given I am signed in as the demo buyer
    And I open "/book/ekla-cholo-a-monodrama"
    When I add one "Regular" ticket
    And I click "Your Details & Pay"
    Then I should see "Your Ticket, Your Details"
    And the "Full Name" field should contain "Demo Guest"
    And the "Confirm & Pay" button should be disabled
    When I save the attendee details
    Then attendee 1 should be saved as "Demo Guest"
    And I should see "Order Summary"
    And I should see "Convenience fees"
    When I apply the coupon "NOTACODE"
    Then I should see "Invalid coupon code."
    When I apply the coupon "EARLY10"
    Then the order summary should show a discount for "EARLY10"
    When I click "Confirm & Pay"
    Then I should see "Choose a payment method"
    And I should see "Session ends in"
    And the Pay button should be disabled
    When I fill "UPI ID" with "demo.buyer@okbank"
    Then the Pay button should be enabled
    When I click the Pay button
    Then I should see "Booking confirmed!"
    And I should see "Your M-Ticket has been sent to guest@showishere.com."
    And I should see "Ekla Cholo – A Monodrama"
    And I should see "Booking ID"
    And I should see "Download Ticket"
    And I should see a ticket QR code
    When I remember the booking ID
    And I click "View all my orders"
    Then I should see the remembered booking ID

  Scenario: Every attendee needs valid details
    Given I am signed in as the demo buyer
    And I open "/book/ekla-cholo-a-monodrama"
    When I add 2 "Regular" tickets
    And I click "Your Details & Pay"
    And I save the attendee details
    Then attendee 1 should be saved as "Demo Guest"
    And I should see "Attendee 2"
    When I save the attendee details
    Then I should see "Please enter a full name, a valid email and a 10-digit mobile number."
    And the "Confirm & Pay" button should be disabled
    When I fill "Full Name" with "Second Person"
    And I fill "Email" with "not-an-email"
    And I fill "Contact Number" with "9876543210"
    And I save the attendee details
    Then I should see "Please enter a full name, a valid email and a 10-digit mobile number."
    When I fill "Email" with "second@example.com"
    And I save the attendee details
    Then attendee 2 should be saved as "Second Person"
    And the "Confirm & Pay" button should be enabled

  Scenario: Card payment needs full card details and payment can be cancelled
    Given I am signed in as the demo buyer
    And I open "/book/raktakarabi-a-tagore-play"
    When I add one "Balcony" ticket
    And I click "Your Details & Pay"
    And I pick 1 free "Balcony" seat
    And I click "Your Details & Pay"
    And I save the attendee details
    And I click "Confirm & Pay"
    Then I should see "Choose a payment method"
    When I click "Credit / Debit Card"
    Then the Pay button should be disabled
    When I fill "Card number" with "4111111111111111"
    And I fill "Expiry (MM/YY)" with "0830"
    And I fill "CVV" with "123"
    And I fill "Name on card" with "Demo Guest"
    Then the Pay button should be enabled
    When I click "Netbanking"
    Then I should see "HDFC Bank"
    When I click "Cancel payment"
    Then I should see a toast "Payment cancelled. Your seats have been released."
    And I should be on "/event/raktakarabi-a-tagore-play"

  Scenario: Free event registration
    Given I am signed in as the demo buyer
    And I open the event page "kolkata-heritage-walkathon"
    Then I should see "Free"
    When I click "Register"
    And I add one "Free Registration" ticket
    Then the booking bar should show "1 Ticket" for "Free"
    When I click "Register"
    Then I should see "Your Ticket, Your Details"
    When I save the attendee details
    And I click "Register"
    Then I should see "Registration confirmed!"
    And I should see "Free registration"

  Scenario: Booking the last tickets sells the event out
    Given I am signed in as the demo buyer
    And I open "/book/clay-colour-pottery-workshop"
    When I add 3 "Participant" tickets
    Then I cannot add more "Participant" tickets
    When I click "Your Details & Pay"
    And I save the attendee details
    And I fill "Full Name" with "Second Potter"
    And I fill "Email" with "potter2@example.com"
    And I fill "Contact Number" with "9876500002"
    And I save the attendee details
    And I fill "Full Name" with "Third Potter"
    And I fill "Email" with "potter3@example.com"
    And I fill "Contact Number" with "9876500003"
    And I save the attendee details
    And I click "Confirm & Pay"
    And I fill "UPI ID" with "demo.buyer@okbank"
    And I click the Pay button
    Then I should see "Booking confirmed!"
    When I open the event page "clay-colour-pottery-workshop"
    Then the booking button should read "Sold Out" and be disabled

  @mobile
  Scenario: Booking on a phone
    Given I am signed in as the demo buyer
    And I open "/book/ekla-cholo-a-monodrama"
    When I add one "Regular" ticket
    And I click "Your Details & Pay"
    Then I should see "Attendee 1/1"
    When I save the attendee details
    And I click "Proceed"
    Then I should see "Order Summary"
    When I click "Confirm & Pay"
    Then I should see "Choose a payment method"
    And the page should not scroll sideways
