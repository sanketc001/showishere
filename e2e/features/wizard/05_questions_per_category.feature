@wizard
Feature: Create event wizard – questions fixed by the admin per category
  The admin fixes event guide and attendee form questions for a category, sub-category or
  event type (questions without one are asked for every event). The wizard only asks the
  questions that match the event. Seeded: "Is a medical fitness certificate required?" and the
  form question "T-shirt size" are fixed for the Sports category.

  Background:
    Given I am logged in as the approved organizer

  Scenario: A Sports event gets the Sports questions as well as the common ones
    Given I have a new "Sports" event of sub-category "Walkathon" in the wizard at the "Event Features" step
    Then the event guide should ask "Is a medical fitness certificate required?"
    And the event guide should ask "Is parking available at the venue?"
    And the event guide should ask 6 questions
    And the attendee form should offer "T-shirt size"
    And the attendee form should offer "Date of birth"
    When I set the minimum age to "All ages"
    Then the wizard's next button should be enabled
    When I answer every event guide question
    Then the wizard's next button should be enabled

  Scenario: A Music event does not get the Sports questions
    Given I have a new event in the wizard at the "Event Features" step
    Then the event guide should not ask "Is a medical fitness certificate required?"
    And the event guide should ask 5 questions
    And the attendee form should not offer "T-shirt size"
