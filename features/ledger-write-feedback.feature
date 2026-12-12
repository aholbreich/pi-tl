Feature: Ledger write feedback
  As a developer sharing a task ledger
  I want to know whether a failed change reached the ledger
  So that I can recover without making the change twice

  Scenario: Another writer holds the ledger lock
    Given another writer keeps the ledger busy
    When the developer attempts to update the task
    Then the message says nothing changed and suggests trying again

  Scenario: A task changes but its history event cannot be saved
    Given the ledger can save the task but cannot record its history event
    When the developer attempts to update the task
    Then the task is read back without repeating the change
    And the message reports the current task status and asks the developer to inspect its history

  Scenario: The writer cannot coordinate with CLI writers
    Given only the fallback lock is available
    When the developer makes two task changes in the same session
    Then the developer receives one warning to avoid concurrent CLI writes
