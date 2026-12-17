@public
Feature: Event listings and filters
  Each section lists the live events of the chosen city; filters narrow the list
  and can be cleared again.

  Scenario: Each section lists only its own events
    Given I open "/dramas"
    Then I should see the event card "Raktakarabi – A Tagore Play"
    And I should see the event card "Ekla Cholo – A Monodrama"
    And I should not see the event card "Ganer Pahar – Live in Concert"
    When I open "/sports"
    Then I should see the event card "Kolkata Heritage Walkathon"
    And I should see the event card "Pedal with Tricolour – Heritage Cycling Ride"
    And I should not see the event card "Raktakarabi – A Tagore Play"
    When I open "/activities"
    Then I should see the event card "Sunrise Yoga by the Lake"
    When I open "/events"
    Then I should see the event card "Monsoon Melodies: An Evening of Rabindra Sangeet"
    And I should not see the event card "Kolkata Heritage Walkathon"

  Scenario: Category filter narrows the list and can be cleared
    Given I open "/sports"
    When I click the filter chip "Walkathon"
    Then the filter chip "Walkathon" should be selected
    And the address should contain "subcategory="
    And I should see the event card "Kolkata Heritage Walkathon"
    And I should not see the event card "Pedal with Tricolour – Heritage Cycling Ride"
    When I click "Clear All"
    Then I should see the event card "Pedal with Tricolour – Heritage Cycling Ride"

  Scenario: Price filter with no matches offers to clear all filters
    Given I open "/events"
    When I click the filter chip "Free"
    Then I should see "No events match your filters"
    When I click "Clear all filters"
    Then I should see the event card "Monsoon Melodies: An Evening of Rabindra Sangeet"
    When I open "/dramas"
    And I click the filter chip "0 - 500"
    Then I should see the event card "Ekla Cholo – A Monodrama"
    And I should see the event card "Raktakarabi – A Tagore Play"
    When I open "/events"
    And I click the filter chip "0 - 500"
    Then I should see the event card "Design Thinking and Innovation Week #7"
    And I should not see the event card "Monsoon Melodies: An Evening of Rabindra Sangeet"

  Scenario: Date filter shows today's shows
    Given I open "/events"
    When I click the filter chip "Today"
    Then I should see the event card "Ganer Pahar – Live in Concert"
    And I should not see the event card "Design Thinking and Innovation Week #7"
    When I click the filter chip "This Month"
    Then I should see the event card "Design Thinking and Innovation Week #7"

  Scenario: Opening an event card shows the event page
    Given I open "/dramas"
    When I click the event card "Ekla Cholo – A Monodrama"
    Then I should be on "/event/ekla-cholo-a-monodrama"
    And I should see "Academy of Fine Arts"

  @mobile
  Scenario: Filters open in a drawer on a phone
    Given I open "/sports"
    When I click "Filters"
    And I click the filter chip "Walkathon"
    And I click "Show 1 events"
    Then I should see the event card "Kolkata Heritage Walkathon"
    And I should not see the event card "Pedal with Tricolour – Heritage Cycling Ride"
    And the page should not scroll sideways
