@agent-tools
Feature: Handoff of an architecture proposal for approval
  As a project maintainer
  I want the layout decision recorded against the design task
  So that a request for review is not mistaken for approval to move files

  Scenario: Completing the proposal leaves the layout decision with the maintainer
    Given the agent has claimed "task-layout"
    When the agent asks "Do you approve the proposed folder layout?" about "task-layout"
    Then "task-layout" is pending a human answer to "Do you approve the proposed folder layout?"
