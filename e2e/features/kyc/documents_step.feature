@kyc
Feature: KYC step 2 - Upload documents
  The organizer uploads the PAN card and a cancelled cheque (or passbook front page)
  as .jpg or .pdf files of at most 2 MB.

  Background:
    Given I am a new organizer on the KYC form
    And I have completed the KYC profile step

  Scenario: Proceed without documents says which upload is missing
    When I click Proceed on the KYC form
    Then I should see a toast "Upload your PAN card to continue."
    And I should see "Upload PAN card"
    When I upload a small PDF as the PAN card
    And I click Proceed on the KYC form
    Then I should see a toast "Upload a cancelled cheque or passbook page to continue."
    And I should see "Upload Cancelled cheque / passbook front page"

  Scenario: Wrong file types and files over 2 MB are refused
    Then I should see "Upload a clear image in .jpg or .pdf format only."
    And I should see "File size should not be greater than 2mb."
    When I upload a PNG image as the PAN card
    Then the PAN card upload should show "Upload a .jpg or .pdf file only."
    When I upload a text file as the PAN card
    Then the PAN card upload should show "Upload a .jpg or .pdf file only."
    When I upload a 3 MB PDF as the PAN card
    Then the PAN card upload should show "File size should not be greater than 2 MB."
    And the PAN card upload should be empty

  Scenario: Upload, view and remove documents
    When I upload a small PDF as the PAN card
    Then the PAN card upload should show "Uploaded"
    And the PAN card upload should show "pan-card.pdf"
    And the PAN card upload should have a View link
    When I click View on the PAN card upload
    Then the document preview should show a PDF
    When I close the document preview
    And I upload a small JPG as the Cancelled cheque
    Then the Cancelled cheque upload should show "Uploaded"
    And the Cancelled cheque upload should have a View link
    When I click View on the Cancelled cheque upload
    Then the document preview should show the image
    When I close the document preview
    When I remove the uploaded PAN card
    Then the PAN card upload should be empty
    When I upload a small PDF as the PAN card
    And I click Proceed on the KYC form
    Then I should see "Create your signature"
    And the KYC stepper should show step 3 as current

  Scenario: Uploaded documents are kept when going back and forth
    When I upload a small PDF as the PAN card
    And I upload a small JPG as the Cancelled cheque
    And I click Back on the KYC form
    Then the KYC Organization name should contain "Rangmanch Test Productions"
    When I click Proceed on the KYC form
    Then the PAN card upload should show "Uploaded"
    And the Cancelled cheque upload should show "Uploaded"
