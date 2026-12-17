@event_tabs
Feature: Live event – export list, discounts, check-in and cancellation
  The export list separates online and offline tickets; offline tickets can be added,
  downloaded as PDF e-tickets (one or all) and deleted, online ones cannot be deleted.
  Discounts have a number of coupons and a per-buyer limit. Check-in has gates and staff
  whose login shows them online. Settings has no visibility switch; cancelling an event
  is a request with a CR id that the admin reviews.

  Background:
    Given I am logged in as the approved organizer
    And I open the dashboard of "the live event"

  Scenario: Online attendees and the attendee list download
    When I open the event tab "Export list"
    Then the online attendee list should have rows
    And online attendees should not have a delete action
    And clicking "Download List" should download a file ending in ".xlsx"
    When I search the attendee list for "zzz-nobody"
    Then I should see "No online attendees match your search"

  Scenario: Offline tickets can be added, downloaded and deleted
    When I open the event tab "Export list"
    Then the offline tickets section should list 0 tickets
    And the "Download All E-Tickets" button should be disabled
    When I add one offline ticket of the first available type
    Then the offline tickets section should list 1 ticket
    And the "Download e-ticket" button for the first offline ticket should download a file ending in ".pdf"
    And clicking "Download All E-Tickets" should download a file ending in ".pdf"
    When I delete the first offline ticket
    Then I should see a toast "Offline ticket deleted"
    And the offline tickets section should list 0 tickets

  Scenario: Create, switch off and delete a discount with a coupon limit
    When I open the event tab "Discount"
    And I open the new discount form
    And I type the discount name "Diwali Special 2026"
    Then the coupon code should read "DIWALISPECIA"
    And the discount "Save" button should be disabled
    When I type the discount percent "120"
    Then I should see "Percentage can't exceed 100."
    And the discount amount field should be disabled
    When I type the discount percent "15"
    And I set the discount validity to end before it starts
    Then I should see "'Availed till' must be after 'Availed from'."
    And the discount "Save" button should be disabled
    When I set the discount validity from today to 10 days from now
    And I set the number of coupons to "50"
    And I set the maximum uses per buyer to "2"
    Then the discount "Save" button should be enabled
    When I save the discount
    Then I should see a toast "Discount created"
    And the discount "Diwali Special 2026" should show "15%"
    And the discount "Diwali Special 2026" should show "Used 0 times · 50 coupons · max 2 per buyer"
    And the discount "Diwali Special 2026" should show "Active"
    When I switch the discount "Diwali Special 2026" off
    Then the discount "Diwali Special 2026" should show "Inactive"
    When I delete the discount "Diwali Special 2026"
    Then I should see a toast "Discount deleted"
    And the discount "Diwali Special 2026" should not be listed

  Scenario: Gates, staff and the staff member showing online
    When I open the event tab "Check In"
    And I name the gate "North Gate"
    And I assign the ticket type "Regular" to it
    And I click "Add Gate"
    Then I should see a toast "Gate added"
    And the gate list should show "1 Gates Created"
    When I click "Save & Continue"
    And I add the check-in staff "E2E Staff" with mobile "9812345678" at gate "North Gate" at any time
    Then I should see a toast "Staff added – login code generated"
    And the staff "E2E Staff" should be listed with a login code
    When I open the check-in tab "Overview"
    Then the live staff list should show "E2E Staff" as "Offline"
    And the entry point "North Gate" should show "Offline"
    When the staff member signs in to the check-in app with that code
    And I open the check-in tab "Assign staff"
    And I open the check-in tab "Overview"
    Then the live staff list should show "E2E Staff" as "Online"
    And the entry point "North Gate" should show "Online"

  Scenario: Settings show the public link but no visibility switch
    When I open the event tab "Settings"
    Then I should see "Your event is live and accepting bookings."
    And I should see "Copy link"
    And there should be no visibility switch

  Scenario: Request to cancel a live event
    When I open the event tab "Settings"
    And I open the cancel event form
    Then the cancellation "Submit Request" button should be disabled
    When I attach the file "notes.txt" to the cancellation
    Then I should see a toast "Supported formats: JPG, PNG, PDF."
    When I choose the cancellation reason "first"
    And I describe the cancellation as "The venue is unavailable on this date."
    And I attach the file "letter.png" to the cancellation
    Then I should see "letter.png"
    And the cancellation "Submit Request" button should be enabled
    When I submit the cancellation request
    Then I should see "Your cancellation request is under review."
    And my cancellation request should show its CR request ID
    And the "Request Pending" button should be disabled
    And the sidebar should say "Event is Live"
