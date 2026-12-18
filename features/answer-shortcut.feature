@ledger-actions
Feature: Answer shortcut
  As a developer drafting a message in Pi
  I want to answer a pending question without opening the board
  So that I can return to my draft

  Scenario: Alt+A answers the first question in task summary order
    Given the following tasks need answers:
      | id          | priority | question         |
      | task-audit  | low      | Which log level? |
      | task-login  | high     | Which provider?  |
    And the developer is drafting "Review the login flow" in Pi
    When the developer opens the inbox from the editor and works through these questions:
      | question         | type         | key   |
      | Which provider?  | Use Keycloak | Enter |
      | Which log level? |              | Esc   |
    Then the task "task-login" has the note "Use Keycloak" by "human"
    And the task summary offers the answer shortcut for "task-audit"
    And the footer status counts one pending question
    And the developer returns to the draft "Review the login flow"
    And the agent receives no request

  Scenario: The developer reviews the task description and notes while answering
    Given the task "task-login" is waiting for the answer to "Which provider?"
    And the task "task-login" has a supporting note "Staging uses Keycloak"
    And the developer is drafting "Review the login flow" in Pi
    When the developer uses Alt+A and reveals the task context with Tab while answering "Use Keycloak"
    Then the answer panel showed "Which provider?"
    And the answer panel showed "task-login full details"
    And the answer panel showed "Staging uses Keycloak"
    And the task "task-login" has the note "Use Keycloak" by "human"
    And the developer returns to the draft "Review the login flow"

  Scenario: Esc returns to the draft when the task summary is hidden
    Given the task "task-login" is waiting for the answer to "Which provider?"
    And the developer is drafting "Review the login flow" in Pi
    And the developer hides the task summary
    When the developer opens the question with Alt+A and presses Esc
    Then the answer panel showed "Which provider?"
    And the task "task-login" still awaits "Which provider?"
    And the task "task-login" has no answer notes
    And the task summary remains hidden
    And the agent receives no request
    And the developer returns to the draft "Review the login flow"
