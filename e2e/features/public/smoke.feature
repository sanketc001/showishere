@smoke @public
Feature: Site is up
  The deployed site boots its in-browser backend and shows the main pages.

  Scenario: Home page loads
    Given I open the home page
    Then I should see "Recommended Shows"
    And the page should have no errors

  @mobile
  Scenario: Organizer login page fits a phone screen
    Given I open "/organizer/login"
    Then I should see "Send OTP"
    And the page should not scroll sideways

  Scenario: Approved organizer lands on the dashboard
    Given I am logged in as the approved organizer
    Then I should be on "/organizer"
    And I should see "My Events"
