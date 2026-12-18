@admin @slow
Feature: Admin reviews organizer KYC
  A new organizer submits KYC (profile, PAN + cancelled cheque, signed agreement).
  The admin then approves it (profile active for 11 months), sends it back for changes,
  or rejects it, and the organizer portal reflects the decision.

  Scenario: Approving KYC activates the organizer
    Given a new organizer "E2E Approve Studio" has submitted their KYC for admin review
    Then I should see "KYC In progress"
    When I sign in to the admin with the admin account
    And I open the admin "Organizers" list
    And I search the admin list for the new organizer
    Then the new organizer should be listed with KYC status "In progress"
    When I tick the new organizer in the admin list
    And I run the admin action "Approve KYC (activate profile for 11 months, email agreement)"
    Then the new organizer should be listed with KYC status "Approved"
    When I open the new organizer in the admin
    Then the admin page should show "Signed agreement PDF"
    And the admin page should show "Download signed agreement"
    And the admin link "Open PAN card" should show the document
    And the admin link "Open cheque / passbook" should show the document
    When the new organizer opens the organizer portal
    Then I should be on "/organizer"
    When I open "/organizer/profile"
    Then I should see "KYC Verified"
    And I should not see "Your KYC verification is in progress"

  Scenario: Sending KYC back for changes shows the admin's note to the organizer
    Given a new organizer "E2E Resend Studio" has submitted their KYC for admin review
    When I sign in to the admin with the admin account
    And I open the admin "Organizers" list
    And I search the admin list for the new organizer
    And I open the new organizer in the admin
    And I fill the admin field "Kyc note" with "Please upload a clearer PAN card."
    And I save the admin form
    Then the admin should report "was changed successfully"
    When I search the admin list for the new organizer
    And I tick the new organizer in the admin list
    And I run the admin action "Resend KYC to organizer for changes"
    Then the new organizer should be listed with KYC status "Resubmission requested"
    When the new organizer opens the KYC form
    Then I should see "Our team asked for a few changes."
    And I should see "Please upload a clearer PAN card."
    And I should see "Complete your KYC"

  Scenario: Rejecting KYC tells the organizer and lets them start again
    Given a new organizer "E2E Reject Studio" has submitted their KYC for admin review
    When I sign in to the admin with the admin account
    And I open the admin "Organizers" list
    And I search the admin list for the new organizer
    And I tick the new organizer in the admin list
    And I run the admin action "Reject KYC for selected organizers"
    Then the new organizer should be listed with KYC status "Rejected"
    When the new organizer opens the KYC form
    Then I should see "Your KYC was rejected."
    And I should see "Complete your KYC"
