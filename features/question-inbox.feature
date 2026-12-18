@ledger-actions
Feature: Pending question inbox
  As a developer with several pending questions
  I want to move between questions without losing my draft answers
  So that I can answer them in any order before returning to my work

  Background:
    Given the following tasks need answers:
      | id           | priority | question         |
      | task-audit   | low      | Which log level? |
      | task-release | high     | Ship today?      |
      | task-login   | high     | Which provider?  |

  Scenario: Saving advances in task summary order and restores the next draft
    Given the developer is drafting "Review the rollout" in Pi
    When the developer opens the inbox from the editor and works through these questions:
      | question         | draft    | type     | key   |
      | Which provider?  |          | Keycloak | F4    |
      | Ship today?      |          | Tomorrow | F3    |
      | Which provider?  | Keycloak |          | Enter |
      | Ship today?      | Tomorrow |          | Enter |
      | Which log level? |          | Warnings | Enter |
    Then the task "task-login" has exactly one answer "Keycloak"
    And the task "task-release" has exactly one answer "Tomorrow"
    And the task "task-audit" has exactly one answer "Warnings"
    And the developer returns to the draft "Review the rollout"
    And the agent receives no request

  Scenario: A question answered elsewhere is skipped when saving from the board
    Given the developer selects the second task in the board list
    When the developer opens the inbox from the board and works through these questions:
      | question        | answered elsewhere | type     | key   |
      | Ship today?     | task-audit         | Tomorrow | Enter |
      | Which provider? |                    | Keycloak | Enter |
    Then the task "task-release" has exactly one answer "Tomorrow"
    And the task "task-login" has exactly one answer "Keycloak"
    And the board selects "task-release" as ready

  Scenario: Leaving after navigation restores the original board details
    Given the developer selects the second task in the details on the compact board showing all tasks
    When the developer opens the inbox from the board and works through these questions:
      | question         | type     | key |
      | Ship today?      | Tomorrow | F4  |
      | Which log level? | Warnings | Esc |
    Then the board returns to the same details for "task-release"
    And the task "task-release" has no answer notes
    And the task "task-audit" has no answer notes

  Scenario Outline: Resume applies to the displayed question rather than the original one
    Given the developer is drafting "Review the rollout" in Pi
    And the developer selects the second task in the board list
    When the developer opens the inbox from the <origin> and works through these questions:
      | question         | type     | key        |
      | <first>          | Draft    | <key>      |
      | Which log level? | Warnings | Ctrl+Enter |
    Then the agent is asked to read the history and latest answer before continuing "task-audit"
    And the task "task-audit" has exactly one answer "Warnings"
    And the task "task-login" has no answer notes
    And the task "task-release" has no answer notes

    Examples:
      | origin | first           | key |
      | editor | Which provider? | F3  |
      | board  | Ship today?     | F4  |
