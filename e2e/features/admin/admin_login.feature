@admin
Feature: Admin sign-in
  The Django admin runs inside the site (in the browser on GitHub Pages) at /admin/.
  Only staff accounts can sign in; the admin manages organizers, events, KYC and requests.

  Scenario: Wrong password is refused and the right one signs in
    Given I open the admin site
    Then the admin sign-in form should be shown
    And the admin shell should show the admin badge and a link back to the site
    When I sign in to the admin as "admin" with password "not-the-password"
    Then the admin page should show "Please enter the correct username and password"
    When I sign in to the admin with the admin account
    Then the admin page should show "Manage events, bookings, artists & organizers"
    And the admin page should show "Organizers"
    And the admin page should show "Events"
    And the admin page should show "Cancellation requests"

  Scenario: Admin lists open and can be searched
    Given I am signed in to the admin
    When I open the admin "Organizers" list
    Then the admin list should have a row "Bengal Wave Studios" showing "Approved"
    When I open the admin "Events" list
    And I search the admin list for "Marketing Workshop"
    Then the admin list should have a row "Marketing Workshop #3" showing "Pending"
    When I open the admin "Event types" list
    Then the admin page should show "Concerts"
    When I open the admin "Guide questions" list
    Then the admin page should show "parking"
    When I open the admin "Form questions" list
    Then the admin page should show "Text box"

  # Bug: the logout form posts to /admin/logout/ but the shell keeps the address at /admin/,
  # so the "Log in again" link (also /admin/) is treated as the same page and nothing happens.
  @known_bug
  Scenario: Signing out of the admin returns to the sign-in form
    Given I am signed in to the admin
    When I sign out of the admin
    Then the admin page should show "Logged out"
    When I click the admin link "Log in again"
    Then the admin sign-in form should be shown
