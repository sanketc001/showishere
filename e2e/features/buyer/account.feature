@buyer
Feature: Buyer account
  Buyers sign in with a mobile OTP or email OTP and find their orders, wishlist and
  profile under My Account.

  Scenario: Signing in with a mobile number
    Given I open the home page
    When I click Sign in in the header
    Then the sign-in window should be open
    And I should see "Get In"
    And I should see "Continue with Google"
    When I enter the mobile number "9000000001" in the sign-in window
    And I click "Continue"
    Then I should see "Enter the 6-digit code"
    And I should see "Sent to +91 9000000001"
    And I should see "Resend in"
    When I enter the OTP shown in the demo message
    Then the sign-in window should be closed
    And I should see a toast "Welcome back, Demo!"
    And I should see "Hi, Demo"

  Scenario: Signing in with email
    Given I open the home page
    When I click Sign in in the header
    And I click "Continue with Email"
    And I enter the email "guest@showishere.com" in the sign-in window
    And I click "Send OTP"
    And I enter the OTP shown in the demo message
    Then the sign-in window should be closed
    And I should see "Hi, Demo"

  Scenario: A wrong OTP is rejected
    Given I open the home page
    When I click Sign in in the header
    And I enter the mobile number "9000000001" in the sign-in window
    And I click "Continue"
    And I enter the wrong OTP "000000"
    Then I should see "Incorrect OTP. Please try again."
    And I should see "Enter the 6-digit code"

  Scenario: A new mobile number creates an account
    Given I open the home page
    When I click Sign in in the header
    And I enter a new mobile number in the sign-in window
    And I click "Continue"
    And I enter the OTP shown in the demo message
    Then I should see a toast "Welcome to ShowIsHere!"
    When I open "/account/orders"
    Then I should see "No bookings yet"
    When I open "/account/wishlist"
    Then I should see "Your wishlist is empty"

  Scenario: Orders show the buyer's bookings with their e-receipt
    Given I am signed in as the demo buyer
    When I open the user menu
    And I click "Your Orders"
    Then I should be on "/account/orders"
    And I should see "Booking ID:"
    And I should see "Download Ticket"
    And I should see "Contact Organizer"
    When I click "View E-Receipt"
    Then I should see "E- Receipt"
    And I should see "Amount Paid"
    And I should see a ticket QR code

  Scenario: Wishlist add and remove
    Given I am signed in as the demo buyer
    And I open the event page "ekla-cholo-a-monodrama"
    And the event is not in my wishlist
    Then the wishlist heart should be "empty"
    When I click the heart on the event page
    Then I should see a toast "Added to your wishlist"
    And the wishlist heart should be "filled"
    When I open "/account/wishlist"
    Then I should see the event card "Ekla Cholo – A Monodrama"
    When I open the event page "ekla-cholo-a-monodrama"
    And I click the heart on the event page
    Then I should see a toast "Removed from your wishlist"
    When I open "/account/wishlist"
    Then I should not see the event card "Ekla Cholo – A Monodrama"

  Scenario: Editing the profile
    Given I am signed in as the demo buyer
    When I open "/account"
    Then I should see "My Account"
    And I should see "Demo Guest"
    When I click "Edit"
    And I fill "Name" with "Demo Guest Updated"
    And I fill "City" with "Howrah"
    And I fill "Pin" with "711101"
    And I click "Save Change"
    Then I should see a toast "Profile updated"
    And I should see "Demo Guest Updated"
    And I should see "Howrah"

  Scenario: Signing out
    Given I am signed in as the demo buyer
    When I open "/account"
    And I click Sign Out in the account menu
    Then I should be on "/"
    And I should see "Sign in"
    When I open "/account"
    Then I should see "Sign in to view your profile, tickets and wishlist."
