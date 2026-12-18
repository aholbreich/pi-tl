@overlay-live-refresh
Feature: Task summary follows ledger changes
  As a developer sharing a task ledger with other tools
  I want the task summary to update when the ledger changes outside Pi
  So that I do not act on work someone else has already taken

  Scenario: Another program claims a ready task
    Given the task summary shows the ready task "task-login"
    When another program claims "task-login"
    Then the task summary automatically stops offering "task-login"
    And the footer status counts one active task
    And the editor keeps its default working message

  Scenario: A new question replaces the ready task without reopening the task summary
    Given the task summary shows the ready task "task-login"
    When another program asks "Which sign-in provider should we use?" on "task-login"
    Then the task summary automatically shows "Which sign-in provider should we use?" for "task-login"
    And the task summary offers Alt+A for "task-login"

  Scenario: The task summary shows the task this session works on
    Given the task summary shows the ready task "task-login"
    When this session's agent claims "task-login"
    Then the task summary automatically shows only "task-login" as this session's work
    And the editor shows "task-login" instead of the default working message

  Scenario: The task summary stops following the ledger after the session ends
    Given the task summary shows the ready task "task-login"
    And the session has ended
    When another program claims "task-login"
    Then the task summary stays hidden
