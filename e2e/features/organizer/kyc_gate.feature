@organizer
Feature: KYC decides what a new organizer can do
  Without a submitted KYC the organizer cannot open the profile or create events.
  While the KYC is being reviewed they can create one event. Once verified there is no limit.

  Scenario: Skipping the KYC leaves event creation inactive
    Given I am logged in as a new organizer
    Then I should be on "/organizer/kyc"
    When I click "Skip for now"
    Then I should be on "/organizer"
    And the KYC notice should say "Complete your KYC to publish events and receive payouts."
    And the CREATE NEW EVENT action should be inactive
    And the CREATE NEW EVENT action should explain "Complete your KYC to create events."
    When I open "My Events" from the dashboard menu
    Then the CREATE NEW EVENT action should be inactive
    When I open "Profile" from the side rail
    Then I should be on "/organizer/kyc"

  Scenario: After submitting the KYC the organizer lands on the profile and sees the details
    Given I am a new organizer who has submitted the KYC
    When I open the "KYC Details" profile tab
    Then the profile KYC badge should say "KYC In progress"
    And the profile should show a "Submitted on" date
    And the profile should show "Organisation / Individual name" as "Rangmanch Test Productions"
    And the profile should show "Contact person" as "Anita Sen"
    And I should see "PAN card"
    And I should see "Cancelled cheque / passbook"
    And I should see "Signed agreement (PDF)"
    And I should see "from IP"
    When I sign out from the side rail
    And I log in again with the same mobile number
    Then I should be on "/organizer/profile"
    When I open "/organizer/kyc"
    Then I should be on "/organizer/profile"

  Scenario: While the KYC is under review only one event can be created
    Given I am a new organizer who has submitted the KYC
    When I open "My Events" from the dashboard menu
    Then the CREATE NEW EVENT action should be active
    When I click CREATE NEW EVENT
    Then I should be on "/organizer/events/new"
    When I save a minimal draft event in the wizard
    And I open "My Events" from the dashboard menu
    Then I should see "KYC Pending Test Night"
    And the CREATE NEW EVENT action should be inactive
    And the CREATE NEW EVENT action should explain "While your KYC is being verified you can create only one event."
    When I open "Overview" from the dashboard menu
    Then the CREATE NEW EVENT action should be inactive
