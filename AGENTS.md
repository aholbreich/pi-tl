# Project entry point

PI Agent package project.

This project follows BDD see @docs/gherkin-guidelines.md

## sub agents

- Default: Delegate work that is distinct taks. Be token effcient. Chose model that is eventually cheaper, but appropriate for a task but check `quota_status` before every launch.
- If a subscription is low, fall back to DeepSeek or local.
