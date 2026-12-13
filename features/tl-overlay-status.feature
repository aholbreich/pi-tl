@overlay-status
Feature: Task Ledger footer status states
  As a developer using the coding agent
  I want the footer status to reflect the discovered task ledger
  So that I can tell at a glance whether task data is available and readable

  Scenario: No task ledger is available
    Given no task ledger exists in the working directory or its parents
    When the task summary refreshes
    Then the footer status shows "tl: no ledger" in "dim" color
    And the task summary is hidden

  Scenario: The discovered task ledger has no ready tasks
    Given an empty task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tl: 0r" in "dim" color
    And the task summary is hidden

  Scenario: A task ledger in a parent directory is discovered
    Given a parent directory task ledger contains one ready task
    When the task summary refreshes from its child directory
    Then the footer status shows one ready task
    And the task summary is visible

  Scenario: Task data is read without an installed CLI
    Given a task ledger contains one ready task
    And the tl CLI is not installed
    When the task summary refreshes
    Then the footer status shows one ready task
    And the task summary does not invoke the tl CLI

  Scenario: The task ledger is invalid
    Given an invalid task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tl: !" in "error" color
    And the task summary identifies an invalid task ledger

  Scenario: The task ledger version is unsupported
    Given an unsupported task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tl: !" in "error" color
    And the task summary identifies an unsupported task ledger
