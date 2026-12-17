@organizer
Feature: Organizer profile
  The profile has three sections: Personal Details (address comes from the KYC),
  KYC Details (status, validity, documents, signed agreement) and Setting (password).

  Scenario: Personal details of a verified organizer
    Given I am logged in as the approved organizer
    When I open "Profile" from the side rail
    Then the profile KYC badge should say "KYC Verified"
    And I should see "Bengal Wave Studios"
    And the profile should show "Address" as "16 Feet Road"
    And the profile should show "State" as "West Bengal"
    And I should see "Active since"

  Scenario: Edit personal details
    Given I am logged in as the approved organizer
    When I open "Profile" from the side rail
    And I click "Edit"
    And I set "Live music and theatre in Kolkata." as the profile About
    And I click "Save Change"
    Then I should see a toast "Profile updated"
    And the profile should show "About" as "Live music and theatre in Kolkata."

  Scenario: KYC details show validity and masked numbers
    Given I am logged in as the approved organizer
    When I open "Profile" from the side rail
    And I open the "KYC Details" profile tab
    Then the profile KYC badge should say "KYC Verified"
    And the profile should show a "Approved on" date
    And the profile should show a "Valid until (11 months)" date
    And the profile should show "PAN number" as "BXX••••55A"
    And the profile should show "Account number" as "••••7890"
    And the profile should show "IFSC" as "HDFC0001234"
    And the profile should show "Bank" as "HDFC Bank · Current"

  Scenario: Set a password and use it to sign in
    Given I am logged in as the approved organizer
    When I open "Profile" from the side rail
    And I open the "Setting" profile tab
    And I enter "abc123" and "abc124" in the password fields
    Then I should see "Passwords do not match."
    And the "Save password" button should be disabled
    When I enter "abc123" in both password fields
    And I click "Save password"
    Then I should see a toast "Password updated"
    When I sign out from the side rail
    And I switch to password sign-in
    And I type the approved organizer's mobile number
    And I type "abc123" as my password
    And I click Proceed to sign in
    Then I should be on "/organizer"
