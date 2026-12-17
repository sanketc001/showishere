@kyc @mobile
Feature: KYC on a phone
  On a phone the KYC form shows one step at a time with the header and the
  Proceed/Back buttons fixed; the blue help strip shows on step 1 and hides on scroll.

  Scenario: One step at a time with fixed header and footer
    Given I am a new organizer on the KYC form
    Then the KYC stepper should show only "Create profile"
    And the KYC help strip should be visible
    When I scroll down the KYC form
    Then the KYC help strip should be hidden
    And the KYC header should stay at the top
    And the KYC footer buttons should stay on screen
    When I scroll back to the top of the KYC form
    Then the KYC help strip should be visible
    And the page should not scroll sideways

  Scenario: Next steps replace the previous one on a phone
    Given I am a new organizer on the KYC form
    And I have completed the KYC profile step
    Then the KYC stepper should show only "Upload document"
    And the KYC help strip should be hidden
    And the KYC footer buttons should stay on screen
    Given I have uploaded both KYC documents
    Then the KYC stepper should show only "Sign Agreement"
    And the page should not scroll sideways
