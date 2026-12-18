@kyc
Feature: KYC step 1 - Create profile
  A new organizer fills in business, contact and bank details. Proceed is always
  clickable: if anything is missing or wrong it highlights the fields, says what is
  missing and moves the cursor to the first one; when everything is valid it moves on.

  Background:
    Given I am a new organizer on the KYC form

  Scenario: Proceed on an empty form flags every missing field and jumps to the first
    Then the KYC stepper should show step 1 as current
    And the KYC help strip should be visible
    When I click Proceed on the KYC form
    Then I should see a toast "Please complete 13 highlighted fields."
    And the KYC fields below should be flagged
      | field                  | message                                           |
      | Organization name      | Enter the organization or individual name.        |
      | PAN                    | Enter the PAN card number.                        |
      | GST declaration        | Enter a GST number or accept the GST declaration. |
      | State                  | Select a state.                                   |
      | Address                | Enter the registered office address.              |
      | Contact name           | Enter the contact person name.                    |
      | Contact email          | Enter a valid email, then verify it.              |
      | Account holder name    | Enter the account holder name.                    |
      | Account type           | Select the account type.                          |
      | Bank name              | Select the bank.                                  |
      | Account number         | Enter the account number.                         |
      | Confirm account number | Re-enter the account number.                      |
      | IFSC                   | Enter the IFSC.                                   |
    And the cursor should be in the KYC Organization name
    And the KYC Contact mobile should not be flagged
    And I should be on "/organizer/kyc"

  Scenario: Fixing a flagged field clears its message
    When I click Proceed on the KYC form
    Then the KYC Organization name should be flagged with "Enter the organization or individual name."
    When I enter "Rangmanch Test Productions" as the KYC Organization name
    Then the KYC Organization name should not be flagged

  Scenario: PAN, GST and IFSC formats are checked and typed in capitals
    When I enter "abcde1234f" as the KYC PAN
    Then the KYC PAN should contain "ABCDE1234F"
    And the KYC PAN should not be flagged
    When I enter "ABCD1234" as the KYC PAN
    Then the KYC PAN should be flagged with "Enter a valid 10-character PAN."
    When I enter "12ABC" as the KYC GST number
    Then the KYC GST number should be flagged with "Enter a valid GSTIN, e.g. 12ABCDE1234F1Z5."
    And the GST declaration box should not be shown
    When I enter "12ABCDE1234F1X5" as the KYC GST number
    Then the KYC GST number should be flagged with "Enter a valid GSTIN, e.g. 12ABCDE1234F1Z5."
    When I enter "12ABCDE1234F1Z5" as the KYC GST number
    Then the KYC GST number should not be flagged
    When I clear the KYC GST number
    Then the GST declaration box should be shown
    When I enter "SBIX1234567" as the KYC IFSC
    Then the KYC IFSC should be flagged with "Enter a valid IFSC."
    When I enter "sbin0001234" as the KYC IFSC
    Then the KYC IFSC should contain "SBIN0001234"
    And the KYC IFSC should not be flagged

  Scenario: The confirmed account number must match
    When I enter "123456789012" as the KYC Account number
    And I enter "123456789099" as the KYC Confirm account number
    Then the KYC Confirm account number should be flagged with "Account numbers do not match."
    When I enter "123456789012" as the KYC Confirm account number
    Then the KYC Confirm account number should not be flagged

  Scenario: The GST declaration can only be accepted after reading it to the end
    When I open the GST declaration
    Then the GST declaration popup should be open
    And the GST declaration checkbox should be disabled
    And the Proceed button of the GST declaration should be disabled
    When I click Cancel on the GST declaration
    Then the GST declaration should not be accepted on the form
    When I tick the GST declaration box on the form
    Then the GST declaration popup should be open
    When I scroll the GST declaration to the end
    Then the GST declaration checkbox should be enabled
    When I tick the GST declaration checkbox
    And I click Proceed on the GST declaration
    Then the GST declaration should be accepted on the form
    And the KYC GST declaration should not be flagged
    And the KYC GST number field should not be shown
    When I untick the GST declaration on the form
    Then the KYC GST number field should be shown

  Scenario: The PAN field has no GSTIN hint and the GST number shows an example
    Then I should not see "PAN will be used to retrieve GSTIN"
    And the KYC GST number placeholder should be "E.G. 12ABCDE1234F1Z5"

  Scenario: The bank is picked from a list of Indian banks with no "Other" choice
    Then the KYC Bank name should be a drop-down
    And the KYC bank list should offer "State Bank of India, HDFC Bank, ICICI Bank, Punjab & Sind Bank, Jammu & Kashmir Bank, Citibank"
    And the KYC bank list should have 38 banks
    And the KYC bank list should not offer "Other"
    When I enter "Axis Bank" as the KYC Bank name
    Then the KYC Bank name should contain "Axis Bank"
    And the KYC Bank name should not be flagged

  Scenario: The contact email is verified with an OTP and then locked
    Then the Verify link should not be shown for the contact email
    And the KYC Contact mobile should show as verified
    And the KYC Contact mobile should be locked
    When I enter a new contact email
    And I click Verify next to the contact email
    And I enter a wrong email OTP
    Then the email verification should say "Incorrect OTP. Please try again."
    When I enter the email OTP I received
    Then the email verification popup should close
    And I should see a toast "Email verified"
    And the KYC Contact email should show as verified
    And the KYC Contact email should be locked

  Scenario: Only one field missing names it in the message
    Given I have filled in every KYC profile detail
    When I clear the KYC IFSC
    And I click Proceed on the KYC form
    Then I should see a toast "Enter the IFSC."
    And the KYC IFSC should be flagged with "Enter the IFSC."
    And the cursor should be in the KYC IFSC
    And the KYC IFSC should be scrolled into view
    And the KYC Bank name should not be flagged

  Scenario: Saved details are kept after a reload
    When I enter "Rangmanch Test Productions" as the KYC Organization name
    And I enter "ABCDE1234F" as the KYC PAN
    And I enter "Kolkata office" as the KYC Address
    And I click Save details on the KYC form
    Then I should see a toast "Details saved"
    When I reload the page
    Then the KYC Organization name should contain "Rangmanch Test Productions"
    And the KYC PAN should contain "ABCDE1234F"
    And the KYC Address should contain "Kolkata office"

  Scenario: A complete profile moves on to the documents step
    Given I have filled in every KYC profile detail
    When I click Proceed on the KYC form
    Then I should see "Upload PAN card (ABCDE1234F)"
    And the KYC stepper should show step 2 as current
    And the KYC help strip should be hidden
    When I click Back on the KYC form
    Then the KYC Organization name should contain "Rangmanch Test Productions"
    And the KYC Contact email should show as verified
