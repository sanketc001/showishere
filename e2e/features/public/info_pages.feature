@public
Feature: Information pages, coupons, resend tickets and missing pages

  Scenario: Every information page opens
    Given I open "/page/our-story"
    Then I should see the heading "Our Story"
    When I open "/page/how-it-works"
    Then I should see the heading "The Way It Works"
    And I should see "4. Walk in"
    When I open "/page/check-in"
    Then I should see the heading "Check-in"
    When I open "/page/blog"
    Then I should see the heading "Blog"
    When I open "/page/terms"
    Then I should see the heading "Terms of Use"
    When I open "/page/privacy"
    Then I should see the heading "Privacy Policy"
    When I open "/page/refund"
    Then I should see the heading "Refund Policy"
    When I open "/page/contact"
    Then I should see the heading "Contact"
    And I should see "94323 26900"
    When I click "Send us a message"
    Then I should see a dialog with "Contact us"

  Scenario: Coupons page lists public offers for the city
    Given I open "/coupons"
    Then I should see the heading "Coupons & Offers"
    And I should see "Save on your next experience in Kolkata."
    And I should see "EARLY10"
    And I should see "Early Bird 10% Off"
    When I click "EARLY10"
    Then I should see a toast "Copied EARLY10"

  Scenario: Resend tickets by email
    Given I open "/resend-tickets"
    Then I should see the heading "Resend Tickets"
    And the "Resend my tickets" button should be disabled
    When I fill "Email address or Booking ID" with "guest@showishere.com"
    And I click "Resend my tickets"
    Then I should see "If we found bookings matching your details, the tickets are on their way to the booking email."

  Scenario: Resend tickets does not reveal whether an email has bookings
    Given I open "/resend-tickets"
    When I fill "Email address or Booking ID" with "nobody-here@example.com"
    And I click "Resend my tickets"
    Then I should see "If we found bookings matching your details, the tickets are on their way to the booking email."

  Scenario: Unknown pages show the not-found page
    Given I open "/this-page-does-not-exist"
    Then I should see "This stage is empty"
    When I click "Back to home"
    Then I should be on "/"
    When I open "/page/not-a-page"
    Then I should see "This stage is empty"

  # Bug: an unknown organizer link shows Django's raw message
  # "No Organizer matches the given query." instead of a friendly not-found page.
  @known_bug
  Scenario: An unknown organizer page shows a friendly message
    Given I open "/organizers/no-such-organizer"
    Then I should see "Organizer not found"
    And I should not see "matches the given query"
