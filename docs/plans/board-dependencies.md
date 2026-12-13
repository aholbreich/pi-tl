# Dependency view for the selected board task

Interaction plan for `task-pjt`; not an implemented command. [Acceptance examples](board-dependencies.feature) are kept outside the running suite until the interaction is built.

## Open and read

In the `Alt+l` board list, `g` (shown in the footer as `g dependencies`) toggles to a read-only view centered on the selected task. With no selection, stay in the list. `Enter` and `d` in the list still open task details.

For example, opening dependencies for **task-login** could show:

```text
Depends on
  task-keys     Rotate signing keys       done

▶ task-login    Enable account sign-in    open

Needed by
  task-signup   Enable self-registration  open
```

The center is the task being explored, not necessarily the task highlighted for navigation. Keep its ID and status visible. Above it, show only IDs in its `depends_on`; below it, show only tasks whose `depends_on` contains its ID. Each row shows ID, title and ledger status in text, not color alone. Include closed neighbors even when the list is focused. Keep both headings; show `None` in an empty group.

## Follow and return

- Start the cursor on the center. `↑`/`k` and `↓`/`j` move in displayed order, skipping headings and empty groups. Keep the highlighted row visible in a long group. Moving alone does not change the center.
- `Enter` on a neighbor makes it the new center and resets the cursor to it. `Enter` on the center does nothing. Following links one hop at a time works in either direction; it never expands a recursive tree.
- `g`, `b`, `Esc` or `q` returns directly to the list, even after several hops. Leave its focused/all mode, selection and scroll offset untouched while exploring. Returning is not a hop back to the previous center. Workflow and edit shortcuts do nothing in this view.

## Data and limits

Use the board's complete inventory snapshot, not just visible rows. Index tasks by ID and build a reverse index from prerequisite ID to dependent tasks; no SDK graph API or additional per-hop reads are needed. Sort each group by task ID and list each neighbor once per group. If a referenced ID is absent, show the ID with `unavailable` instead of inventing a status; skip it during navigation. Cycles require no special traversal because only direct links are shown. Editing relationships, transitive diagrams and live updates to an open board are outside this plan.
