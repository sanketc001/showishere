@event_tabs
Feature: Offline tickets and early-bird quantities
  Offline tickets (box office) have their own quantity: adding them never takes from the
  online tickets. Each carries the ticket category's regular price, never the early-bird price.
  While an early-bird offer runs, its quantity is taken out of the ticket's quantity (100 with
  10 early-bird -> 90); when the offer ends, the unsold early-bird tickets go back to it.

  Background:
    Given I am logged in as the approved organizer

  Scenario: Offline tickets don't use online stock and cost the regular price
    Given I open the dashboard of "the live event"
    When I open the event tab "Tickets"
    And I note the "Regular" ticket's price and availability
    And I open the event tab "Export list"
    And I add 3 offline tickets of the type "Regular"
    Then the offline ticket type choice should show the regular price of "Regular"
    And the offline tickets section should list 3 tickets
    And every offline ticket should cost the noted regular price
    When I open the event tab "Tickets"
    Then the "Regular" ticket's availability should be unchanged

  Scenario: The early-bird quantity is taken from the ticket and unsold ones go back after it ends
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    When I open the add ticket dialog
    And I fill the ticket "Gold" priced 800 with quantity 100
    And I add an early-bird price 600 for 10 tickets running for 5 days
    And I add the ticket
    And I open the add ticket dialog
    And I fill the ticket "Silver" priced 500 with quantity 100
    And I add an early-bird price 400 for 4 tickets that ended yesterday
    And I add the ticket
    Then the wizard ticket table should list "of 100"
    When I open the Tickets tab of this event
    Then the ticket "Gold" should show quantity "90" and available "90"
    And the ticket "Gold" early-bird column should say "10 left"
    And the ticket "Silver" should show quantity "100" and available "100"
    And the ticket "Silver" quantity should note "incl. 4 unsold EB"
    And the ticket "Silver" early-bird column should say "ended"
