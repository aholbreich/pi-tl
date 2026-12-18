@ledger-actions
Feature: Managing tasks from the board
  As a developer reviewing work on the board
  I want to update tasks and inspect their history
  So that the ledger records what changed and who changed it

  Scenario: Cancelling a task records the developer's reason
    Given the ready task "task-login" exists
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
    When the developer removes "task-legacy" with the reason "Created by mistake"
    Then the developer confirmed removing "task-legacy"
    And the task "task-legacy" no longer exists
    And the ledger history records "task-legacy" removed by "human" with the reason "Created by mistake"

  Scenario: Declining removal keeps the cancelled task
    Given the cancelled task "task-legacy" exists
    When the developer declines removing "task-legacy"
    Then the task "task-legacy" still exists

  Scenario: The developer answers a pending question from the board
    Given the task "task-login" is waiting for the answer to "Which SSO provider?"
    When the developer answers "Use Keycloak" for "task-login" on the board
    Then the task "task-login" is open again
    And the task "task-login" has the note "Use Keycloak" by "human"

  Scenario: The developer answers a pending question straight from its details
    Given the task "task-login" is waiting for the answer to "Which SSO provider?"
    When the developer answers "Use Keycloak" for "task-login" from its details on the board
    Then the task "task-login" is open again
    And the developer was not shown the edit menu
    And the agent receives no request

  Scenario: The developer can read the question while drafting on a narrow terminal
    Given the task "task-login" is waiting for the answer to "Which sign-in provider should we use?"
    When the developer drafts "Use Keycloak" in the answer panel at 32 columns
    Then the answer panel shows the full question "Which sign-in provider should we use?"
    And the answer panel shows the draft "Use Keycloak"

  Scenario: Cancelling a draft leaves the question unanswered
    Given the task "task-login" is waiting for the answer to "Which SSO provider?"
    When the developer cancels the draft answer "Use Keycloak"
    Then the task "task-login" still awaits "Which SSO provider?"
    And the task "task-login" has no answer notes
    And the agent receives no request

  Scenario: A draft cannot answer a replacement question
    Given the task "task-login" is waiting for the answer to "Which SSO provider?"
    When the developer submits "Use Keycloak" with Ctrl+Enter after "task-login" changes its question to "Which region?"
    Then the task "task-login" still awaits "Which region?"
    And the answer panel warns that the question changed
    And the answer panel shows the draft "Use Keycloak"
    And the agent receives no request

  Scenario: The developer edits a task's body from its details
    Given the ready task "task-login" exists
    When the developer edits the body of "task-login" to "Sign in with Keycloak" from its details on the board
    Then the editor was opened with the body "task-login full details"
    And the task "task-login" has the description "Sign in with Keycloak"
    And the developer was not shown the edit menu

  Scenario: Leaving the body editor without text keeps the body
    Given the ready task "task-login" exists
    When the developer leaves the body editor of "task-login" empty-handed
    Then the task "task-login" has the description "task-login full details"

  Scenario: The developer changes the tags of a task from its metadata form
    Given the ready task "task-login" tagged "auth, backend" exists
    When the developer sets the tags of "task-login" to "auth, security" in the metadata form
    Then the task "task-login" has the tags "auth, security"
    And the developer is told "Updated the metadata of task-login."

  Scenario: The developer edits a task as one raw document
    Given the ready task "task-login" tagged "auth, backend" exists
    When the developer edits "task-login" as a raw document with these replacements:
      | from                    | to                      |
      | title: task-login title | title: Better login     |
      | priority: medium        | priority: high          |
      | tags: [auth, backend]   | tags: [auth, security]  |
      | task-login full details | Sign in with Keycloak   |
    Then the task "task-login" has the title "Better login"
    And the task "task-login" has priority "high"
    And the task "task-login" has the tags "auth, security"
    And the task "task-login" has the description "Sign in with Keycloak"
    And the developer is told "Updated task-login."

  Scenario: An invalid raw edit changes nothing and the editor reopens with the developer's text
    Given the ready task "task-login" tagged "auth, backend" exists
    When the developer edits "task-login" as a raw document with these replacements:
      | from                    | to                      |
      | title: task-login title | title: Better login     |
      | priority: medium        | priority: urgent        |
      | tags: [auth, backend]   | tags: [auth, security]  |
    Then the developer is told an error starting with "Not saved:"
    And the editor was reopened with "priority: urgent"
    And the task "task-login" has the title "task-login title"
    And the task "task-login" has priority "medium"
    And the task "task-login" has the tags "auth, backend"

  Scenario: A dependency that would form a cycle is rejected
    Given the ready tasks "task-api" and "task-ui" exist, and "task-ui" depends on "task-api"
    When the developer sets the dependencies of "task-api" to "task-ui" in the metadata form
    Then the developer is told an error starting with "Dependency cycle: task-api → task-ui → task-api."
    And the task "task-api" has no dependencies

  Scenario: A dependency on an unknown task is rejected
    Given the ready task "task-api" exists
    When the developer sets the dependencies of "task-api" to "task-ghost" in the metadata form
    Then the developer is told an error starting with "Unknown task ID: task-ghost."
    And the task "task-api" has no dependencies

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
    When the developer opens the details of "task-login" and shows the history on the board
    Then the details show the "created" event of "task-login"
