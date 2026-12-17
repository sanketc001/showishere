@public
Feature: Events that cannot be booked
  Past events stay visible but closed; cancelled and unpublished events are hidden.

  Scenario: A completed event is shown with bookings closed
    Given I open the event page "6th-ed-mountain-film-festival-durgapur-screening"
    Then I should see the heading "6th Ed. Mountain Film Festival (Durgapur Screening)"
    And the booking button should read "Bookings closed" and be disabled

  Scenario: Cancelled and unpublished events are not public
    Given I open the event page "winter-folk-fest"
    Then I should see "Event not found"
    When I open the event page "marketing-workshop-3"
    Then I should see "Event not found"
    When I open the event page "storytelling-circle-season-2"
    Then I should see "Event not found"
