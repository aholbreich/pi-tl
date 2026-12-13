@tl-board
Feature: Task details on the board
  As a developer browsing the board
  I want to read the full details of the selected task
  So that I can understand a task before asking the agent to work on it

  Scenario: The details of a waiting task name its prerequisites
    Given a task ledger has the following tasks:
      | id             | title       | status | priority | depends-on |
      | task-fetch     | Fetch feeds | open   | high     |            |
      | task-subscribe | Add sources | open   | high     | task-fetch |
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-subscribe"
    Then the details show "Depends On:"
    And the details show "task-fetch"

  Scenario: Long details show their first 18 lines
    Given a task ledger has the ready task "task-release" with a 40-step checklist
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-release"
    Then the details show "Step 7 of the release checklist"
    And the details do not show "Step 8 of the release checklist"
    And the details scroll indicator reads "Showing 1-18 of 55 lines"

  Scenario: Scrolling down reveals the next line of long details
    Given a task ledger has the ready task "task-release" with a 40-step checklist
    And the developer has opened the details of task "task-release"
    When the developer scrolls the details down one line
    Then the details show "Step 8 of the release checklist"
    And the details scroll indicator reads "Showing 2-19 of 55 lines"

  Scenario: Short details need no scrolling
    Given a task ledger has the ready task "task-keys" described as "Rotate the signing key"
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-keys"
    Then the details show "Rotate the signing key"
    And the details show no scroll indicator

  Scenario: Leaving the details returns to the task list
    Given a task ledger has the ready task "task-keys" described as "Rotate the signing key"
    And the developer has opened the details of task "task-keys"
    When the developer leaves the details
    Then the board displays the task "task-keys" under section "Ready"
    And the board stays open
    And the board does not show "Rotate the signing key"
