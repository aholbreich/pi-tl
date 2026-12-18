@overlay-actions
Feature: Task summary focus
  As a developer using Pi
  I want the task summary to show only the next task and what needs me
  So that it stays out of the way of the conversation

  Scenario: The task summary shows the next ready task and the ones after it
    Given the task summary contains these tasks:
      | id          | title                  | section |
      | task-review | Review sign-in options | Ready   |
      | task-login  | Add a sign-in form     | Ready   |
      | task-logout | Add a sign-out button  | Ready   |
    When the developer views the task summary
    Then the task summary has 2 rows
    And only "task-review" shows the implement and refine shortcuts
    And the second row lists "task-login, task-logout" as the next ready tasks

  Scenario: A question for the developer takes the place of the next ready tasks
    Given the task summary contains these tasks:
      | id          | title                  | section | question              |
      | task-review | Review sign-in options | Ready   |                       |
      | task-login  | Add a sign-in form     | Ready   |                       |
      | task-scope  | Confirm sign-in scope  | Pending | Do we need guest SSO? |
    When the developer views the task summary
    Then the task summary has 2 rows
    And the second row shows "Do we need guest SSO?" for "task-scope"
    And only "task-scope" shows the answer shortcut

  Scenario: The shortcuts still name their task while this session works on another
    Given the task summary contains these tasks:
      | id          | title                  | section |
      | task-form   | Build the sign-in form | Working |
      | task-review | Review sign-in options | Ready   |
    When the developer views the task summary
    Then the task summary has 2 rows
    And only "task-review" shows the implement and refine shortcuts
