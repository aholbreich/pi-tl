@ledger-actions
Feature: Answer the selected board question
  As a developer browsing the board
  I want to preview and answer the selected question
  So that I can handle questions in any order without losing my place

  Background:
    Given the following tasks need answers:
      | id         | priority | question         |
      | task-login | high     | Use SSO?         |
      | task-audit | low      | Which log level? |

  Scenario: Moving down on a narrow board previews only the selected question
    When the developer moves down one task on the board at 32 columns
    Then the board previews only "Which log level?" with the "a answer" hint

  Scenario: Pressing "a" answers the selected question instead of the first one in the task summary
    When the developer selects the second task in the board list
    And the developer opens the inbox from the board and works through these questions:
      | question         | type          | key   |
      | Which log level? | Warnings only | Enter |
      | Use SSO?         |               | Esc   |
    Then the answer panel showed "Which log level?"
    And the task "task-audit" has exactly one answer "Warnings only"
    And the task "task-login" still awaits "Use SSO?"
    And the board selects "task-audit" as ready
    And the agent receives no request

  Scenario Outline: Cancelling an answer restores the same place on the board
    When the developer selects the second task in the <view> on the compact board showing all tasks
    And the developer opens the selected question with Alt+A and presses Esc
    Then the answer panel showed "Which log level?"
    And the board returns to the same <view> for "task-audit"
    And the task "task-audit" has no answer notes

    Examples:
      | view    |
      | list    |
      | details |
