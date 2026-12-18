@kyc
Feature: KYC step 3 - Sign the agreement and submit
  The agreement is filled in with the organizer's details. They must read it to the end,
  sign it by drawing or uploading a signature (stamped with date, time and IP address),
  review the signed agreement and submit. Admin then reviews the KYC.

  Background:
    Given I am a new organizer on the KYC form
    And I have completed the KYC profile step
    And I have uploaded both KYC documents

  Scenario: The agreement is made out to the organizer and must be read before signing
    Then the agreement should show my organization details
    And the agreement should mention "AGREEMENT"
    And I should be asked to scroll to the end before signing
    When I click Sign Agreement on the KYC form
    Then I should see a toast "Scroll to the end of the agreement and create your signature first."
    When I scroll the agreement to the end
    Then I should be able to create my signature

  Scenario: Draw a signature, then delete it
    When I scroll the agreement to the end
    And I click Create your signature
    Then the signature pad should show my name and today's date
    And the Submit Signature button should be disabled
    When I draw my signature
    And I click Submit Signature
    Then I should see a toast "Signature added"
    And my signature should appear on the agreement
    And the agreement should show when and from where it was signed
    When I click Delete Signature
    Then the agreement should not be signed

  Scenario: Sign by uploading an image of the signature
    When I scroll the agreement to the end
    And I click Create your signature
    And I switch the signature pad to Upload
    And I choose a signature image
    And I click Submit Signature
    Then my signature should appear on the agreement

  Scenario: Review the signed agreement and submit the KYC
    Given I have signed the agreement
    When I click Sign Agreement on the KYC form
    Then the signed agreement should open for review
    And the signed agreement review should be wide
    When I go back from the review
    And I click Sign Agreement on the KYC form
    And I submit the KYC from the review
    Then the KYC submitted popup should be shown
    And I should see "Once your KYC is verified at our end, you will receive an email notification."
    When I click "Go to profile"
    Then I should be on "/organizer/profile"
    And the profile KYC badge should say "KYC In progress"
    And the KYC in progress banner should be shown
    And the KYC notice should say "Your KYC verification is in progress."
    When I open the "KYC Details" profile tab
    And I open the "PAN card" document on my profile
    Then the document preview should show a PDF
    When I close the document preview
    And I open the "Cancelled cheque / passbook" document on my profile
    Then the document preview should show the image
