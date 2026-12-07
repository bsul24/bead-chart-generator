# Engineering workflow

## Plan state transitions

For nontrivial stateful or asynchronous work, record the transitions in the issue or linked implementation plan before coding. Prefer a short table. Brief prose is sufficient when it covers the relevant transitions clearly.

- For each event, name the starting state, what changes, what is preserved or cleared, and the visible result.
- Cover success, failure, retry, and cancellation or reset as applicable. For asynchronous work, include overlapping requests and late progress, success, or failure after newer work starts or the owning state changes.
- Turn the transitions most likely to regress into observable acceptance criteria or automated test cases.

## Review before requesting commit approval

1. Provide the reviewer the base commit SHA, the issue or agreed spec, the intended scope, and the verification results. Review the uncommitted diff, including relevant untracked files, against both the spec and repository standards.
2. When review finds a lifecycle defect, inspect sibling operations that share the affected state, queue, or cleanup. Record which operations you checked and the outcome. For example, check both individual SVG and ZIP downloads when a previous Pattern's request affects the current Pattern.
3. Address review findings, rerun affected checks, and update the review for any changes. Hand back the reviewed diff, verification results, and any open findings before requesting human approval to commit.
