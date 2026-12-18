@tl-board
Feature: Task Ledger board navigation
  As a developer using the coding agent
  I want to browse and act on tasks through a keyboard-navigable board
  So that I can inspect status, prioritize work and start agent workflows without leaving the terminal

  Scenario: The board groups tasks by status
    Given a task ledger has the following tasks:
      | id          | title          | status      | priority |
      | task-ready  | Deploy staging | open        | high     |
      | task-active | Fix login bug  | in_progress | medium   |
      | task-stale  | Old cleanup    | stale       | low      |
    When the developer runs "/tl-board"
    Then the board displays the task "task-ready" under section "Ready"
    And the board displays the task "task-active" under section "In progress"
    And the board displays the task "task-stale" under section "Stale claims"

  Scenario: Questions come before work in progress and ready tasks
    Given a task ledger has the following tasks:
      | id          | title           | status        | priority |
      | task-ready  | Deploy staging  | open          | high     |
      | task-active | Fix login bug   | in_progress   | high     |
      | task-ask    | Choose provider | pending_human | low      |
    When the developer runs "/tl-board"
    Then the board lists tasks in this order:
      | id          |
      | task-ask    |
      | task-active |
      | task-ready  |

  Scenario: The focused board keeps tasks waiting on dependencies and hides finished ones
    Given a task ledger has the following tasks:
      | id             | title          | status | priority | depends-on |
      | task-fetch     | Fetch feeds    | open   | high     |            |
      | task-subscribe | Add sources    | open   | high     | task-fetch |
      | task-finished  | Set up storage | done   | medium   |            |
    When the developer runs "/tl-board"
    Then the board displays the task "task-subscribe" under section "Waiting"
    And the board does not display the task "task-finished"

  Scenario: Showing all tasks adds finished and cancelled tasks
    Given a task ledger has the following tasks:
      | id             | title           | status    | priority | depends-on |
      | task-fetch     | Fetch feeds     | open      | high     |            |
      | task-subscribe | Add sources     | open      | high     | task-fetch |
      | task-finished  | Set up storage  | done      | medium   |            |
      | task-cancelled | Old import plan | cancelled | low      |            |
    And the developer has run "/tl-board"
    When the developer presses "f" on the board
    Then the board displays the task "task-fetch" under section "Ready"
    And the board displays the task "task-subscribe" under section "Waiting"
    And the board displays the task "task-finished" under section "Done"
    And the board displays the task "task-cancelled" under section "Cancelled"

  Scenario: A ledger without ready tasks still shows waiting work
    Given a task ledger has the following tasks:
      | id             | title       | status  | priority | depends-on     |
      | task-subscribe | Add sources | open    | high     | task-discovery |
      | task-discovery | Find feeds  | blocked | high     |                |
    When the developer runs "/tl-board"
    Then the board displays the task "task-subscribe" under section "Waiting"
    And the board displays the task "task-discovery" under section "Blocked"

  Scenario: Tasks are ordered by priority and then by ID
    Given a task ledger has the following tasks:
      | id          | title             | status | priority |
      | task-zlow   | Polish help text  | open   | low      |
      | task-zhigh  | Repair deployment | open   | high     |
      | task-ahigh  | Restore backups   | open   | high     |
      | task-medium | Review metrics    | open   | medium   |
    When the developer runs "/tl-board"
    Then the board lists tasks in this order:
      | id          |
      | task-ahigh  |
      | task-zhigh  |
      | task-medium |
      | task-zlow   |

  Scenario: The board finds the task ledger of a parent directory
    Given a task ledger in a parent directory has a ready task "task-parent"
    When the developer runs "/tl-board" from a child directory
    Then the board displays the task "task-parent" under section "Ready"

  Scenario: The Alt+L shortcut opens the board
    Given a task ledger has a ready task "task-shortcut"
    When the developer presses the "Alt+L" shortcut
    Then the board displays the task "task-shortcut" under section "Ready"

  Scenario: Pressing Alt+L again closes the board
    Given a task ledger has a ready task "task-shortcut"
    When the developer presses the "Alt+L" shortcut
    And the developer presses the "Alt+L" shortcut
    Then the board is closed

  Scenario: Alt+L closes the board directly from task details
    Given a task ledger has a ready task "task-shortcut"
    And the developer has opened the details of task "task-shortcut"
    When the developer presses the "Alt+L" shortcut
    Then the board is closed

  Scenario: The board counts closed tasks while they are hidden
    Given a task ledger has the following tasks:
      | id         | title   | status | priority |
      | task-ready | Deploy  | open   | high     |
      | task-tests | Run e2e | open   | medium   |
      | task-done  | Shipped | done   | medium   |
    When the developer runs "/tl-board"
    Then the board does not display the task "task-done"
    And the board shows a "Ready" count of 2
    And the board shows a "Done" count of 1
    And the board shows a "Cancelled" count of 0

  Scenario: Showing all tasks keeps the status counts
    Given a task ledger has the following tasks:
      | id         | title   | status | priority |
      | task-ready | Deploy  | open   | high     |
      | task-tests | Run e2e | open   | medium   |
      | task-done  | Shipped | done   | medium   |
    And the developer has run "/tl-board"
    When the developer presses "f" on the board
    Then the board shows a "Ready" count of 2
    And the board shows a "Done" count of 1
    And the board shows a "Cancelled" count of 0
