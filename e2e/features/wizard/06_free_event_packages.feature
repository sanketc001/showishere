@wizard
Feature: Free events – Free or Premium package
  Ticking "This is a free event" opens a package dialog that can't be closed: the organizer
  picks the Free package (₹0) or the Premium package (₹500 per event + 18% GST) and proceeds.
  Free package: 1 ticket type per date & time with up to 100 registrations, general entry only,
  no discounts, no offline tickets, no resending tickets, no pausing or editing tickets once
  live, 1 check-in gate ("Gate 1", fixed) and 1 check-in staff, no cancellation e-mail to buyers,
  and a buyer can register 1 ticket per account. Premium package: no restrictions; "Submit for
  approval" first opens the payment of ₹500 + 18% GST – CGST 9% + SGST 9% when the organizer's
  billing state is West Bengal, IGST 18% for any other state. The approved organizer (Bengal
  Wave Studios) is in West Bengal.

  Background:
    Given I am logged in as the approved organizer

  Scenario: Ticking "free event" opens the mandatory package dialog
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    When I tick that this is a free event
    Then the package dialog should be open
    And the package dialog should have no close button
    And the package dialog button "Proceed" should be disabled
    And the package comparison should list "Online registrations" as "100" for Free and "Unlimited" for Premium
    And the package comparison should list "Booking type" as "General seating" for Free and "Choose your seat" for Premium
    And the package comparison should list "Resend ticket" as "no" for Free and "yes" for Premium
    And the package comparison should list "Check-in staff accounts" as "1" for Free and "Unlimited" for Premium
    And the package comparison should list "Ticket Quantity Editor" as "no" for Free and "yes" for Premium
    When I pick the "Free" package and proceed
    Then I should see a toast "Free package selected"
    And the wizard should show the "Free Package" package
    And the seat map mode "Select Your Seat" should not be offered

  Scenario: Free package – 1 ticket type of up to 100 registrations, discounts and gates limited
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    When I tick that this is a free event
    And I pick the "Free" package and proceed
    And I open the add ticket dialog
    And I fill the free ticket "Entry Pass" with quantity 150
    Then the ticket dialog should say "The Free package allows up to 100 registrations."
    And the ticket dialog button "Add ticket" should be disabled
    When I set the ticket dialog field "Quantity" to "100"
    Then the ticket dialog button "Add ticket" should be enabled
    When I add the ticket
    Then the wizard ticket table should list "Entry Pass"
    And I cannot add another ticket type
    And the wizard's next button should be enabled
    When I note the event I am creating
    And I visit the event page "discount" directly
    Then the page should say "Discounts are not available on the Free package." for the Free package
    When I visit the event page "checkin" directly
    Then the page should say "Free package: 1 gate" for the Free package
    And the gate name should be fixed to "Gate 1"
    When I visit the event page "tickets" directly
    Then the page should say "Free package: tickets can't be paused or edited" for the Free package
    And there should be no "Add ticket" button

  Scenario: Premium package – no limits, ₹500 + 18% GST paid when submitting for approval
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    When I tick that this is a free event
    And I pick the "Premium" package and proceed
    Then I should see a toast "Premium package selected"
    And the wizard should show the "Premium Package" package
    And the seat map mode "Select Your Seat" should be offered
    When I open the add ticket dialog
    And I fill the free ticket "Entry Pass" with quantity 300
    And I add the ticket
    Then the wizard ticket table should list "Entry Pass"
    When I continue to the next wizard step
    And I set the minimum age to "All ages"
    And I continue to the next wizard step
    And I enter the event contact "E2E Contact" with mobile "9876543210"
    And I open the preview
    Then the package payment should show "Total Payable" of "₹590.00"
    When I press Submit for approval in the preview
    Then the package payment should show "Taxable Amount" of "₹500.00"
    And the package payment should show "CGST (9%)" of "₹45.00"
    And the package payment should show "SGST (9%)" of "₹45.00"
    And the package payment should not show "IGST"
    When I pay the package fee with the UPI ID "e2e.organizer@okbank"
    Then I should see a toast "Event submitted for approval"
    And my new event should be listed in My Events as "PENDING APPROVAL"
