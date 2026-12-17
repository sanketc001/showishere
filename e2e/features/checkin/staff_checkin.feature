@checkin @mobile
Feature: Staff check-in app
  Gate staff sign in with the access code the organizer gave them, then verify tickets by
  QR or by typing the code. A ticket can only be used once and only at a gate that admits
  its ticket type. Seeded event: "Ganer Pahar – Live in Concert" (today).
  Asim (1265485AS) works Gate 1 (VIP, Diamond, Regular); Bishu (1265485BI) works Gate 2 (Premium).

  Scenario: Access code is required and must be valid
    Given I open the staff check-in app
    Then I should see "Staff Check-In"
    And I should see "Access code active on event day only."
    And the page should not scroll sideways
    When I continue with the access code
    Then the check-in app should say "Enter your access code."
    When I enter the access code "WRONG123"
    And I continue with the access code
    Then the check-in app should say "Invalid access code."
    When I enter the access code "1265485as"
    And I continue with the access code
    Then the staff home should greet Asim at "Gate 1"

  Scenario: Staff home shows the event, gate access and synced tickets
    Given staff member Asim is signed in to the check-in app
    Then the staff home should show the event and the scanner
    And the staff access should list "VIP, Diamond, Regular"
    And the staff access should not list "Premium"
    When I sync the tickets
    Then I should see "Updated just now"
    And the page should not scroll sideways

  Scenario: Gate 2 staff only see the Premium ticket type
    Given staff member Bishu is signed in to the check-in app
    Then the staff home should greet Bishu at "Gate 2"
    And the staff access should list "Premium"
    And the staff access should not list "VIP"

  Scenario: Pages of the app need a signed-in staff member
    Given I open the staff check-in app
    When I open the check-in page "/checkin/scan" directly
    Then the access code screen should be shown
    When I open the check-in page "/checkin/activity" directly
    Then the access code screen should be shown

  Scenario: Logging out returns to the access code screen
    Given staff member Asim is signed in to the check-in app
    When I log out of the check-in app
    Then the access code screen should be shown
    When I open the check-in page "/checkin/home" directly
    Then the access code screen should be shown

  Scenario: Admitting a valid ticket, then the same ticket again
    Given staff member Asim is signed in to the check-in app
    When I open the "Activity" tab of the check-in app
    And I tap the first pending attendee
    Then the ticket should be verified and waiting for entry
    When I allow entry
    Then the attendee should be checked in successfully
    And I should see "Gate 1"
    When I scan the next ticket
    Then I should see "Checked In"
    When I enter the same ticket code manually
    Then the scanner should warn "Already Checked In"
    And I should see "This QR was scanned at"

  Scenario: Unknown ticket codes are rejected
    Given staff member Asim is signed in to the check-in app
    When I tap Scanner Ready
    Then the scanner should offer manual code entry
    And the Verify button should stay disabled until a code is typed
    When I enter the ticket code "NOTATICKET1" manually
    Then the scanner should warn "Invalid Ticket"
    And I should see "Scan failed, invalid or expired ticket."

  Scenario: A ticket for another gate's ticket type is turned away
    Given staff member Asim is signed in to the check-in app
    When I open the "Activity" tab of the check-in app
    And I take a pending ticket code from Gate 1 and sign in as Bishu
    And I enter the same ticket code manually
    Then the scanner should warn "Not allowed at this gate"
    And I should see "Please direct them to the right gate."

  Scenario: Flagging a ticket leaves it pending for the organizer
    Given staff member Asim is signed in to the check-in app
    When I open the "Activity" tab of the check-in app
    And I tap the first pending attendee
    Then the ticket should be verified and waiting for entry
    When I flag the ticket
    Then I should see a toast "Ticket flagged for the organizer."
    And the scanner should offer manual code entry

  Scenario: Live count drops by one after a check-in
    Given staff member Asim is signed in to the check-in app
    When I open the "Live count" tab of the check-in app
    Then the live count should show totals and progress
    When I remember the live checked-in count
    And I open the "Activity" tab of the check-in app
    And I tap the first pending attendee
    And I allow entry
    And I open the "Live count" tab of the check-in app
    Then the live count should show one ticket fewer remaining

  Scenario: Activity list can be filtered and searched
    Given staff member Asim is signed in to the check-in app
    When I open the "Activity" tab of the check-in app
    Then the activity filters should show counts for "All, Checked In, Pending"
    And I should see "Last 10 minutes"
    When I filter the activity by "Checked In"
    Then every attendee in the activity list should be "Checked In"
    When I filter the activity by "Pending"
    Then every attendee in the activity list should be "Pending"
    When I search the activity for "zzzz-nobody"
    Then the activity list should say no attendees were found
