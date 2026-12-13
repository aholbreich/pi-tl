Feature: Task markers
  As a developer
  I want to recognize the same task markers on the board and in the task summary
  So that switching views does not change how I read a task

  Scenario: A ready task has the same markers in both views
    Given a high priority ready task named "Review login"
    When the developer views the task on the board and in the task summary
    Then both task rows show the ready circle before the task ID
    And both task rows show the high priority triangle before the title
