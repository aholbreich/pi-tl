Feature: Exploring the selected board task's dependencies
  As a developer choosing work from the board
  I want to follow a task's prerequisites and the work that needs it
  So that I can see what finishing that task would unblock

  Background:
    Given the task ledger contains these tasks:
      | id           | status | depends-on   |
      | task-keys    | done   |              |
      | task-login   | open   | task-keys    |
      | task-signup  | open   | task-login   |
      | task-welcome | open   | task-signup  |
    And the developer has selected "task-login" in the focused board list

  Scenario: The view shows direct relationships even when a prerequisite is done
    When the developer opens the dependency view
    Then the view is centered on "task-login"
    And "Depends on" lists only "task-keys" as done above it
    And "Needed by" lists only "task-signup" as open below it

  Scenario: Following a neighbor reveals the next link
    Given the dependency view is centered on "task-login"
    When the developer follows "task-signup"
    Then the view is centered on "task-signup"
    And "Depends on" lists only "task-login" as open above it
    And "Needed by" lists only "task-welcome" as open below it

  Scenario: Leaving the dependency view restores the starting point
    Given the developer has followed "task-signup" from "task-login"
    When the developer returns to the board list
    Then the focused board list has "task-login" selected at its original scroll position
