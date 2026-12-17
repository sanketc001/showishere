@public
Feature: Home page
  Visitors land on the home page, pick their city and find events to book.

  Scenario: Home page shows the featured event, recommendations and organizers
    Given I open the home page
    Then I should see "Recommended Shows & Events"
    And I should see at least 4 event cards
    And I should see "The Showmakers"
    And I should see "Bengal Wave Studios"
    And I should see "View All Events"
    When I click "This weekend"
    Then I should see "Recommended Shows & Events"
    When I click "View All Events"
    Then I should be on "/events"
    And the page should have no errors

  Scenario: Main navigation opens each section
    Given I open the home page
    When I click "Dramas"
    Then I should be on "/dramas"
    And I should see "Dramas Found in Kolkata"
    When I click "Sports"
    Then I should be on "/sports"
    And I should see "Sports Found in Kolkata"
    When I click "Activities"
    Then I should be on "/activities"
    And I should see "Activities Found in Kolkata"
    When I click "Events"
    Then I should see "Events Found in Kolkata"
    When I click "Coupon"
    Then I should see "Coupons & Offers"
    When I click "Resend Tickets"
    Then I should see "Lost your M-Ticket?"

  Scenario: Changing the city shows that city's events
    Given I open the home page
    Then the header should show the city "Kolkata"
    When I open the city picker
    Then I should see "Popular Cities"
    When I search the city picker for "Mum"
    And I pick the city "Mumbai"
    Then the header should show the city "Mumbai"
    And I should see the event card "Mumbai Jazz Nights"
    And I should not see the event card "Ekla Cholo – A Monodrama"
    When I reload the page
    Then the header should show the city "Mumbai"

  Scenario: A city without events invites the visitor to explore other cities
    Given I open the home page
    When I open the city picker
    And I pick the city "Pune"
    Then the header should show the city "Pune"
    And I should see "Your next unforgettable experience is on its way."
    And I should see "Stay tuned for what's coming to Pune."
    When I click "Explore events in other cities"
    Then I should see "Popular Cities"

  Scenario: Searching finds events by title, artist and organizer
    Given I open the home page
    When I search the site for "Tagore"
    Then the address should contain "/search?q=Tagore"
    And I should see "Results for “Tagore”"
    And I should see the event card "Raktakarabi – A Tagore Play"
    When I search the site for "Pia Chatterjee"
    Then I should see the event card "Ekla Cholo – A Monodrama"
    When I search the site for "Rohan Mehra"
    Then I should see the event card "Laugh Riot Live – Stand-up Special"
    When I search the site for "zzqxnothing"
    Then I should see "No events match your filters"

  Scenario: Footer links open the information pages
    Given I open the home page
    When I click the footer link "Our Story"
    Then I should be on "/page/our-story"
    And I should see the heading "Our Story"
    When I click the footer link "Terms of use"
    Then I should see the heading "Terms of Use"
    When I click the footer link "Privacy Policy"
    Then I should see the heading "Privacy Policy"
    When I click the footer link "Refund Policy"
    Then I should see the heading "Refund Policy"

  @mobile
  Scenario: Home page on a phone
    Given I open the home page
    Then I should see "Recommended Shows & Events"
    And I should see "Explore This Week"
    And I should see "Drama"
    And I should see "Workshop"
    And the page should not scroll sideways
    When I click "Tomorrow"
    Then I should see "Explore This Week"
    When I click "Drama"
    Then I should be on "/dramas"
    And the page should not scroll sideways
