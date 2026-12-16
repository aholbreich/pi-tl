@overlay-status
Feature: Task ledger availability in the footer status
  As a developer using Pi
  I want the footer status to reflect the task ledger for my repository
  So that I can tell whether task data is available and readable

  Scenario: No task ledger is available
    Given no task ledger exists in the working directory or its parents
    When the task summary refreshes
    Then the footer status shows "tasks: no ledger" followed by the new task hint
    And the task summary is hidden

  Scenario: The task ledger is empty
    Given an empty task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tasks: none" followed by the ledger and new task hints
    And the task summary is hidden

  Scenario: The footer status includes work from a parent directory
    Given a parent directory task ledger contains one ready task
    When the task summary refreshes from its child directory
    Then the footer status shows one ready task
    And the task summary is visible

  Scenario: The footer status leads with ready work and shows overall progress
    Given a task ledger with a done task, a ready task, a task waiting on it and a cancelled task
    When the task summary refreshes
    Then the footer status shows "tasks: 1 ready ◌1 · 1/3 done" followed by the ledger and new task hints

  Scenario: The footer status celebrates a finished ledger
    Given a task ledger where every task is done
    When the task summary refreshes
    Then the footer status shows "tasks: ✓ 2/2 done" followed by the ledger and new task hints

  Scenario: The footer status hints how to open the ledger and create a task
    Given a parent directory task ledger contains one ready task
    When the task summary refreshes from its child directory
    Then the footer status ends with the ledger and new task hints

  Scenario: The task ledger is invalid
    Given an invalid task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tasks: !"
    And the task summary identifies an invalid task ledger

  Scenario: The task ledger version is unsupported
    Given an unsupported task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tasks: !"
    And the task summary identifies an unsupported task ledger
