@ledger-actions
Feature: Handing a task to the agent for implementation
  As a developer choosing work for the agent
  I want Pi to claim the task before asking the agent to implement it
  So that two sessions do not start the same task

  Scenario: Implementing the top ready task claims it for this agent session
    Given the ready task "task-login" exists
    When the developer asks the agent to implement the top ready task
    Then the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the agent is asked to implement "task-login" that Pi already claimed
    And the task summary shows "task-login" as this session's work

  Scenario: A rejected claim does not start implementation
    Given the ready task "task-login" exists
    And another actor claims "task-login" after the task summary was shown
    When the developer asks the agent to implement the top ready task
    Then the developer is told that "task-login" is actively claimed by another actor
    And the agent receives no request

  Scenario: Implementing a task from the board claims it for this agent session
    Given the ready task "task-login" exists
    When the developer asks the agent to implement "task-login" from the board
    Then the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the agent is asked to implement "task-login" that Pi already claimed
