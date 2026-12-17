@ledger-context
Feature: Ledger context for each agent turn
  As a developer
  I want the agent to see this session's active claims on every turn
  So that it can resume work after a conversation summary

  Scenario: The agent sees a newly claimed task on the next turn
    Given the task ledger contains a ready task "task-login" titled "Fix sign-in"
    When the agent claims the task between turns
    Then the next turn names "task-login" with the title "Fix sign-in" and its lease expiry

  Scenario: Expired claims and another session's work are not reminders
    Given this session has an expired claim and another session has an active claim
    When the agent starts a turn
    Then the agent sees only the usual ledger guidance

  Scenario: The agent sees a bounded list of claims
    Given this session holds five active claims
    When the agent starts a turn
    Then the agent sees three claim reminders
    And the agent sees that two more claims are not shown

  Scenario: A failed ledger read does not interrupt the turn
    Given the task ledger cannot be read
    When the agent starts a turn
    Then the turn proceeds without ledger context

  Scenario: A repository without a task ledger adds no context
    Given the repository has no task ledger for the agent
    When the agent starts a turn
    Then the turn proceeds without ledger context
