@wizard
Feature: Create event wizard – steps 4 to 6, tickets, event features and contact
  Tickets are created per date and time; one ticket can be copied to every date. Every
  field of the ticket form is mandatory. An early-bird quantity is part of the ticket's total
  quantity. The seat map is made in the built-in seat map creator (no image upload): it
  starts with the event's venue name, can load a layout kept on the server, and once used
  shows as a preview exactly as attendees will see it. "Select Your Seat" needs a seat map. Event Features has a minimum age from 3 to 80, the admin's event guide
  questions (all must be answered) and attendee form questions. The contact name and
  mobile are mandatory, and a preview is shown before submitting.

  Background:
    Given I am logged in as the approved organizer

  Scenario: Seat map mode and early-bird quantity taken from the total
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    Then the seat map section should have no image upload
    And the wizard's next button should be disabled
    When I choose the seat map mode "Select Your Seat"
    Then the wizard should say "needs a seat map"
    When I upload a seat map file exported from the creator
    Then the wizard should say "Seat map file attached."
    And the wizard should not say "needs a seat map"
    When I open the add ticket dialog
    And I fill the ticket "Gold" priced 800 with quantity 100
    And I add an early-bird price 600 for 120 tickets running for 5 days
    Then the ticket dialog should say "Early-bird needs a price not above the regular price"
    And the ticket dialog button "Add ticket" should be disabled
    When I add an early-bird price 600 for 30 tickets running for 5 days
    Then the ticket dialog should say "70 regular + 30 early-bird of 100"
    When I add the ticket
    Then I should see a toast "Ticket added"
    And the wizard ticket table should list "Gold"
    And the wizard ticket table should list "₹600 × 30"
    And the wizard's next button should be enabled

  Scenario: Every field of the ticket form is mandatory
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    When I open the add ticket dialog
    Then the ticket dialog field "Ticket name" should be marked as required
    And the ticket dialog field "Price (₹)" should be marked as required
    And the ticket dialog field "Quantity" should be marked as required
    And the ticket dialog field "Sale start" should be marked as required
    And the ticket dialog field "Sale end" should be marked as required
    When I type only the ticket name "Gold" price 800 and quantity 100
    Then the ticket dialog should say "All fields are mandatory – fill in the sale start and end."
    And the ticket dialog button "Add ticket" should be disabled
    When I set the ticket sale start and end
    Then the ticket dialog button "Add ticket" should be enabled
    When I tick the early-bird option in the ticket dialog
    Then the ticket dialog field "EB price (₹)" should be marked as required
    And the ticket dialog field "EB quantity" should be marked as required
    And the ticket dialog field "EB start" should be marked as required
    And the ticket dialog field "EB end" should be marked as required
    And the ticket dialog button "Add ticket" should be disabled

  Scenario: Make the seat map in the seat map creator and see the attendee preview
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    Then the seat map preview should be empty
    When I open the seat map creator
    Then the seat map creator should be open without its welcome dialog
    And the seat map creator should show the venue name "E2E Hall"
    When I open the saved layouts in the seat map creator
    Then the seat map creator should offer the saved layout "Mahajati Sadan – Main hall"
    And the seat map creator should offer the saved layout "Rabindra Sadan – Auditorium"
    When I load the saved layout "Mahajati Sadan – Main hall" in the seat map creator
    Then the seat map creator should show the venue name "E2E Hall"
    When I use the seat map from the creator
    Then the seat map creator should be closed
    And I should see a toast "Seat map saved"
    And the seat map preview should show 112 seats
    And the seat map preview legend should list "VIP, Gold, Regular, Wheelchair"
    When I point at seat 1 of row "A" in the seat map preview
    Then the seat map tooltip should say "Row A · Seat 1 · VIP"
    When I choose the seat map mode "Select Your Seat"
    Then the wizard should not say "needs a seat map"
    When I open the seat map creator
    Then the seat map creator should show 112 seats
    When I close the seat map creator
    And I remove the seat map
    Then I should see a toast "Seat map removed"
    And the seat map preview should be empty
    And the wizard should say "needs a seat map"

  Scenario: Free event tickets cost nothing
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    When I tick that this is a free event
    And I open the add ticket dialog
    Then the ticket price should be fixed at 0
    And I should not see "Offer an early-bird price"

  Scenario: Tickets per date and the option to copy a ticket to every date
    Given I have a new event in the wizard at the "Date & Venue" step
    When I choose the schedule "Recurring event"
    And I choose the repeat "Daily"
    And I set a daily run from 10 to 11 days from now
    And I set time slot 1 from 14:00 to 16:00
    And I add another time slot
    And I set time slot 2 from 18:00 to 20:00
    And I fill the venue details
    And I continue to the next wizard step
    Then the wizard should be on the "Seat Map & Ticket" step
    When I open the add ticket dialog
    Then the ticket dialog should ask for a date and time
    And the ticket date should default to the first date
    When I fill the ticket "Balcony" priced 300 with quantity 50
    And I add the ticket
    Then the wizard ticket table should list "Balcony"
    And the wizard's next button should be disabled
    When I open the add ticket dialog
    And I fill the ticket "Stalls" priced 500 with quantity 80
    And I tick the option to use the same ticket for every date
    And I add the ticket
    Then I should see a toast "Ticket added to every date"
    And every date group should list the ticket "Stalls"
    And the wizard's next button should be enabled

  Scenario: Minimum age, event guide and attendee form
    Given I have a new event in the wizard at the "Event Features" step
    Then the minimum age choices should run from "3 yrs" to "80 yrs"
    And the event guide should ask 5 questions
    And the wizard's next button should be disabled
    When I set the minimum age to "18 yrs"
    And I answer every event guide question
    And I answer the event guide question "Is parking available at the venue?" with "Paid"
    Then the wizard's next button should be enabled
    When I pick the attendee form question "How many of you are attending?"
    Then the attendee form question "How many of you are attending?" should show its options "1, 2, 3, 4+"
    When I pick the attendee form question "Date of birth"
    And I continue to the next wizard step
    Then the wizard should be on the "Event Contact" step

  Scenario: Contact details are mandatory
    Given I have a new event in the wizard at the "Event Contact" step
    Then the wizard's next button should be disabled
    When I enter the event contact "E2E Contact" with mobile "98765"
    Then the wizard should say "Enter a 10-digit mobile number."
    And the wizard's next button should be disabled
    When I enter the event contact "E2E Contact" with mobile "9876543210"
    And I enter the event contact email "not-an-email"
    Then the wizard should say "Enter a valid email."
    And the wizard's next button should be disabled
    When I enter the event contact email "contact@example.com"
    Then the wizard's next button should be enabled
