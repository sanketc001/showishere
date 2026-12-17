@checkin
Feature: Organizer sees gate staff online
  While a staff member is signed in to the check-in app, the organizer's Check In tab
  shows them, and their gate, as Online (green).

  Scenario: Signed-in staff member shows as online on the organizer's Check In tab
    Given staff member Asim is signed in to the check-in app
    When I open the Check In tab of the check-in event as the organizer
    Then the organizer should see staff Asim as Online
    And the organizer should see staff Bishu as Offline
    And the organizer should see "Gate 1" as Online
    And the organizer should see "Gate 2" as Offline
