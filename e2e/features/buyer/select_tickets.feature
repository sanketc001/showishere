@buyer
Feature: Choosing tickets
  Buyers pick a date & time, then the number of tickets of each type (at most 10 per
  booking and never more than are left). Prices update as they go.

  Scenario: Picking a show and ticket quantities
    Given I open the event page "gaaner-khata-o-praner-kobita"
    When I click "Book Tickets"
    Then I should see "Select Your Tickets"
    And I should see "You can add up to 10 tickets only"
    And there should be 3 shows to choose from
    And the "Login To Book" button should be disabled
    When I add one "Gold" ticket
    Then the booking bar should show "1 Ticket" for "₹1,200"
    When I add one "Gold" ticket
    And I add one "VIP" ticket
    Then the "Gold" ticket count should be 2
    And the booking bar should show "3 Tickets" for "₹4,900"
    When I remove one "Gold" ticket
    Then the "Gold" ticket count should be 1
    And the booking bar should show "2 Tickets" for "₹3,700"
    And the "Login To Book" button should be enabled
    When I pick show number 2
    Then the booking bar should show "0 Tickets" for "₹0"
    And the "Gold" ticket count should be 0

  Scenario: No more than 10 tickets per booking
    Given I open "/book/monsoon-melodies-an-evening-of-rabindra-sangeet"
    When I add 6 "Gold" tickets
    And I add 4 "Diamond" tickets
    Then the booking bar should show "10 Tickets" for "₹13,200"
    When I add one "VIP" ticket
    Then I should see a toast "You can add up to 10 tickets only"
    And the booking bar should show "10 Tickets" for "₹13,200"

  Scenario: Early-bird tickets show the reduced price
    Given I open "/book/design-thinking-and-innovation-week-7"
    Then the ticket "VIP" should show the early-bird price "₹450" instead of "₹500"
    And the ticket "Regular" should show the early-bird price "₹180" instead of "₹200"
    When I add one "VIP" ticket
    Then the booking bar should show "1 Ticket" for "₹450"

  Scenario: Booking asks a visitor to sign in first
    Given I open "/book/ekla-cholo-a-monodrama"
    When I add one "Regular" ticket
    And I click "Login To Book"
    Then the sign-in window should be open
    When I enter the mobile number "9000000001" in the sign-in window
    And I click "Continue"
    And I enter the OTP shown in the demo message
    Then the sign-in window should be closed
    And I should see "Your Ticket, Your Details"
    And the address should contain "/book/ekla-cholo-a-monodrama/details"
