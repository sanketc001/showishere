@public
Feature: Event page
  The event page shows everything a buyer needs before booking: date, venue, artists,
  price, terms (including the organizer's answers to the event guide) and a way to
  contact the organizer.

  Background:
    Given I open the event page "monsoon-melodies-an-evening-of-rabindra-sangeet"

  Scenario: Event details are shown
    Then I should see the heading "Monsoon Melodies: An Evening of Rabindra Sangeet"
    And I should see "About This Event"
    And I should see "Mahajati Sadan"
    And I should see "Bengali, Hindi"
    And I should see "Age limit-"
    And I should see "Live Event"
    And I should see "onwards"
    And I should see "Artists"
    And the "Book Tickets" button should be enabled
    When I click "Read More"
    Then I should see "Show Less"
    When I click the artist "Anirban Sen"
    Then I should see a dialog with "Anirban Sen"

  Scenario: Terms & Conditions include the organizer's event guide answers
    When I click "Terms & Conditions"
    Then I should see "The organizer reserves the right of admission."
    And I should see "Tickets once booked cannot be exchanged, cancelled or refunded."
    And I should see "Pets are not allowed at the venue."
    And I should see "This is an indoor event."
    And I should see "Kids are welcome when accompanied by an adult."
    And I should see "Paid parking will be available at or near the event venue"

  Scenario: Visitor sends a question to the organizer
    When I click "Contact Organizer"
    Then I should see "Contact Bengal Wave Studios"
    When in the open dialog I fill "Full name" with "Test Visitor"
    And in the open dialog I fill "Email" with "visitor@example.com"
    And in the open dialog I fill "Phone no." with "9876501234"
    And in the open dialog I fill "Message" with "Is there wheelchair access?"
    And I click "Submit"
    Then I should see "Your query has been submitted successfully!"
    And I should see "Your query has been shared with the organizer."
    When I click "Close"
    Then I should not see "Your query has been submitted successfully!"

  Scenario: Sharing copies the event link
    When I share the event
    Then I should see a toast "Link copied to clipboard"
    And the copied link should end with "/event/monsoon-melodies-an-evening-of-rabindra-sangeet"

  Scenario: Visitor reports an event
    When I click "Report event"
    Then I should see "Report this event"
    And the "Submit report" button should be disabled
    When I choose the report reason "Duplicate listing"
    And I fill "Anything else we should know?" with "Listed twice"
    And I click "Submit report"
    Then I should see a toast "Thanks, our team will review this event."

  Scenario: Adding to the wishlist asks a visitor to sign in
    When I click the heart on the event page
    Then the sign-in window should be open

  Scenario: The organizer's public page lists their events
    When I open the organizer profile from the event page
    Then I should be on "/organizers/bengal-wave-studios"
    And I should see the heading "Bengal Wave Studios"
    And I should see "Upcoming events by Bengal Wave Studios"
    And I should see the event card "Ekla Cholo – A Monodrama"
    And I should not see the event card "Winter Folk Fest"

  @mobile
  Scenario: Event page on a phone has a sticky booking bar
    Then I should see "About The Event"
    And I should see "Book Tickets"
    And the page should not scroll sideways
    When I click "Book Tickets"
    Then I should see "Select Your Tickets"
