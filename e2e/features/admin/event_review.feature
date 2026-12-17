@admin
Feature: Admin reviews events, live-event changes and cancellation requests
  Submitted events wait for the admin: "Approve & publish" makes them live, "Reject" sends
  them back. Edits to a live event wait as pending changes until approved or discarded.
  A cancellation request (CR-xxxxx) is approved or rejected by the admin.

  Scenario: Approving a pending event publishes it
    Given I am signed in to the admin
    When I open the admin "Events" list
    And I search the admin list for "Marketing Workshop"
    And I tick the admin row "Marketing Workshop #3"
    And I run the admin action "Approve & publish (Live)"
    Then the admin "Events" list should show "Marketing Workshop #3" with "Live"
    When I sign in as the approved organizer
    Then the My Events card "Marketing Workshop #3" should show the status "Live"
    And the public page of the event should show the title "Marketing Workshop #3"

  Scenario: Rejecting a pending event sends it back to the organizer
    Given I am signed in to the admin
    When I open the admin "Events" list
    And I search the admin list for "Marketing Workshop"
    And I tick the admin row "Marketing Workshop #3"
    And I run the admin action "Reject (emails the rejection reason)"
    Then the admin "Events" list should show "Marketing Workshop #3" with "Rejected"
    When I sign in as the approved organizer
    Then the My Events card "Marketing Workshop #3" should show the status "Rejected"

  Scenario: Approving a live event's pending changes publishes the new title
    Given I am logged in as the approved organizer
    When I open my event "Ekla Cholo – A Monodrama"
    And I open the "Event Details" tab of my event
    And I change the live event title to "Ekla Cholo – Director's Cut" and send it for approval
    Then I should see "Changes awaiting admin approval"
    When I sign in to the admin with the admin account
    And I open the admin "Events" list
    And I search the admin list for "Ekla Cholo"
    And I open the admin row "Ekla Cholo"
    Then the admin page should show "Ekla Cholo – Director's Cut"
    When I open the admin "Events" list
    And I search the admin list for "Ekla Cholo"
    And I tick the admin row "Ekla Cholo"
    And I run the admin action "Approve pending changes (live event)"
    Then the admin "Events" list should show "Director's Cut" with "Live"
    And the public page of the event should show the title "Ekla Cholo – Director's Cut"

  Scenario: Discarding a live event's pending changes keeps the old title
    Given I am logged in as the approved organizer
    When I open my event "Ekla Cholo – A Monodrama"
    And I open the "Event Details" tab of my event
    And I change the live event title to "Ekla Cholo – Wrong Title" and send it for approval
    Then I should see "Changes awaiting admin approval"
    When I sign in to the admin with the admin account
    And I open the admin "Events" list
    And I search the admin list for "Ekla Cholo"
    And I tick the admin row "Ekla Cholo"
    And I run the admin action "Discard pending changes"
    Then the admin "Events" list should show "Ekla Cholo – A Monodrama" with "Live"
    When the organizer comes back to "/organizer/events"
    And I open my event "Ekla Cholo – A Monodrama"
    And I open the "Event Details" tab of my event
    Then I should not see "Changes awaiting admin approval"
    And I should not see "Wrong Title"

  Scenario: Approving a cancellation request cancels the event
    Given I am logged in as the approved organizer
    When I open my event "Raktakarabi – A Tagore Play"
    And I open the "Settings" tab of my event
    And I request cancellation of my event because "Venue unavailable"
    Then I should see "Your cancellation request is under review."
    And the cancellation request should show a request ID
    When I sign in to the admin with the admin account
    And I tick the cancellation request in the admin list
    And I run the admin action "Approve – cancel the event and notify attendees"
    Then the admin "Cancellation requests" list should show "Raktakarabi" with "Approved"
    When the organizer comes back to "/organizer/events"
    And I open my event "Raktakarabi – A Tagore Play"
    And I open the "Settings" tab of my event
    Then I should see "Your cancellation request is approved."
    And the organizer should see the request ID of their cancellation
    And the My Events card "Raktakarabi – A Tagore Play" should show the status "Cancelled"

  Scenario: Rejecting a cancellation request shows the admin's reason
    Given I am logged in as the approved organizer
    When I open my event "Raktakarabi – A Tagore Play"
    And I open the "Settings" tab of my event
    And I request cancellation of my event because "Low ticket sales"
    Then the cancellation request should show a request ID
    When I sign in to the admin with the admin account
    And I open the cancellation request in the admin
    And I fill the admin field "Rejection reason / note" with "Tickets are still selling well."
    And I save the admin form
    And I tick the cancellation request in the admin list
    And I run the admin action "Reject (fill “rejection reason / note” first)"
    Then the admin "Cancellation requests" list should show "Raktakarabi" with "Rejected"
    When the organizer comes back to "/organizer/events"
    And I open my event "Raktakarabi – A Tagore Play"
    And I open the "Settings" tab of my event
    Then I should see "Your cancellation request is rejected. Reason: Tickets are still selling well."
    And the organizer should see the request ID of their cancellation
    And the "Cancel Event" button should be enabled

  # Bug: after an admin action (or any form post that redirects back to the same page) the
  # admin shell does not re-render the page: no "Published 1 event(s)." message is shown and
  # the list keeps showing the old status until the admin navigates elsewhere. AdminShell's
  # memoised `request` compares the redirect target with a stale djangoPath() from its first
  # render, so it calls nav() to the current URL, which does not trigger a new fetch.
  @known_bug
  Scenario: The admin list refreshes and confirms after running an action
    Given I am signed in to the admin
    When I open the admin "Events" list
    And I search the admin list for "Marketing Workshop"
    And I tick the admin row "Marketing Workshop #3"
    And I run the admin action "Approve & publish (Live)"
    Then the admin page should refresh and report "Published 1 event(s)."
