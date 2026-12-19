@wizard
Feature: Create event wizard – step 1, Event Details
  An approved organizer starts a new event. The first step asks for the title (max 50
  characters), category -> sub-category -> event type, up to 3 languages, the format, the
  full description and a banner (format and description are mandatory too). The next step stays locked until the required fields are filled. The step tabs
  only show progress: they are locked, and the organizer moves with Back and the next-step button.

  Background:
    Given I am logged in as the approved organizer
    And I start creating a new event

  Scenario: Required fields, title limit and category chain
    Then the wizard should be on the "Event Details" step
    And the wizard step tab "Event Details" should be marked as current
    And the wizard step tab "Event Contact" should not be reachable yet
    And the wizard's next button should be disabled
    When I type an event title of 60 characters
    Then the event title should be cut to 50 characters
    And the title counter should read "50 / 50"
    And the wizard field "Event Sub-Category" should be disabled
    And the wizard field "Event Sub-Category" should show "Choose a category first"
    When I pick the event category "Music"
    Then the wizard field "Event Sub-Category" should be enabled
    And the wizard field "Event Sub-Category" should offer "Music Shows, Concerts, Jamming"
    And the wizard field "Event Type" should be disabled
    When I pick the wizard option "Concerts" for "Event Sub-Category"
    Then the wizard field "Event Type" should offer "Rock, Pop, Fusion, Classical, Folk"
    When I pick the event category "Performing Arts"
    Then the wizard field "Event Sub-Category" should show "Select sub-category"
    And the wizard field "Event Sub-Category" should offer "Comedy Shows, Monodrama"
    And the wizard field "Event Sub-Category" should not offer "Concerts"

  Scenario: At most three languages can be chosen
    When I add the event languages "English, Hindi, Bengali"
    Then 3 event languages should be selected
    And the wizard field "Event Language" should be disabled
    And the wizard field "Event Language" should show "3 languages selected"
    When I remove the event language "Hindi"
    Then 2 event languages should be selected
    And the wizard field "Event Language" should be enabled
    And the wizard field "Event Language" should not offer "English, Bengali"

  Scenario: Event format, banner upload and image hints
    Then no event format should be selected yet
    And the wizard label "Event Format" should be marked as required
    When I choose the event format "Live Event"
    Then the event format "Live Event" should be selected
    And the image hints should mention "16:9" and "3:4"
    When I choose the event format "Virtual Event"
    Then the event format "Virtual Event" should be selected
    When I try to upload a text file as the banner
    Then I should see a toast "Please choose an image file."
    When I upload a banner image
    Then the banner preview should be shown

  Scenario: The event format and the full description are mandatory
    When I fill the event details for "E2E Format And Description" except the description and format
    Then the wizard label "Full Description" should be marked as required
    And the wizard label "Event Format" should be marked as required
    And the wizard's next button should be disabled
    When I type the event description "A short description."
    Then the wizard's next button should be disabled
    When I choose the event format "Virtual Event"
    Then the wizard's next button should be enabled

  Scenario: Next step unlocks once every required field is filled
    When I fill the event details for "E2E Wizard Unlock"
    Then the wizard's next button should be enabled
    When I continue to the next wizard step
    Then the wizard should be on the "Artist & Content" step
    And the address should contain "/organizer/events/"
    And the address should contain "/edit"

  Scenario: Step tabs are locked – Back and the next-step button move between steps
    When I fill the event details for "E2E Locked Tabs"
    And I continue to the next wizard step
    Then the wizard should be on the "Artist & Content" step
    And every wizard step tab should be locked
    And the wizard step tab "Event Details" should be marked as done
    When I try to click the wizard step tab "Event Details"
    Then the wizard should be on the "Artist & Content" step
    When I go back one wizard step
    Then the wizard should be on the "Event Details" step
