@buyer
Feature: Choose your seats when booking
  For a "Select your seat" event the buyer picks the tickets first; the next step opens the seat
  map of that date & time, where one seat per ticket is picked – only free seats in the buyer's
  ticket categories (booked seats are greyed out). The seats are shown in the order summary and
  on the tickets. Seeded: "Raktakarabi – A Tagore Play" sells Balcony (rows A–C) and Stalls
  (rows D–J) with a seat map per date; its seeded bookings already sit in seats.

  Scenario: Pick one seat per ticket, in the ticket's category
    Given I am signed in as the demo buyer
    And I open "/book/raktakarabi-a-tagore-play"
    When I add 2 "Balcony" tickets
    And I add one "Stalls" ticket
    Then I should see "Next, you'll choose your seats on the seat map."
    When I click "Your Details & Pay"
    Then I should be asked to choose my seats
    And some seats should already be booked
    And the seat count for "Balcony" should read "0/2"
    And the "Your Details & Pay" button should be disabled
    When I pick 2 free "Balcony" seats
    Then the seat count for "Balcony" should read "2/2"
    And "Balcony" seats should not be pickable
    When I pick 1 free "Stalls" seat
    Then the seat count for "Stalls" should read "1/1"
    And the picked seats should be shown in the booking bar
    And the "Your Details & Pay" button should be enabled

  Scenario: Dragging the zoomed map does not pick a seat, a click does
    Given I am signed in as the demo buyer
    And I open "/book/raktakarabi-a-tagore-play"
    When I add one "Balcony" ticket
    And I click "Your Details & Pay"
    Then I should be asked to choose my seats
    When I scroll the mouse wheel up over a free "Balcony" seat
    Then the seat map should be zoomed in
    When I drag the seat map by 60 px left and 40 px up
    Then the seat map should have moved by 60 px left and 40 px up
    And that seat should not be picked
    When I click that seat in the zoomed seat map
    Then that seat should be picked

  Scenario: The picked seat is booked with the ticket
    Given I am signed in as the demo buyer
    And I open "/book/raktakarabi-a-tagore-play"
    When I add one "Balcony" ticket
    And I click "Your Details & Pay"
    Then I should be asked to choose my seats
    When I pick 1 free "Balcony" seat
    And I click "Your Details & Pay"
    Then I should see "Your Ticket, Your Details"
    And the order summary should list the picked seats
    When I save the attendee details
    And I click "Confirm & Pay"
    Then I should see "Choose a payment method"
    When I fill "UPI ID" with "demo.buyer@okbank"
    And I click the Pay button
    Then I should see "Booking confirmed!"
    And the confirmation should list the picked seats

  Scenario: A free event on the Free package – 1 registration per account
    Given I am signed in as the demo buyer
    And I open "/book/sunrise-yoga-by-the-lake"
    Then I should see "You can register 1 ticket only"
    When I add one "Free Pass" ticket
    And I add one "Free Pass" ticket
    Then I should see a toast "You can register 1 ticket only"
    And the "Free Pass" ticket count should be 1
