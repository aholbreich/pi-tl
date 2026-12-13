@title-wrap
Feature: Task title wrapping on the board
  As a developer viewing the board
  I want long task titles to continue on the next line
  So that I can read the full title without opening the task details

  Background:
    Given the board is 80 columns wide

  Scenario: A short title stays on one line
    Given a task ledger has the ready task "task-docs" titled "Document the setup steps"
    When the developer opens the board
    Then the board lists "task-docs" as:
      """
      ▸ ○ task-docs ▲ Document the setup steps
      """

  Scenario: A long title continues below its first line
    Given a task ledger has the ready task "task-deps" with the title:
      """
      Show blocked prerequisites on the board so developers can see why a task waits before they start it
      """
    When the developer opens the board
    Then the board lists "task-deps" as:
      """
      ▸ ○ task-deps ▲ Show blocked prerequisites on the board so developers can
                      see why a task waits before they start it
      """

  Scenario: Wrapped titles do not reduce the number of listed tasks
    Given a task ledger has 10 ready tasks whose titles each take two lines
    When the developer opens the board
    Then the board lists 8 tasks with complete titles
    And the list scroll indicator reads "Showing 1-8 of 10"

  Scenario: Moving below the last listed task scrolls by one whole task
    Given a task ledger has 10 ready tasks whose titles each take two lines
    And the developer has opened the board
    When the developer moves the selection down 8 times
    Then the board lists the tasks from "task-02" to "task-09" with complete titles
    And the list scroll indicator reads "Showing 2-9 of 10"
