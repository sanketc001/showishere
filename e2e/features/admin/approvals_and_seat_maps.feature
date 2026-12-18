@admin
Feature: Admin home – what is waiting for approval, and seat map layouts
  The admin home page lists everything waiting for the admin – organizer KYC, new events,
  changes to live events and cancellation requests – with a link to each. Seat map layouts
  kept on the server (offered by the seat map creator's Load button) are managed in the admin.
  Each event row links to the event's public page.

  Scenario: The admin home lists the pending event and opens it
    Given I am signed in to the admin
    Then the admin approvals panel should show 1 for "New events"
    And the admin approvals panel should show 0 for "Organizer KYC"
    And the admin approvals panel group "New events" should list "Marketing Workshop #3"
    When I click the admin link "Marketing Workshop #3 – Bengal Wave Studios"
    Then the admin page should show "Change event"
    And the admin page should show "Marketing Workshop #3"

  Scenario: A live event's changes and a cancellation request show up for approval
    Given I am logged in as the approved organizer
    When I open my event "Ekla Cholo – A Monodrama"
    And I open the "Event Details" tab of my event
    And I change the live event title to "Ekla Cholo – Approval Panel" and send it for approval
    And I open my event "Raktakarabi – A Tagore Play"
    And I open the "Settings" tab of my event
    And I request cancellation of my event because "Venue unavailable"
    And I sign in to the admin with the admin account
    Then the admin approvals panel should show 1 for "Changes to live events"
    And the admin approvals panel group "Changes to live events" should list "Ekla Cholo – A Monodrama"
    And the admin approvals panel should show 1 for "Cancellation requests"
    And the admin approvals panel group "Cancellation requests" should list "Raktakarabi – A Tagore Play"

  Scenario: Seat map layouts are listed in the admin
    Given I am signed in to the admin
    When I open the admin "Seat map templates" list
    Then the admin list should have a row "Mahajati Sadan – Main hall" showing "112"
    And the admin list should have a row "Rabindra Sadan – Auditorium" showing "160"

  Scenario: An event row links to the event's public page
    Given I am signed in to the admin
    When I open the admin "Events" list
    And I search the admin list for "Ekla Cholo"
    And I open the event page link of the first admin row
    Then the public event page should show the title "Ekla Cholo – A Monodrama"
