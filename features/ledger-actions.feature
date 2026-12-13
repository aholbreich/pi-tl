@ledger-actions
Feature: Task changes from Pi
  As a developer working from Pi
  I want claims, cancellations and removals to change the task ledger directly
  So that task changes work without the tl CLI and are attributed to whoever made them

  Scenario: Implementing the top ready task claims it for this agent session
    Given the ready task "task-login" exists
    And the tl CLI is not installed
    When the developer asks the agent to implement the top ready task
    Then the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the agent is asked to implement "task-login" that Pi already claimed
    And the task summary shows "task-login" as active

  Scenario: A rejected claim does not start implementation
    Given the ready task "task-login" exists
    And another actor claims "task-login" after the task summary was shown
    When the developer asks the agent to implement the top ready task
    Then the developer is told that "task-login" is actively claimed by another actor
    And the agent receives no request

  Scenario: Cancelling a task records the developer's reason
    Given the ready task "task-login" exists
    And the tl CLI is not installed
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
    And the tl CLI is not installed
    When the developer removes "task-legacy" with the reason "Created by mistake"
    Then the developer confirmed removing "task-legacy"
    And the task "task-legacy" no longer exists
    And the ledger history records "task-legacy" removed by "human" with the reason "Created by mistake"

  Scenario: Declining removal keeps the cancelled task
    Given the cancelled task "task-legacy" exists
    When the developer declines removing "task-legacy"
    Then the task "task-legacy" still exists

  Scenario: Implementing a task from the board claims it for this agent session
    Given the ready task "task-login" exists
    When the developer asks the agent to implement "task-login" from the board
    Then the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the agent is asked to implement "task-login" that Pi already claimed

  Scenario: The developer answers a pending question from the board
    Given the task "task-login" is waiting for the answer to "Which SSO provider?"
    When the developer answers "Use Keycloak" for "task-login" on the board
    Then the task "task-login" is open again
    And the task "task-login" has the note "Use Keycloak" by "human"

  Scenario: The developer closes a task from the board after confirming
    Given the ready task "task-login" exists
    When the developer closes "task-login" on the board
    Then the developer confirmed closing "task-login"
    And the task "task-login" is done

  Scenario: The board cannot close a task another session holds
    Given the task "task-login" is claimed by "pi:another-session"
    When the developer opens the edit menu of "task-login" on the board
    Then the board does not offer to close "task-login"
    And the board explains that "task-login" is claimed by "pi:another-session"
    And the task "task-login" is still in progress

  Scenario: The developer closes a task this session's agent holds
    Given the task "task-login" is claimed by "pi:session-7f3a"
    When the developer closes "task-login" on the board
    Then the task "task-login" is done
    And the ledger history records "task-login" closed by "pi:session-7f3a"

  Scenario: The developer raises a task's priority from the board
    Given the ready task "task-login" exists
    When the developer sets the priority of "task-login" to "high" on the board
    Then the task "task-login" has priority "high"

  Scenario: The developer adds a note from the board
    Given the ready task "task-login" exists
    When the developer adds the note "Discussed with the security team" to "task-login" on the board
    Then the task "task-login" has the note "Discussed with the security team" by "human"

  Scenario: Task details on the board include the history
    Given the ready task "task-login" exists
    And "task-login" has a recorded "created" event
    When the developer opens the details of "task-login" on the board
    Then the details show the "created" event of "task-login"
