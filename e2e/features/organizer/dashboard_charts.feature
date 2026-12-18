@organizer
Feature: Dashboard slider and charts
  The dashboard shows every active (live, not yet ended) event as a card in a slider.
  Chart tooltips have a solid background and sit above the text in a donut's centre, and the
  report's donut charts fit inside their cards.

  Background:
    Given I am logged in as the approved organizer

  Scenario: Every active event is a card in the dashboard slider
    Then the active events slider should list "Ekla Cholo – A Monodrama"
    And the active events slider should list "Gaaner Khata O Praner Kobita"
    And the active events slider should not list "Winter Folk Fest"
    And the active events slider should not list "Marketing Workshop #3"
    And the active events slider should have more than 3 cards
    When I move the active events slider to the next page
    Then the active events slider should have scrolled
    When I open the first card of the active events slider
    Then the address should contain "/organizer/events/"

  Scenario: The ticket donut tooltip has a background and covers the centre text
    When I point at the "Total Ticket" donut
    Then the chart tooltip should be shown with a white background
    And the chart tooltip should be on top of the donut's centre text

  Scenario: Report donuts fit inside their cards and their tooltips have a background
    When I open "Report" from the dashboard menu
    Then every donut label on the report should be inside its card
    When I point at the "Sales by Ticket Category" donut
    Then the chart tooltip should be shown with a white background
