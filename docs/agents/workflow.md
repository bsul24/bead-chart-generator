# Engineering workflow

## Plan state transitions

For nontrivial stateful or asynchronous work, record the transitions in the issue or linked implementation plan before coding. Prefer a short table. Brief prose is sufficient when it covers the relevant transitions clearly.

- For each event, name the starting state, what changes, what is preserved or cleared, and the visible result.
- For derived and transient state, name the inputs that keep it valid. When an input changes, specify whether the state persists, clears, or is replaced. If one event updates both committed and transient state, specify what observers should see together.
- Cover success, failure, retry, and cancellation or reset as applicable. For asynchronous work, include overlapping requests and late progress, success, or failure after newer work starts or the owning state changes.
- Turn the transitions most likely to regress into observable acceptance criteria or automated test cases.

## Profile interaction changes

For significant canvas or interaction changes, profile the gesture that changed before requesting review. Reuse the [interaction benchmark](../interaction-benchmark.md) where it covers the gesture. Record before and after results on the same machine with the build mode, workload, and final correctness checks. Timing is optional for unrelated changes and stays out of required CI assertions.

## Record a restart checkpoint

At meaningful phase boundaries, such as approval, implementation handoff, or a paused verification, update a short checkpoint in the issue or linked tracked spec. Include the base SHA, working tree status, links to approved decisions and superseded findings, the last verification and its result, and the next unresolved check. Link summaries and keep transcripts and private reference material out of the checkpoint.

## Review before requesting commit approval

1. Provide the reviewer the base commit SHA, the issue or agreed spec, the intended scope, and the verification results. Review the uncommitted diff, including relevant untracked files, against both the spec and repository standards.
2. Check the planned transitions for derived and transient state against each path that changes its inputs. When review finds a lifecycle defect, inspect sibling operations that share the affected state, queue, or cleanup. Record which operations you checked and the outcome. For example, check both individual SVG and ZIP downloads when a previous Pattern's request affects the current Pattern.
3. Address review findings, rerun affected checks, and update the review for any changes. Hand back the reviewed diff, verification results, and any open findings before requesting human approval to commit.
