@ledger-onboarding
Feature: Ledger onboarding
  As a developer starting to track work in a repository
  I want Pi to create the task ledger after I confirm it
  So that I can start tracking work in that repository

  @without-cli
  Scenario: The developer can initialize a task ledger with Pi alone
    Given a repository without a task ledger
    And the tl CLI is not installed
    When the developer presses Alt+L and confirms task ledger initialization
    Then a task ledger exists in the repository
    And the task summary is refreshed
    And the empty board offers task capture

  Scenario: The developer starts capturing tasks from the empty board
    Given a repository with an empty task ledger
    When the developer creates "Fix login" from the board with n
    Then the board selects the new task "Fix login"
    And no model is called

  Scenario: The developer creates a task with Alt+N without opening the board
    Given a repository with an empty task ledger
    When the developer creates "Fix login" with Alt+N
    Then the ledger contains "Fix login"
    And no board is opened

  Scenario: Alt+N offers to initialize a missing task ledger first
    Given a repository without a task ledger
    When the developer creates "Fix login" with Alt+N and confirms task ledger initialization
    Then a task ledger exists in the repository
    And the ledger contains "Fix login"

  Scenario: The developer approves only part of a suggested task list
    Given a repository with an empty task ledger
    When the developer requests suggestions for "Fix login and update documentation"
    And the developer approves only the first suggestion
    Then the board selects the new task "Fix login"
    And the ledger does not contain "Update documentation"

  Scenario: The developer accepts the startup invitation
    Given a repository without a task ledger
    When the developer accepts the task ledger invitation at startup
    Then a task ledger exists in the repository

  Scenario: Declining initialization leaves the repository unchanged
    Given a repository without a task ledger
    When the developer declines task ledger initialization
    Then no task ledger exists in the repository

  Scenario: A ledger in a parent directory is not initialized again
    Given a package directory inside a repository with a task ledger
    When the developer opens the board from the package directory
    Then the empty board offers task capture
    And the developer is not asked to confirm initialization
    And no task ledger exists in the package directory

  Scenario: A failed initialization is reported
    Given a repository whose ledger path is taken by a file
    When the developer confirms task ledger initialization
    Then the developer is told that initialization failed
    And the task summary is not refreshed
