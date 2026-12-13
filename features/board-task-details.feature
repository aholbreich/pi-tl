@tl-board
Feature: Task details on the board
  As a developer browsing the board
  I want to read the full details of the selected task
  So that I can understand a task before asking the agent to work on it

  Scenario: Task facts fit above the description
    Given a task ledger has the ready task "task-release" with 3 prerequisites and 6 references
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-release"
    Then the details show at most 4 lines before the description

  Scenario: The details mark which prerequisites are done
    Given a task ledger has the following tasks:
      | id             | title         | status | priority | depends-on            |
      | task-fetch     | Fetch feeds   | done   | high     |                       |
      | task-parse     | Parse entries | open   | high     |                       |
      | task-subscribe | Add sources   | open   | high     | task-fetch,task-parse |
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-subscribe"
    Then the details show "✓ task-fetch"
    And the details show "● task-parse"

  Scenario: A pending question stands out above the description
    Given a task ledger has the task "task-login" waiting for the answer to "Which SSO provider?"
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-login"
    Then the details show the question "Which SSO provider?" above the description
    And the details offer to answer the question

  Scenario: Long details show their first 18 lines
    Given a task ledger has the ready task "task-release" with a 40-step checklist
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-release"
    Then the details show "Step 14 of the release checklist"
    And the details do not show "Step 15 of the release checklist"
    And the details scroll indicator reads "Showing 1-18 of 48 lines"

  Scenario: Scrolling down reveals the next line of long details
    Given a task ledger has the ready task "task-release" with a 40-step checklist
    And the developer has opened the details of task "task-release"
    When the developer scrolls the details down one line
    Then the details show "Step 15 of the release checklist"
    And the details scroll indicator reads "Showing 2-19 of 48 lines"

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
