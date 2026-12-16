Feature: Board layout presets
  As a developer
  I want to switch board sizes without leaving the board
  So that I can use the available terminal space

  Background:
    Given a task ledger has a ready task "task-release"

  Scenario Outline: The board opens in the widest fitting preset
    Given the terminal has <columns> columns
    When the developer runs "/tl-board"
    Then the board shows the "<preset>" preset at <width> columns

    Examples:
      | columns | preset  | width |
      | 80      | Compact | 80    |
      | 119     | Compact | 80    |
      | 120     | Wide    | 120   |
      | 159     | Wide    | 120   |
      | 160     | Split   | 160   |

  Scenario: The developer cycles back to Compact without closing task details
    Given the terminal has 140 columns
    And the developer has opened the details of task "task-release"
    When the developer presses "w" on the board
    Then the board shows the "Compact" preset at 80 columns
    And the details of task "task-release" remain open

  Scenario: Split falls back to Wide when the terminal narrows
    Given the terminal has 180 columns
    And the developer has run "/tl-board"
    When the developer narrows the terminal to 130 columns
    Then the board shows the "Wide" preset at 120 columns
