@admin
Feature: Admin manages the lists organizers pick from
  Event types (per sub-category), event guide questions and attendee form questions are
  created by the admin and appear in the organizer's create-event wizard and event details.

  Scenario: A new event type appears under its sub-category in the wizard
    Given a unique name "E2E Rooftop Gig"
    And I am signed in to the admin
    When I open the admin "Event types" list
    And I click the admin link "Add event type"
    And I choose "Concerts (Events)" in the admin field "Subcategory:"
    And I fill the admin field "Name:" with the unique name
    And I save the admin form
    Then the admin should report "was added successfully"
    And the admin list should show the unique name
    When I sign in as the approved organizer
    And I start a new event in the wizard with category "Music" and sub-category "Concerts"
    Then the wizard event type list should offer the unique name

  Scenario: A new event guide question is shown to organizers with its answers
    Given a unique name "E2E Is there a cloakroom?"
    And I am signed in to the admin
    When I open the admin "Guide questions" list
    And I click the admin link "Add guide question"
    And I fill the admin field "Text:" with the unique name
    And I fill the admin inline row 1 field "label" with "Yes"
    And I fill the admin inline row 1 field "description" with "A cloakroom is available at the entrance."
    And I fill the admin inline row 2 field "label" with "No"
    And I fill the admin inline row 2 field "description" with "There is no cloakroom at the venue."
    And I save the admin form
    Then the admin should report "was added successfully"
    And the admin list should show the unique name
    And the admin page should show "Yes / No"
    When I sign in as the approved organizer
    And I open my event "Storytelling Circle – Season 2"
    And I open the "Event Details" tab of my event
    Then the event features should list the unique name

  Scenario: A new attendee form question is offered to organizers
    Given a unique name "E2E Which T-shirt size?"
    And I am signed in to the admin
    When I open the admin "Form questions" list
    And I click the admin link "Add form question"
    And I fill the admin field "Label:" with the unique name
    And I choose "Text box" in the admin field "Field type:"
    And I save the admin form
    Then the admin should report "was added successfully"
    And the admin list should show the unique name
    When I sign in as the approved organizer
    And I open my event "Storytelling Circle – Season 2"
    And I open the "Event Details" tab of my event
    Then the event features should list the unique name
