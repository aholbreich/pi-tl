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

  Scenario: Long details show the first lines of the description
    Given a task ledger has the ready task "task-release" with a 40-step checklist
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-release"
    Then the details show "Step 14 of the release checklist"
    And the details do not show "Step 15 of the release checklist"
    And the details scroll indicator reads "body 1-16/42"

  Scenario: Scrolling down reveals the next line of long details
    Given a task ledger has the ready task "task-release" with a 40-step checklist
    And the developer has opened the details of task "task-release"
    When the developer scrolls the details down one line
    Then the details show "Step 15 of the release checklist"
    And the details scroll indicator reads "body 2-17/42"

  Scenario: The task facts stay visible while the description scrolls
    Given a task ledger has the ready task "task-release" with a 40-step checklist
    And the developer has opened the details of task "task-release"
    When the developer scrolls the details down 5 lines
    Then the details show "OPEN"
    And the details do not show "Step 1 of the release checklist"
    And the details show "Step 19 of the release checklist"
    And the details scroll indicator reads "body 6-21/42"

  Scenario: The pending question stays visible while the description scrolls
    Given a task ledger has the task "task-login" with a 40-step checklist waiting for the answer to "Which SSO provider?"
    And the developer has opened the details of task "task-login"
    When the developer scrolls the details down 5 lines
    Then the details show "Which SSO provider?"
    And the details offer to answer the question
    And the details do not show "Step 1 of the release checklist"

  Scenario: Short details need no scrolling
    Given a task ledger has the ready task "task-keys" described as "Rotate the signing key"
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-keys"
    Then the details show "Rotate the signing key"
    And the details show no scroll indicator

  Scenario: The task history is hidden until asked for
    Given a task ledger has the ready task "task-keys" described as "Rotate the signing key"
    And the history of task "task-keys" records "created"
    And the developer has opened the details of task "task-keys"
    Then the details show "h history"
    And the details do not show "created"
    When the developer toggles the task history
    Then the details show "History"
    And the details show "created"

  Scenario: The task history can be hidden again
    Given a task ledger has the ready task "task-keys" described as "Rotate the signing key"
    And the history of task "task-keys" records "created"
    And the developer has opened the details of task "task-keys"
    When the developer toggles the task history
    And the developer toggles the task history
    Then the details do not show "created"

  Scenario: The key hints of a done task leave out cancelling
    Given a task ledger has the following tasks:
      | id         | title       | status | priority |
      | task-fetch | Fetch feeds | done   | high     |
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-fetch"
    Then the details show "h history"
    And the details do not show "c cancel"
    And the details do not show "e edit body"
    And the details do not show "m meta"
    And the details do not show "E raw"

  Scenario: The key hints of an open task offer editing and cancelling
    Given a task ledger has the ready task "task-keys" described as "Rotate the signing key"
    And the developer has run "/tl-board"
    When the developer opens the details of task "task-keys"
    Then the details show "e edit body"
    And the details show "m meta"
    And the details show "E raw"
    And the details show "c cancel"
    And the details do not show "x remove"

  Scenario: Tab lists every reference on its own line
    Given a task ledger has the ready task "task-release" with 3 prerequisites and 6 references
    And the developer has opened the details of task "task-release"
    Then the details do not show "docs/release/step-6.md"
    When the developer toggles the references
    Then the details show "docs/release/step-6.md"

  Scenario: Tab collapses the references again
    Given a task ledger has the ready task "task-release" with 3 prerequisites and 6 references
    And the developer has opened the details of task "task-release"
    When the developer toggles the references
    And the developer toggles the references
    Then the details do not show "docs/release/step-6.md"

  Scenario: Leaving the details returns to the task list
    Given a task ledger has the ready task "task-keys" described as "Rotate the signing key"
    And the developer has opened the details of task "task-keys"
    When the developer leaves the details
    Then the board displays the task "task-keys" under section "Ready"
    And the board stays open
    And the board does not show "Rotate the signing key"
