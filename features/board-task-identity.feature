@tl-board
Feature: Identifying tasks in the focused board list
  Scenario: A visible task mentions a hidden task by ID
    Given a task ledger has the following tasks:
      | id             | title                   | status | priority | dependencies |
      | task-login     | Replace task-login2     | open   | medium   |              |
      | task-login2    | Retired login flow      | done   | medium   |              |
      | task-docs      | Document sign-in        | open   | medium   |              |
    When the developer runs "/tl-board"
    Then the board displays the task "task-login" under section "Ready"
    And the board does not display the task "task-login2"
