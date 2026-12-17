@event_tabs
Feature: Event tabs for events that are awaiting approval, cancelled or finished
  While an event awaits admin approval every tab is read-only. Once it is cancelled or
  completed only "Download list" on the Export list works; Discount and Check In are disabled.

  Background:
    Given I am logged in as the approved organizer

  Scenario: Pending event – every tab is frozen
    Given I open the dashboard of "the pending event"
    Then the read-only notice for events awaiting approval should be shown
    And the sidebar should say "Status: pending"
    When I open the event tab "Export list"
    Then the read-only notice for events awaiting approval should be shown
    And the "Download List" button should be disabled
    And the "Add offline ticket" button should be disabled
    When I open the event tab "Event Details"
    Then the read-only notice for events awaiting approval should be shown
    And the section should not be editable
    When I open the event tab "Tickets"
    Then there should be no "Add ticket" button
    And there should be no "Edit ticket" button
    And every "Pause" button should be disabled
    When I open the event tab "Discount"
    Then the "Add Discount" button should be disabled
    When I open the event tab "Check In"
    Then the read-only notice for events awaiting approval should be shown
    And the "Add Gate" button should be disabled
    When I open the event tab "Settings"
    Then I should see "Your event is awaiting admin approval."
    And there should be no "Cancel Event" button

  Scenario: Cancelled event – only the attendee list can be downloaded
    Given I open the dashboard of "the cancelled event"
    Then the notice for ended or cancelled events should be shown
    And the event tab "Discount" should be disabled
    And the event tab "Check In" should be disabled
    When I open the event tab "Export list"
    Then the "Download List" button should be enabled
    And the "Add offline ticket" button should be disabled
    And the "Resend Ticket" button should be disabled
    And clicking "Download List" should download a file ending in ".xlsx"
    When I open the event tab "Event Details"
    Then the section should not be editable
    When I open the event tab "Tickets"
    Then there should be no "Add ticket" button
    And there should be no "Edit ticket" button
    When I open the event tab "Settings"
    Then I should see "This event has been cancelled."
    And there should be no visibility switch

  Scenario: Completed event – list download works, Discount and Check In are closed
    Given I open the dashboard of "the completed event"
    Then the notice for ended or cancelled events should be shown
    And the event tab "Discount" should be disabled
    And the event tab "Check In" should be disabled
    When I open the event tab "Export list"
    Then the online attendee list should have rows
    And online attendees should not have a delete action
    And clicking "Download List" should download a file ending in ".xlsx"
    When I visit the event page "discount" directly
    Then the notice for ended or cancelled events should be shown
    And there should be no "Add Discount" button
    When I visit the event page "checkin" directly
    Then the notice for ended or cancelled events should be shown
    And there should be no "Add Gate" button
    When I visit the event page "settings" directly
    Then I should see "This event has ended."
