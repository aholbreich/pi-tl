@agent-tools @wip
Feature: Agent task ledger tools
  As a developer delegating work to the coding agent
  I want the agent to read and change the task ledger through Pi tools
  So that agent work is attributed to its session and needs no tl CLI

  Scenario: The agent lists ready work without changing the ledger
    Given the ledger contains the ready tasks "task-login" with priority "high" and "task-docs" with priority "low"
    When the agent looks for ready work
    Then the agent sees "task-login" before "task-docs"
    And the ledger files are unchanged

  Scenario: The agent inspects a task with its history
    Given the ledger contains the ready task "task-login" with a note "Use the SSO provider"
    When the agent reads "task-login" including its history
    Then the agent sees the note "Use the SSO provider"
    And the agent sees the "created" event of "task-login"

  Scenario: The agent claims a task for its session
    Given the ledger contains the ready task "task-login"
    When the agent claims "task-login"
    Then "task-login" is in progress and claimed by "pi:session-7f3a"

  Scenario: A rejected claim tells the agent not to start
    Given "task-login" is actively claimed by "pi:other-session"
    When the agent claims "task-login"
    Then the agent is told that "task-login" is claimed by another actor
    And "task-login" is still claimed by "pi:other-session"

  Scenario: The agent records progress and closes a task in one step
    Given the agent has claimed "task-login"
    When the agent closes "task-login" with the note "Login works with SSO; tests pass"
    Then "task-login" is done
    And "task-login" has the note "Login works with SSO; tests pass" by "pi:session-7f3a"

  Scenario: The agent hands off a task by asking a human
    Given the agent has claimed "task-login"
    When the agent asks "Which SSO provider should be used?" about "task-login"
    Then "task-login" is pending a human answer to "Which SSO provider should be used?"

  Scenario: An approved batch keeps tags and links tasks within the batch
    Given an empty ledger
    When the agent creates the approved tasks:
      | title                 | tags     | depends-on |
      | Add SSO configuration | auth     |            |
      | Switch login to SSO   | auth, ui | #1         |
    Then two open tasks exist with their tags
    And "Switch login to SSO" depends on "Add SSO configuration"

  Scenario: A partially failed batch reports each outcome and does not recreate successes
    Given an empty ledger
    When the agent creates an approved batch whose second task has an empty title
    Then the agent is told the first task was created with its ID
    And the agent is told the second task failed and why
    And exactly one task exists

  Scenario: The agent refines a task and links a dependency during triage
    Given the ledger contains the open tasks "task-login" and "task-sso"
    When the agent raises "task-login" to priority "high" and makes it depend on "task-sso"
    Then "task-login" has priority "high"
    And "task-login" depends on "task-sso"

  Scenario: Agent tools work without the tl CLI
    Given the ledger contains the ready task "task-login"
    And the tl CLI is unavailable
    When the agent claims "task-login"
    Then "task-login" is in progress and claimed by "pi:session-7f3a"
