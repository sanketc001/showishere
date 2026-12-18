@organizer
Feature: Organizer login
  Organizers sign in with their mobile number and a one-time password (OTP).
  An OTP is valid for 1 minute and can be resent after 60 seconds. Wrong codes are never
  limited; sending is: after 3 OTPs the number has to wait 15 minutes for the next one.
  After login the organizer lands on the KYC form (new), their profile (KYC under review)
  or the dashboard (KYC verified).

  Scenario: Login page explains the benefits and only accepts a 10-digit number
    Given I am on the organizer login page
    Then the benefits panel should list all three benefits
    And the benefits panel should not show a logo
    And the benefits panel should be centred in its half of the page
    And the logo above the login form should link to the home page
    And the support email should be shown
    And the "Send OTP" button should be disabled
    When I type "98765abc43" as my mobile number
    Then the mobile number field should contain "9876543"
    And the "Send OTP" button should be disabled
    When I type "987654321012" as my mobile number
    Then the mobile number field should contain "9876543210"
    And the "Send OTP" button should be enabled

  @mobile
  Scenario: Benefits slide by automatically on a phone, without a logo or dots
    Given I am on the organizer login page
    Then the benefit slider should show "Start Without the Stress"
    And the benefit slider should show "Go Live in Minutes"
    And the benefit slider should show "See Every Sale Details"
    And the benefit slider should have no logo and no dots
    And the logo above the login form should link to the home page
    And I should see "Send OTP"
    And the page should not scroll sideways

  Scenario: Requesting an OTP starts a 60 second resend timer
    Given I am on the organizer login page
    When I type a mobile number nobody has used
    And I click Send OTP
    Then the OTP boxes should be shown
    And I should see the "OTP sent" confirmation for my number
    And the old "Sent to" text should not be shown
    And the resend timer should show about 60 seconds
    And the resend timer should be counting down
    And Resend OTP should not be available yet
    When I click Back on the OTP screen
    Then the mobile number field should still have my number

  Scenario: A brand-new organizer is sent to the KYC form
    Given I am on the organizer login page
    When I type a mobile number nobody has used
    And I click Send OTP
    And I enter the login OTP I received
    Then I should be on "/organizer/kyc"
    And I should see "Complete your KYC"

  Scenario: An organizer with verified KYC lands on the dashboard
    Given I am on the organizer login page
    When I type the approved organizer's mobile number
    And I click Send OTP
    And I enter the login OTP I received
    Then I should be on "/organizer"
    And I should see "Your Wallet"

  Scenario: Wrong OTPs are not limited – the right code still works after several wrong ones
    Given I am on the organizer login page
    When I type a mobile number nobody has used
    And I click Send OTP
    And I enter "000001" as the login OTP
    Then the login should fail with "Incorrect OTP. Please try again."
    When I enter "000002" as the login OTP
    And I enter "000003" as the login OTP
    And I enter "000004" as the login OTP
    Then the login should fail with "Incorrect OTP. Please try again."
    When I enter the login OTP I received
    Then I should be on "/organizer/kyc"

  Scenario: Only 3 OTPs can be sent, then the number waits 15 minutes
    Given I am on the organizer login page
    When I type a mobile number nobody has used
    And I click Send OTP
    And I click Back on the OTP screen
    And I click Send OTP
    And I click Back on the OTP screen
    And I click Send OTP
    Then the OTP entry should be shown
    When I click Back on the OTP screen
    And I click Send OTP
    Then the login should fail with "OTP can be sent only 3 times. Try again in 15 min."

  @slow
  Scenario: An OTP expires after one minute and a resent OTP works
    Given I am on the organizer login page
    When I type a mobile number nobody has used
    And I click Send OTP
    And I note the login OTP I received
    And I wait for the OTP to expire
    And I enter the login OTP I received
    Then the login should fail with "This OTP has expired. Please request a new one."
    When I wait for the resend timer to run out
    And I click Resend OTP
    Then the resend timer should show about 60 seconds
    When I enter the earlier login OTP
    Then the login should fail with "Incorrect OTP. Please try again."
    When I enter the login OTP I received
    Then I should be on "/organizer/kyc"

  Scenario: Sign in with mobile number and password
    Given I am on the organizer login page
    When I switch to password sign-in
    And I type the approved organizer's mobile number
    And I type "wrong-password" as my password
    And I click Proceed to sign in
    Then the login should fail with "Incorrect mobile number or password."
    When I type "demo1234" as my password
    And I click Proceed to sign in
    Then I should be on "/organizer"

  Scenario: Reset a forgotten password with an OTP
    Given I am on the organizer login page
    When I switch to password sign-in
    And I click "Forgot password?"
    Then I should see "To Reset your password enter your registered mobile number to get OTP"
    When I type the approved organizer's mobile number
    And I click Send OTP
    And I enter the login OTP I received
    And I set "newpass99" as the new password twice
    And I click "Submit"
    Then I should see a toast "Password Changed Successfully!"
    When I type the approved organizer's mobile number
    And I type "newpass99" as my password
    And I click Proceed to sign in
    Then I should be on "/organizer"

  Scenario: Pages of the portal need a signed-in organizer
    Given I am not signed in
    When I open "/organizer/events"
    Then I should be on "/organizer/login"
    When I open "/organizer/profile"
    Then I should be on "/organizer/login"

  Scenario: A signed-in organizer opening the login page goes straight to the dashboard
    Given I am logged in as the approved organizer
    When I open "/organizer/login"
    Then I should be on "/organizer"
