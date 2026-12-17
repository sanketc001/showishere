@wizard
Feature: Create event wizard – steps 4 to 6, tickets, event features and contact
  Tickets are created per date and time; one ticket can be copied to every date. An
  early-bird quantity is part of the ticket's total quantity. "Select Your Seat" needs a
  seat map. Event Features has a minimum age from 3 to 80, the admin's event guide
  questions (all must be answered) and attendee form questions. The contact name and
  mobile are mandatory, and a preview is shown before submitting.

  Background:
    Given I am logged in as the approved organizer

  Scenario: Seat map mode and early-bird quantity taken from the total
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    Then the seat map creator link should point to "seats.pretix.eu"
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
    And I set time slot 1 from 18:00 to 20:00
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
