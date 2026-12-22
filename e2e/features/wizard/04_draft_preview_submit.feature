@wizard
Feature: Create event wizard – drafts, preview and submitting for approval
  "Save as Draft" saves the step and stays on it; only the next-step button moves on.
  Drafts appear in My Events and can be resumed or deleted. The last step shows a full
  preview; submitting sends the event to the admin and locks it as "Pending approval".

  Background:
    Given I am logged in as the approved organizer

  Scenario: Save as Draft stays on the tab and the draft is listed in My Events
    Given I start creating a new event
    When I fill the event details for "E2E Draft Event"
    And I save the wizard step as a draft
    Then I should see a toast "Saved as draft"
    And the wizard should be on the "Event Details" step
    And the address should contain "/edit"
    When I continue to the next wizard step
    Then the wizard should be on the "Artist & Content" step
    When I search for the artist "Anirban Sen" and add them
    And I save the wizard step as a draft
    Then I should see a toast "Saved as draft"
    And the wizard should be on the "Artist & Content" step
    When I go to My Events
    Then the event card "E2E Draft Event" should have the status "DRAFT"
    And the event card "E2E Draft Event" should not offer the action "View live event page"
    When I open the My Events card "E2E Draft Event"
    Then the address should contain "/edit"
    And the wizard should be on the "Artist & Content" step

  Scenario: A draft can be deleted from My Events
    Given I start creating a new event
    When I fill the event details for "E2E Draft To Delete"
    And I save the wizard step as a draft
    And I go to My Events
    And I delete the draft "E2E Draft To Delete" from its card menu
    Then I should see a toast "Draft deleted"
    And the event card "E2E Draft To Delete" should not be listed

  @slow
  Scenario: Complete every step, preview and submit for approval
    Given I have a new event in the wizard at the "Event Contact" step
    When I enter the event contact "E2E Contact" with mobile "9876543210"
    And I open the preview
    Then the preview should show the sections "Event Details, Artist & Content, Date & Venue, Seat Map & Ticket, Event Features, Event Contact"
    And the preview should show the event title
    And the preview should show "Music › Concerts › Rock"
    And the preview should show "Anirban Sen (Singer)"
    And the preview should show "E2E Hall, 1 Test Road, Kolkata"
    And the preview should show "Regular · ₹500 × 100"
    And the preview should show "9876543210"
    When I confirm the dialog with "Edit"
    Then the wizard should be on the "Event Contact" step
    When I open the preview
    And I submit the event for approval
    Then I should see a toast "Event submitted for approval"
    And my new event should be listed in My Events as "PENDING APPROVAL"
    When I reopen my new event from My Events
    Then the read-only notice for events awaiting approval should be shown

  Scenario: The current step tab is a blue circle and text, without a background or side border
    Given I start creating a new event
    Then the wizard step tab "Event Details" should be marked as current
    And the current wizard step tab should have no background or side border

  @mobile
  Scenario: On a phone only the current step is shown above the form
    Given I start creating a new event
    Then the wizard should be on the "Event Details" step
    And the phone step bar should show only "Event Details"
    And the page should not scroll sideways

  @mobile
  Scenario: The Seat Map & Ticket step fits a phone screen
    Given I have a new event in the wizard at the "Seat Map & Ticket" step
    Then the phone step bar should show only "Seat Map & Ticket"
    And the wizard should not scroll sideways
    And the page should not scroll sideways
