@overlay-actions
Feature: Task summary action target
  As a developer using the task summary
  I want to see which task the shortcuts act on
  So that I can choose an action for the right task

  Scenario: The task summary offers shortcuts for the first ready task only
    Given the task summary contains these tasks:
      | id          | title                    | section |
      | task-scope  | Confirm sign-in scope    | Pending |
      | task-review | Review sign-in options   | Ready   |
      | task-login  | Add a sign-in form       | Ready   |
    When the developer views the task summary
    Then only "task-review" shows the implement, refine and plan shortcuts

  Scenario: No shortcuts appear without a ready task
    Given the task summary contains these tasks:
      | id         | title                 | section |
      | task-scope | Confirm sign-in scope | Pending |
    When the developer views the task summary
    Then the task summary shows no action legend
