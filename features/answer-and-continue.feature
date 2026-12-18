@ledger-actions
Feature: Answer and continue
  As a developer answering a question in Pi
  I want to ask the agent to continue the task when I save my answer
  So that I do not have to find the task again

  Scenario: Ctrl+Enter hands the answered task back to the agent from the board
    Given the task "task-login" is waiting for the answer to "Which provider?"
    When the developer answers "Use Keycloak" with Ctrl+Enter from the board
    Then the task "task-login" has the note "Use Keycloak" by "human"
    And the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the agent is asked to read the history and latest answer before continuing "task-login"
    And the board stays closed

  Scenario: F2 queues the answered task when the agent is busy
    Given the task "task-login" is waiting for the answer to "Which provider?"
    And the developer is drafting "Review the login flow" in Pi
    And the agent is busy
    When the developer uses Alt+A to answer "Use Keycloak" with F2
    Then the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the agent is asked to read the history and latest answer before continuing "task-login"
    And Pi queues the request as a follow-up
    And the task summary shows "task-login" as this session's work
    And the developer returns to the draft "Review the login flow"

  Scenario: An unfinished dependency prevents continuation but the answer is saved
    Given the task "task-login" awaits "Which provider?" and depends on unfinished "task-config"
    And the developer is drafting "Review the login flow" in Pi
    When the developer uses Alt+A to answer "Use Keycloak" with Ctrl+Enter
    Then the task "task-login" is open again
    And the task "task-login" has exactly one answer "Use Keycloak"
    And the developer is told the answer was saved but unfinished dependencies prevented continuation
    And the agent receives no request

  Scenario: Pi cannot send the request after claiming the task
    Given the task "task-login" is waiting for the answer to "Which provider?"
    And Pi cannot send requests to the agent
    When the developer answers "Use Keycloak" with Ctrl+Enter from the board
    Then the task "task-login" is in progress and claimed by "pi:session-7f3a"
    And the task "task-login" has exactly one answer "Use Keycloak"
    And the developer is told the answer was saved but Pi could not send the request
    And the agent receives no request
