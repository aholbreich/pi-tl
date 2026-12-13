---
id: task-m0m
title: "Board detail: raw frontmatter+body edit in $EDITOR"
status: "done"
priority: low
type: feature
created_at: 2026-12-13T22:18:30Z
updated_at: 2026-12-13T23:39:56Z
created_by: pi:01a27178-a5aa-77dd-897a-eb05530c57ff
tags:
  - "ux"
  - "board"
  - "edit"
depends_on:
  - "task-eo6"
---

## Description

`E` opens frontmatter + body in $EDITOR; validate on save (schema, deps exist, no cycles), show errors and allow re-edit; no partial writes.

## Notes

- 2026-12-13T23:39:56Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Merged as 3053f93. E opens a YAML front matter + body document. Validation runs before saving; on errors it notifies and reopens the editor with the user's text, and nothing is written. A minimal parser reads flow lists only; block lists ("- item") are reported as errors. Verified on main.
