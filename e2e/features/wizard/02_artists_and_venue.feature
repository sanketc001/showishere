@wizard
Feature: Create event wizard – steps 2 and 3, Artist & Content and Date & Venue
  Artists are optional. New artists get a role from a fixed list and a bio of
  up to 200 characters. Hashtags are generated from the event's details and can be edited.
  The event can be a single date, or recurring daily or on custom dates (the "Custom" repeat) with several time slots.
  Shows: a single event is one show (start date + its time); a daily event is one show per
  time slot on the start date; a custom event is every date times its time slots. The duration
  is the end time minus the start time – the dates don't count. The venue takes an optional
  Google link, shows a map and can be reset.

  Background:
    Given I am logged in as the approved organizer

  Scenario: Artists are optional and hashtags are generated automatically
    Given I have a new event in the wizard at the "Artist & Content" step
    Then the hashtags should be generated automatically
    And one of the hashtags should be "#music"
    And one of the hashtags should be "#concerts"
    And the wizard should say "(optional)"
    And the wizard's next button should be enabled
    When I search for the artist "Anirban Sen" and add them
    Then the artist "Anirban Sen" should be in the line-up
    And the wizard's next button should be enabled
    When I clear every hashtag
    Then the wizard's next button should be disabled
    When I press Auto-generate for the hashtags
    Then hashtag box 1 should read "#music"
    When I type the hashtag "#my tag" in box 5
    Then hashtag box 5 should read "#mytag"
    When I remove the artist "Anirban Sen" from the line-up
    Then the wizard's next button should be enabled

  Scenario: Add a new artist with a role and a bio capped at 200 characters
    Given I have a new event in the wizard at the "Artist & Content" step
    When I open the add artist form
    Then the artist role list should include "Actor, Comedian, DJ, Singer, Speaker"
    When I fill the new artist "E2E Performer" as "Comedian" with a bio of 230 characters
    Then the artist bio should hold 200 characters and the counter read "200 / 200"
    When I save the new artist
    Then I should see a toast "Artist added"
    And the artist "E2E Performer" should be in the line-up
    When I open the artist's profile from the line-up
    Then the artist profile should show the role "Comedian"

  Scenario: An artist added by an organizer is kept in the artist database for other events
    Given I have a new event in the wizard at the "Artist & Content" step
    When I open the add artist form
    And I fill the new artist "E2E Database Artist" as "Singer" with a bio of 20 characters
    And I save the new artist
    Then I should see a toast "Artist added"
    When I start another new event and go to the artist step
    And I search for the artist "E2E Database Artist" and add them
    Then the artist "E2E Database Artist" should be in the line-up

  Scenario: Single date with duration, Google link, map and reset
    Given I have a new event in the wizard at the "Date & Venue" step
    Then the location map should be empty
    And the city list should offer "Kolkata, Darjeeling, Siliguri, Thiruvananthapuram, Yamunanagar"
    And the city list should be in alphabetical order
    When I set a single date 20 days from now from 21:00 to 20:00
    Then the wizard should say "End time must be after start time."
    When I set a single date 20 days from now from 18:00 to 20:30
    Then the duration should read "2 Hours 30 Minutes"
    And the wizard should say "1 show will be created"
    When I fill the venue details
    Then the location map should be shown
    When I enter the Google link "maps.google.com/xyz"
    Then the wizard should say "Enter a full link starting with https://"
    And the wizard's next button should be disabled
    When I enter the Google link "https://maps.app.goo.gl/e2e"
    Then the wizard should not say "Enter a full link starting with https://"
    And the wizard's next button should be enabled
    When I reset the location
    Then the venue fields should be empty
    And the location map should be empty
    And the wizard's next button should be disabled

  Scenario: A single event over several days is one show; only the times make the duration
    Given I have a new event in the wizard at the "Date & Venue" step
    When I set a single event from 20 to 22 days from now, 16:00 to 19:00
    Then the duration should read "3 Hours 0 Minutes"
    And the wizard should say "1 show will be created"
    And the shows should all be on the date 20 days from now
    And the wizard should say "the dates don't add to it"
    When I set a single event from 20 to 22 days from now, 16:00 to 15:00
    Then the wizard should say "End time must be after start time."
    And the wizard's next button should be disabled
    When I set a single event from 20 to 22 days from now, 16:00 to 19:00
    And I fill the venue details
    And I continue to the next wizard step
    Then the wizard should be on the "Seat Map & Ticket" step

  Scenario: Recurring daily and custom schedules
    Given I have a new event in the wizard at the "Date & Venue" step
    When I choose the schedule "Recurring event"
    Then I should see "Custom"
    And I should not see "Weekly"
    When I choose the repeat "Daily"
    And I set a daily run from 10 to 12 days from now
    And I set time slot 1 from 10:00 to 12:00
    And I add another time slot
    And I set time slot 2 from 15:00 to 17:00
    Then the wizard should say "2 shows will be created"
    And the shows should all be on the date 10 days from now
    And the duration should read "2 Hours 0 Minutes"
    When I set time slot 2 from 15:00 to 14:00
    Then the wizard should say "End time must be after start time."
    When I choose the repeat "Custom"
    Then the wizard should say "Pick up to 7 dates from the first date onwards"
    When I set weekly date 1 to 10 days from now
    And I set time slot 1 from 10:00 to 12:00
    And I add another date
    And I set weekly date 2 to 20 days from now
    Then the wizard should say "Only the 7 days from the first date can be added."
    When I set weekly date 2 to 13 days from now
    And I set time slot 2 from 18:00 to 19:00
    Then the wizard should not say "Only the 7 days from the first date can be added."
    And the wizard should say "2 shows will be created"
