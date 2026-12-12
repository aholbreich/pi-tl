@ledger-actions
Feature: Task changes from Pi
  As a developer working from Pi
  I want claims, cancellations and removals to change the task ledger directly
  So that task changes work without the tl CLI and are attributed to whoever made them

  Scenario: Implementing the top ready task claims it for this agent session
    Given the ready task "task-login" exists
    And the tl CLI is unavailable
    When the developer asks the agent to implement the top ready task
    Then the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the agent is asked to implement "task-login" that Pi already claimed
    And the task summary shows "task-login" as active

  Scenario: A rejected claim does not start implementation
    Given the ready task "task-login" exists
    And another actor claims "task-login" after the summary was shown
    When the developer asks the agent to implement the top ready task
    Then the developer is told that "task-login" is actively claimed by another actor
    And the agent receives no request

  Scenario: Cancelling a task records the developer's reason
    Given the ready task "task-login" exists
    And the tl CLI is unavailable
    When the developer cancels "task-login" with the reason "Superseded by SSO"
    Then the task "task-login" is cancelled by "human" with the note "Superseded by SSO"

  Scenario: Removing a task that is not cancelled is refused
    Given the ready task "task-login" exists
    When the developer chooses to remove "task-login"
    Then the developer is told to cancel "task-login" first
    And the developer is not asked to confirm
    And the task "task-login" still exists

  Scenario: Removing a cancelled task requires confirmation and a reason
    Given the cancelled task "task-legacy" exists
    And the tl CLI is unavailable
    When the developer removes "task-legacy" with the reason "Created by mistake"
    Then the developer confirmed removing "task-legacy"
    And the task "task-legacy" no longer exists
    And the ledger history records "task-legacy" removed by "human" with the reason "Created by mistake"

  Scenario: Declining removal keeps the cancelled task
    Given the cancelled task "task-legacy" exists
    When the developer declines removing "task-legacy"
    Then the task "task-legacy" still exists
