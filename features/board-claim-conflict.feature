@ledger-actions
Feature: Board claim conflicts
  Scenario: Implementation from the board respects another session's claim
    Given the task "task-login" is claimed by "pi:another-session"
    When the developer asks the agent to implement "task-login" from the board
    Then the developer is told that "task-login" is actively claimed by another actor
    And the agent receives no request
