@overlay-status
Feature: Task ledger availability in the footer status
  As a developer using Pi
  I want the footer status to reflect the task ledger for my repository
  So that I can tell whether task data is available and readable

  Scenario: No task ledger is available
    Given no task ledger exists in the working directory or its parents
    When the task summary refreshes
    Then the footer status shows "tl: no ledger"
    And the task summary is hidden

  Scenario: The task ledger is empty
    Given an empty task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tl: 0r"
    And the task summary is hidden

  Scenario: The footer status includes work from a parent directory
    Given a parent directory task ledger contains one ready task
    When the task summary refreshes from its child directory
    Then the footer status shows one ready task
    And the task summary is visible

  Scenario: The task ledger is invalid
    Given an invalid task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tl: !"
    And the task summary identifies an invalid task ledger

  Scenario: The task ledger version is unsupported
    Given an unsupported task ledger exists in the working directory
    When the task summary refreshes
    Then the footer status shows "tl: !"
    And the task summary identifies an unsupported task ledger
