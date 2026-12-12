@ledger-write-feedback
Feature: Ledger write feedback
  As a developer sharing a task ledger
  I want the agent to know whether a failed change reached the ledger
  So that it recovers without making the change twice

  Scenario: The agent is told a change was saved although its history event could not be recorded
    Given the ledger holds the task "task-deploy"
    And the ledger cannot record history events
    When the agent blocks "task-deploy" because "Waiting for the staging credentials"
    Then the agent is told the change to "task-deploy" was saved
    And the agent is told "task-deploy" is now blocked
    And the agent is told not to repeat the change
    And "task-deploy" has the reason "Waiting for the staging credentials" recorded exactly once

  Scenario: The agent receives one warning when the ledger can only use the fallback lock
    Given the ledger holds the task "task-deploy"
    And the ledger can only use the fallback lock
    When the agent adds the note "Started the rollout" to "task-deploy"
    And the agent adds the note "Rollout is half done" to "task-deploy"
    Then the agent received one warning to avoid concurrent writes from the tl CLI
