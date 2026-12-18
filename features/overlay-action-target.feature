@overlay-actions
Feature: Task summary action target
  As a developer using the task summary
  I want to see which task the shortcuts act on
  So that I can choose an action for the right task

  Scenario: The task summary offers shortcuts for the first ready task only
    Given the task summary contains these tasks:
      | id          | title                  | section | question              |
      | task-scope  | Confirm sign-in scope  | Pending | Do we need guest SSO? |
      | task-review | Review sign-in options | Ready   |                       |
      | task-login  | Add a sign-in form     | Ready   |                       |
    When the developer views the task summary
    Then only "task-review" shows the implement and refine shortcuts

  Scenario: Only the first pending question offers the answer shortcut
    Given the task summary contains these tasks:
      | id         | title                 | section | question              |
      | task-scope | Confirm sign-in scope | Pending | Do we need guest SSO? |
      | task-login | Add a sign-in form    | Pending | Which provider?       |
    When the developer views the task summary
    Then only "task-scope" shows the answer shortcut
    And the task summary offers no implement or refine shortcut
