@organizer
Feature: Organizer portal
  The portal keeps its header and footer fixed. The blue side rail opens the dashboard,
  the organizer's own tickets and favourites, the profile and signs out; the side menu
  opens Overview, My Events, Paycheque and Report.

  Scenario: Dashboard overview shows sales, wallet and calendar
    Given I am logged in as the approved organizer
    Then I should be on "/organizer"
    And I should see "Add Event"
    And I should see "Total Tickets"
    And I should see "Tickets Sold"
    And I should see "Total Revenue"
    And I should see "Ticket Sales Analytics"
    And I should see "Your Wallet"
    And I should see "Calendar"
    And the CREATE NEW EVENT action should be active
    And the portal header and footer should stay in place when I scroll

  Scenario: Side rail opens my tickets, favourites, profile and the dashboard
    Given I am logged in as the approved organizer
    Then the side rail should have "Dashboard"
    When I open "My tickets" from the side rail
    Then I should be on "/organizer/my-tickets"
    And the page title should be "My tickets"
    When I open "My favorites" from the side rail
    Then I should be on "/organizer/favorites"
    And the page title should be "My Favorites"
    When I open "Profile" from the side rail
    Then I should be on "/organizer/profile"
    And I should see "Personal Details"
    When I open "Dashboard" from the side rail
    Then I should be on "/organizer"
    And the portal header and footer should stay in place when I scroll

  Scenario: Side menu opens My Events, Paycheque and Report
    Given I am logged in as the approved organizer
    When I open "My Events" from the dashboard menu
    Then I should be on "/organizer/events"
    And I should see "CREATE NEW EVENT"
    When I open "Paycheque" from the dashboard menu
    Then I should be on "/organizer/paycheque"
    And I should see "Transaction List"
    When I open "Report" from the dashboard menu
    Then I should be on "/organizer/report"
    When I open "Overview" from the dashboard menu
    Then I should be on "/organizer"

  Scenario: Sign out from the side rail
    Given I am logged in as the approved organizer
    When I sign out from the side rail
    Then I should be on "/organizer/login"
    When I open "/organizer"
    Then I should be on "/organizer/login"

  Scenario: Account menu in the header
    Given I am logged in as the approved organizer
    When I open the account menu
    Then I should see "Visit website"
    When I click "Profile"
    Then I should be on "/organizer/profile"
    When I open the account menu
    And I click "Sign out"
    Then I should be on "/organizer/login"

  @mobile
  Scenario: On a phone the menu opens as a drawer
    Given I am logged in as the approved organizer
    When I open the portal menu
    Then the side rail should have "My tickets"
    When I open "My Events" from the dashboard menu
    Then I should be on "/organizer/events"
    And the page should not scroll sideways

  Scenario: Approved organizers can create events
    Given I am logged in as the approved organizer
    When I click CREATE NEW EVENT
    Then I should be on "/organizer/events/new"
    And I should see "Event Details"
