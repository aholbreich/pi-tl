@agent-tools
Feature: Task details after a claim
  Scenario: A task note remains visible after the agent claims the task
    Given the ledger contains the ready task "task-login" with a note "Use the SSO provider"
    When the agent claims "task-login"
    And the agent reads "task-login" including its history
    Then the agent sees the note "Use the SSO provider"
    And the agent sees the "created" event of "task-login"
