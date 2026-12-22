@event_tabs
Feature: Live event – details and tickets
  On a live event only the title, description, artists, banner, minimum age, event guide
  and contact can be changed, and the change goes to the admin for approval. Dates and the
  venue are fixed. Ticket names and prices are fixed; the quantity and early-bird offer can
  change, tickets can be paused but not deleted, and no new ticket type can be added.

  Background:
    Given I am logged in as the approved organizer
    And I open the dashboard of "the live event"

  Scenario: Overview of a live event
    Then no frozen notice should be shown
    And the sidebar should say "Event is Live"
    And the overview should show the cards "Sale Trend, Gross Sells, Category, Recent Sells, Event Goals"

  Scenario: Editing the basics sends the change for approval
    When I open the event tab "Event Details"
    Then no frozen notice should be shown
    And the section should be editable
    When I start editing the section
    Then I should see "Live event: only the title, description, artists, banner, minimum age, event guide and contact details can be changed."
    And the event category choices should be locked
    And the "Event Title" field in the section should be enabled
    When I change the event title to "Ekla Cholo – Updated by E2E"
    And I click "Send for approval"
    Then I should see a toast "Changes sent for approval"
    And I should see "Changes awaiting admin approval:"
    And I should see "Title"

  Scenario: Date and location cannot change once live
    When I open the event tab "Event Details"
    And I open the details section "Date & Location"
    Then I should see "Date & location can't be changed once the event is live."
    And the section should not be editable

  Scenario: Features of a live event – age and guide editable, dress code and form locked
    When I open the event tab "Event Details"
    And I open the details section "Features"
    And I start editing the section
    Then the "Minimum Age Limit" field in the section should be enabled
    And the section input "e.g. Smart casuals only" should be disabled
    And the section input "Optional" should be disabled

  Scenario: Live ticket – name and price frozen, quantity editable, no delete
    When I open the event tab "Tickets"
    Then I should see "For a live event the ticket name and price are fixed"
    And there should be no "Add ticket" button
    And no ticket can be deleted
    When I note how many "Regular" tickets are sold
    And I edit the ticket "Regular"
    Then the ticket dialog should say "This event is live – the ticket name and price can't be changed."
    And the ticket dialog field "Ticket name" should be disabled
    And the ticket dialog field "Price (₹)" should be disabled
    And the ticket dialog field "Quantity" should be enabled
    When I set the ticket quantity to one less than sold
    Then the ticket dialog should say "Can't be lower than tickets sold"
    And the ticket dialog button "Save changes" should be disabled
    When I set the ticket dialog field "Quantity" to "175"
    And I confirm the dialog with "Save changes"
    Then I should see a toast "Ticket updated"
    And the ticket "Regular" should show quantity "175"

  Scenario: Pause a ticket and make it available again
    When I open the event tab "Tickets"
    And I switch the ticket "Regular" to "Pause"
    Then I should see a toast "Regular paused – hidden from buyers"
    And the ticket "Regular" should be greyed out
    When I switch the ticket "Regular" to "Available"
    Then I should see a toast "Regular is available again"
    And the ticket "Regular" should not be greyed out
