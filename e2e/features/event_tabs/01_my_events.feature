@event_tabs
Feature: My Events
  My Events lists the organizer's events as cards with a status ribbon. Drafts can be
  deleted, pending events can be previewed, live events can be viewed and shared, and
  cancelled events are greyed out.

  Background:
    Given I am logged in as the approved organizer
    And I am on My Events

  Scenario: Every event shows its status and only the actions that fit it
    Then the event card "the live event" should have the status "LIVE"
    And the event card "the pending event" should have the status "PENDING APPROVAL"
    And the event card "the cancelled event" should have the status "CANCELLED"
    And the event card "the completed event" should have the status "COMPLETE"
    And the event card "the draft event" should have the status "DRAFT"
    And the event card "the live event" should offer the action "View live event page"
    And the event card "the live event" should offer the action "Share event link"
    And the event card "the live event" should not offer the action "More actions"
    And the event card "the pending event" should offer the action "Preview – how it looks after publish"
    And the event card "the pending event" should not offer the action "Share event link"
    And the event card "the draft event" should offer the action "More actions"
    And the event card "the draft event" should not offer the action "View live event page"
    And the event card "the cancelled event" should not offer the action "View live event page"
    And the event card "the cancelled event" should not offer the action "Share event link"
    And the event card "the cancelled event" should not offer the action "More actions"
    And the event card "the cancelled event" should look greyed out

  Scenario: Search narrows the list
    When I search My Events for "Folk"
    Then the event card "the cancelled event" should be listed
    And the event card "the live event" should not be listed
    When I search My Events for "zzz-no-such-event"
    Then I should see "No events match your search"
    When I clear the My Events search
    Then the event card "the live event" should be listed

  Scenario: Share copies the public link of a live event
    Given I allow the site to use the clipboard
    When I use the action "Share event link" on the event card "the live event"
    Then I should see a toast "Event link copied to clipboard"
    And the clipboard should contain the public event link

  Scenario: Pending events open a preview of the public page
    When I use the action "Preview – how it looks after publish" on the event card "the pending event" which opens a new tab
    Then the new tab should open an address containing "?preview=1"

  Scenario: Cards open the wizard for drafts and the dashboard otherwise
    When I open the My Events card "the draft event"
    Then the address should contain "/edit"
    When I open the My Events card "the live event"
    Then the sidebar should say "Event is Live"
    And the event tab "Discount" should be available

  Scenario: The seeded draft can be deleted
    When I delete the draft "the draft event" from its card menu
    Then I should see a toast "Draft deleted"
    And the event card "the draft event" should not be listed

  @mobile
  Scenario: Event cards fit a phone screen
    Then the event card "the live event" should have the status "LIVE"
    And the page should not scroll sideways
