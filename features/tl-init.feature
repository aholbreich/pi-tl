@tl-init
Feature: Task ledger initialization
  As a developer starting to track work in a repository
  I want Pi to create the task ledger after I confirm it
  So that I can start tracking work in that repository

  @without-cli
  Scenario: The developer can initialize a task ledger with Pi alone
    Given a repository without a task ledger
    And the tl CLI is not installed
    When the developer confirms task ledger initialization
    Then a task ledger exists in the repository
    And the task summary is refreshed

  Scenario: Declining initialization leaves the repository unchanged
    Given a repository without a task ledger
    When the developer declines task ledger initialization
    Then no task ledger exists in the repository

  Scenario: A ledger in a parent directory is not initialized again
    Given a package directory inside a repository with a task ledger
    When the developer requests task ledger initialization
    Then the developer is told that a task ledger already exists
    And the developer is not asked to confirm initialization
    And no task ledger exists in the package directory

  Scenario: A failed initialization is reported
    Given a repository whose ledger path is taken by a file
    When the developer confirms task ledger initialization
    Then the developer is told that initialization failed
    And the task summary is not refreshed
