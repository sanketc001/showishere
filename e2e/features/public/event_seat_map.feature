@public
Feature: Seat map on the event page
  An event with a seat map shows "View Seat Map". The map is drawn as attendees see it, with
  the date it is for on top (an event with several dates has one per date, with arrows to move
  between them): pointing at a seat shows its row, number and category. For general entry the seats can't
  be selected; + and – zoom the map in and out. Seeded: the live events at Mahajati Sadan use the "Main hall" layout (112 seats).

  Scenario: General entry – point at a seat for its details, seats can't be picked
    Given I open the home page
    When I open the event page "monsoon-melodies-an-evening-of-rabindra-sangeet"
    And I open the seat map of the event
    Then the event seat map should show 112 seats
    And the event seat map should show its date
    And I should see "General entry – seats are not reserved."
    When I point at seat 5 of row "A" in the event seat map
    Then the seat map tooltip should say "Row A · Seat 5 · VIP"
    When I point at seat 1 of row "H" in the event seat map
    Then the seat map tooltip should say "Row H · Seat 1 · Wheelchair"
    When I click seat 5 of row "A" in the event seat map
    Then no seat should be selected in the event seat map

  Scenario: Zoom in and out of the seat map
    Given I open the home page
    When I open the event page "monsoon-melodies-an-evening-of-rabindra-sangeet"
    And I open the seat map of the event
    Then the event seat map should be zoomed to 1x
    When I zoom the event seat map in 2 times
    Then the event seat map should be zoomed to 2x
    And the event seat map should show 112 seats
    When I zoom the event seat map out
    Then the event seat map should be zoomed to 1.5x

  @mobile
  Scenario: The seat map fits a phone screen
    Given I open the home page
    When I open the event page "monsoon-melodies-an-evening-of-rabindra-sangeet"
    And I open the seat map of the event
    Then the event seat map should show 112 seats
    And the page should not scroll sideways
