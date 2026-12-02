# GitHub issue tracker

Issues and specs live in `bsul24/bead-chart-generator`. Use `gh` from the
checkout and verify the target with `gh repo view --json nameWithOwner`
before creating the first issue of a session.

## Issue operations

- Publish a spec or ticket with `gh issue create --title "<title>" --body-file <file>`.
- Fetch a ticket with `gh issue view <number> --json number,title,body,state,labels,comments`.
- List issues with `gh issue list` and the relevant `--state` and `--label` filters.
- Comment with `gh issue comment <number> --body-file <file>`.
- Apply or remove labels with `gh issue edit <number> --add-label "<label>"`
  or `--remove-label "<label>"`.
- Post the resolution as a comment, then close with `gh issue close <number>`.

## Parent issues and blockers

Use GitHub sub-issues for parent-child relationships and native issue
dependencies for blockers. Use `gh issue edit <parent> --add-sub-issue <child>`
and `gh issue edit <child> --add-blocked-by <blocker>` when supported.

For older CLI versions, use `gh api` with a POST to
`repos/{owner}/{repo}/issues/<parent>/sub_issues` and `-F sub_issue_id=<database-id>`,
or to `repos/{owner}/{repo}/issues/<child>/dependencies/blocked_by` and
`-F issue_id=<database-id>`. Get the database ID with
`gh api repos/{owner}/{repo}/issues/<number> --jq .id`.

If the tracker lacks either feature, record the corresponding `Part of #<parent>`
or `Blocked by: #<number>` line in the child body. A ticket can start once all
its blockers are closed.

## Pull requests

**PRs as a request surface: no.**

If enabled, use `gh pr` for triage comments, labels, and closure. Read
the PR body, comments, and diff before deciding how to triage it.

## Wayfinding

Use a `wayfinder:map` issue for the map and link child tickets as sub-issues.
Apply `wayfinder:<type>` to child tickets, using `research`, `prototype`,
`grilling`, or `task`. If sub-issues are unavailable, list children in the
map's task list and add `Part of #<map>` to each child.

In map order, choose the first open, unassigned child with no open blockers.
Claim it with `gh issue edit <number> --add-assignee @me`. Record the outcome
on the child, close it, and link the outcome from the map's decisions.
