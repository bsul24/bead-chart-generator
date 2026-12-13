# Native interaction benchmark

## Run and compare

After the [Chromium setup](../README.md#full-automated-verification), run from the repository root.

```sh
npm run benchmark:interactions
```

The command builds fresh production assets, then runs against Vite development and Vite preview in sequence. Each build uses the Playwright-pinned Chromium in headless mode at 1920 × 1080 CSS pixels and device scale 1. Each gesture gets one warmup and three measured runs. Every run creates a fresh browser context and Pattern through the editor. Page load, fixture setup, and correctness checks are outside the timing window.

Keep the per-run output and record the before and after revision or working tree diff. Use the same runner, browser version, display settings, and machine under comparable load. Compare the same workload and build mode across revisions. Compare the median of the three per-run p95 values and inspect their range, max intervals, gesture duration, and input counts for run-to-run variation. Repeat both runs when their ranges overlap or the machine was busy.

## Workloads and checks

All gestures use the corrected synthetic pilot at Standard cell size with 38 Design Rows, 95 stitches around, 3,564 beads including the Terminal Bead, and 60 Skipped Stitches. The fixture begins unassigned with Swatches A (`#aabbcc`) and B (`#bb2255`).

| Workload | Gesture | Final correctness |
| --- | --- | --- |
| Drag painting | Hold the mouse from the center of `1:3` and move to `1:93` over 45 evenly spaced steps at offset 0. | Move to the next bead after release, then shift the view by one cut. Exactly the 91 positions in the stroke retain Swatch B. |
| Linked drag painting | Hold the mouse from `38:3` to `38:31` in 28 evenly spaced steps at offset 0. | Exactly the 108 linked physical beads retain Swatch B. |
| Seam Offset | Seed Swatch A at `1:2`. Drag the native slider from 0 to 94 in 94 evenly spaced pointer steps. | The slider ends at 94, the wrapped position has the expected relative geometry, and the existing paint survives. Pointer clicks at the projected centers of the wrapped bead `1:2`, unwrapped bead `1:95`, and Terminal Bead `38:96` paint the two first-row targets and all 108 linked beads with B. |
| Connected fill | Click unassigned `1:1` with the connected fill tool and Swatch B. | All 3,564 physical beads are assigned B. |
| Small motif | Designate A as background and select a three-bead seam component at offset 2. Shift-click a member to remove it. | Exactly the three seeded IDs are selected, then the selection is empty. |
| Large motif | Fill with B, assign A to `1:5`, designate A as background, and click `1:1`. Shift-click the same position. | All 3,455 eligible positions are selected, then the selection is empty. |
| Small motif drag | Move a three-bead L at `5:10` 45 columns right. | The three source beads are cleared, the exact landing is selected, and one A becomes B. |
| Large motif drag | Move a 24 × 60 rectangle starting at `5:10` 24 columns right, overlapping its source. | All 1,440 selected beads retain their rectangle. Only vacated positions clear, and one A becomes B. |
| Multi-selected motif drag | Duplicate two separate 10 × 25 rectangles starting at `5:10` and `17:10` 35 columns right. | Both source rectangles remain and the exact 500 copied positions are selected. One A becomes B. |

For drags, the runner reports browser-side pointer-down to pointer-up duration, requested and delivered move counts, and the p50, p95, and maximum gaps between consecutive browser animation callbacks through the first callback after release. The optional Seam Offset count records distinct slider readout values seen by those callbacks and can skip values between callbacks. The intervals reflect input pacing, browser scheduling, and host load. Presented frame, GPU, and physical input-to-display latency measurements require separate instrumentation.

Click samples run from the captured click event to the first animation callback that observes the target's expected DOM state. Motif clicks include the first canonical contact lookup in each fresh page. Shift-click samples use the already built contact map. These measurements exclude pointer-down and final assertions.

A correctness failure exits the command with an error. Timing values are informational. The deterministic browser regressions remain part of `npm run verify`.

The motif drag workloads seed the pilot through the editable backup UI, designate A as background, and use Unassigned for restoration. They deliver 45 pointer moves at Seam Offset 0 and report how many animation callbacks observed a visible preview. Fixture seeding and selection happen before measuring. The runner checks the full committed set of B assignments and selected Position IDs after release. [Benchmark runner](../tests/native-interactions.benchmark.mjs)

## Baseline on the current editor

This #53 baseline predates linked coloring. Ubuntu 24.04 on WSL2, Intel Core i7-8700K (12 logical CPUs), Node 24.18.0, Vite 8.3.8, Playwright 1.64.1, and Chromium 156.0.8078.4. The editor source was at the base SHA below.

| Build | Workload | Median p95 frame interval (run range) | Worst frame interval | Gesture duration range |
| --- | --- | ---: | ---: | ---: |
| Development | Drag painting | 16.7 ms (16.7–16.8) | 16.8 ms | 0.98–1.22 s |
| Production | Drag painting | 16.8 ms (16.7–16.8) | 16.8 ms | 0.76–0.77 s |
| Development | Seam Offset | 50.1 ms | 100.1 ms | 6.458–6.464 s |
| Production | Seam Offset | 33.4 ms | 83.4 ms | 4.47–4.63 s |

All measured strokes delivered 45 paint moves or 94 slider moves. The paint runs committed all 91 positions. Each slider run sampled 95 distinct readouts, ended at cut 94, and hit all three expected IDs. The first #53 run on the same editor had development Seam Offset p95 values of 50.1–66.6 ms. The #51 profiling figures used a different harness.

The [issue #53 restart checkpoint](pilot-pattern-geometry.md#issue-53-restart-checkpoint) records the base SHA and verification.

## Issue #57 linked color comparison

The base editor at `bbe0022de2aa710fe42e96a2ef217ff878c18c06` and the uncommitted #57 editor used the same Ubuntu 24.04 WSL2 machine, Intel Core i7-8700K, Node 24.18.0, Vite 8.3.8, Playwright 1.64.1, and headless Chromium 156.0.8078.4. Both used the standard 1920 × 1080 viewport at device scale 1, with one warmup and three measured runs per build and gesture. The base checkout used the same input paths and checked the base editor’s assignments.

The timing ranges overlapped, so both runs were repeated. Each pair in the p95 column shows the median of three per-run p95 intervals for each pass. The range in parentheses covers all six measured runs.

| Build | Gesture | Median p95 and run range in ms, before → after | Worst interval in ms, before → after | Gesture duration range in s, before → after |
| --- | --- | ---: | ---: | ---: |
| Development | Ordinary drag | 16.7 / 16.8 (16.7–16.8) → 16.8 / 16.7 (16.7–16.8) | 16.8 → 16.8 | 0.811–0.910 → 0.778–0.912 |
| Development | Final-row drag | 16.8 / 16.8 (16.7–16.8) → 16.7 / 16.8 (16.7–16.8) | 33.3 → 33.4 | 0.473–0.581 → 0.461–0.512 |
| Development | Seam Offset | 50.1 / 50.1 (50.1–66.5) → 50.1 / 50.0 (50.0–66.6) | 100.0 → 100.1 | 6.128–6.641 → 6.008–6.403 |
| Production | Ordinary drag | 16.7 / 16.7 (16.7–16.8) → 16.7 / 16.7 (16.7–16.8) | 16.8 → 16.8 | 0.758–0.760 → 0.758–0.761 |
| Production | Final-row drag | 16.7 / 16.8 (16.7–16.8) → 16.7 / 16.8 (16.7–16.8) | 16.8 → 16.8 | 0.465–0.467 → 0.460–0.475 |
| Production | Seam Offset | 33.4 / 33.4 (33.4–33.4) → 33.4 / 33.4 (33.4–33.4) | 66.8 → 66.8 | 4.287–4.385 → 4.171–4.377 |

The ordinary drag delivered 45 moves and committed 91 positions. The final-row drag delivered 28 moves and committed its 29 targets on the base and all 108 linked physical beads after the change. The slider delivered 94 moves, ended at cut 94, and preserved the wrapped geometry and seeded paint. All three shifted pointer-hit checks passed. The Terminal Bead click changed one position on the base and the full group after the change, for three and 110 total painted positions respectively in the slider workload.

## Issue #61 editing session comparison

Compared base `94f7cb72b10c60d68e147853bec6a3398ff15b42` with the uncommitted #61 editor on the same Ubuntu 24.04 WSL2 machine with an Intel Core i7-8700K, Node 24.18.0, Vite 8.3.8, Playwright 1.64.1, and headless Chromium 156.0.8078.4. Each pass used the standard 1920 × 1080 viewport, one warmup, and three measured runs per build and gesture. The timing ranges overlapped, so both revisions ran twice. Each pair of p95 values gives the median from each pass, with the range of all six runs in parentheses.

| Build | Gesture | Median p95 and run range in ms, before → after | Worst interval in ms, before → after | Gesture duration range in s, before → after |
| --- | --- | ---: | ---: | ---: |
| Development | Ordinary drag | 16.8 / 16.7 (16.7–16.8) → 16.7 / 16.7 (16.7–16.8) | 16.8 → 16.8 | 0.862–0.992 → 0.860–0.946 |
| Development | Linked drag | 16.7 / 16.7 (16.7–16.8) → 16.7 / 16.8 (16.7–16.8) | 16.8 → 16.8 | 0.477–0.495 → 0.478–0.511 |
| Development | Seam Offset | 50.1 / 50.1 (50.1–50.1) → 50.0 / 50.0 (50.0–50.1) | 100.0 → 99.9 | 6.009–6.324 → 6.063–6.295 |
| Production | Ordinary drag | 16.7 / 16.8 (16.7–16.8) → 16.8 / 16.8 (16.7–16.8) | 16.8 → 16.8 | 0.758–0.762 → 0.758–0.775 |
| Production | Linked drag | 16.8 / 16.7 (16.7–16.8) → 16.8 / 16.7 (16.7–16.8) | 16.8 → 16.8 | 0.461–0.475 → 0.461–0.463 |
| Production | Seam Offset | 33.4 / 33.4 (33.4–49.9) → 33.4 / 33.4 (33.4–33.4) | 66.7 → 66.6 | 4.205–4.543 → 4.188–4.612 |

Every measured run delivered all requested moves. Ordinary strokes committed 91 assignments and linked strokes committed 108. The slider ended at cut 94, retained the expected geometry and seed color, and passed all three shifted pointer-hit checks. The measured p95 frame intervals were comparable across the two revisions.


## Issue #62 spatial mapping and motif selection

Compared base `579921359750629c20d22b9eb9340930b56b1483` with the reviewed working tree on Ubuntu 24.04 WSL2 with an Intel Core i7-8700K, Node 24.18.0, Vite 8.3.8, Playwright 1.64.1, and headless Chromium 156.0.8078.4. Each pass used a 1920 × 1080 viewport at device scale 1, one warmup, and three measured runs per build and gesture. The baseline ranges include two passes. The after column reports the final implementation.

| Build | Gesture | Median p95 frame interval and run range in ms, before → after | Worst interval in ms, before → after | Gesture duration range in s, before → after |
| --- | --- | ---: | ---: | ---: |
| Development | Ordinary drag | 16.7 (16.7–16.8) → 16.8 (16.7–16.8) | 16.8 → 16.8 | 0.892–1.011 → 0.861–0.947 |
| Development | Linked drag | 16.8 (16.7–16.8) → 16.7 (16.7–16.8) | 16.8 → 16.8 | 0.478–0.496 → 0.474–0.478 |
| Development | Seam Offset | 50.1 (50.0–50.1) → 50.1 (50.0–50.1) | 100.0 → 83.3 | 6.209–6.626 → 6.209–6.386 |
| Production | Ordinary drag | 16.8 (16.7–16.8) → 16.8 (16.8–16.8) | 16.8 → 16.8 | 0.755–0.760 → 0.758–0.762 |
| Production | Linked drag | 16.7 (16.7–16.8) → 16.7 (16.7–16.8) | 16.8 → 16.8 | 0.461–0.463 → 0.461–0.461 |
| Production | Seam Offset | 33.4 (33.3–49.9) → 33.4 (33.4–33.4) | 66.6 → 66.5 | 4.204–4.491 → 4.255–4.362 |

| Build | Gesture | Baseline click median and range in ms | Final click median and range in ms | Final Shift-click median and range in ms |
| --- | --- | ---: | ---: | ---: |
| Development | Connected fill | 269.8 (267.6–286.1) | 280.3 (274.6–290.1) | — |
| Development | 3-position motif | — | 9.8 (9.6–10.2) | 6.5 (6.3–6.9) |
| Development | 3,455-position motif | — | 163.4 (160.7–166.5) | 111.1 (109.4–115.2) |
| Production | Connected fill | 91.5 (89.8–95.5) | 93.4 (92.5–93.7) | — |
| Production | 3-position motif | — | 9.4 (8.9–9.5) | 5.7 (5.6–5.8) |
| Production | 3,455-position motif | — | 102.7 (102.4–106.9) | 74.7 (73.9–77.4) |

The paint and Seam Offset p95 values stayed within the baseline ranges. Every measured run delivered its requested pointer moves and passed its assignment and shifted hit-target checks. Connected fill assigned all 3,564 physical beads, with overlapping click timing ranges on both builds. The motif workloads selected exactly the expected positions, and Shift-click cleared each selection. [Issue #62 checkpoint](pilot-pattern-geometry.md#issue-62-implementation-checkpoint)

## Issue #63 motif placement comparison

Compared isolated base `2769303b57f48d1c766be5e92f3db0539d612d6e` and the reviewed working tree on the #53 benchmark machine. Both used Ubuntu 24.04 on WSL2, Intel Core i7-8700K, Node 24.18.0, Vite 8.3.8, and headless Chromium 156.0.8078.4. Both used a 1920 × 1080 viewport at device scale 1, with one warmup and three measured runs per build and workload. The new drag workloads have their first baseline here.

| Build | Existing drag | Median p95 interval and range in ms, base → reviewed | Worst interval in ms, base → reviewed | Gesture duration range in s, base → reviewed |
| --- | --- | ---: | ---: | ---: |
| Development | Ordinary paint | 16.7 (16.7–16.8) → 16.7 (16.7–16.7) | 33.4 → 16.8 | 1.234–1.398 → 1.234–1.334 |
| Development | Linked paint | 16.7 (16.7–16.8) → 16.7 (16.7–16.8) | 16.8 → 33.4 | 0.475–0.511 → 0.507–0.510 |
| Development | Seam Offset | 50.1 (50.1–50.1) → 50.1 (50.1–50.1) | 116.7 → 116.7 | 6.528–6.611 → 6.545–6.613 |
| Production | Ordinary paint | 16.7 (16.7–16.8) → 16.8 (16.7–16.8) | 16.8 → 16.8 | 0.757–0.776 → 0.758–0.762 |
| Production | Linked paint | 16.8 (16.7–16.8) → 16.7 (16.7–16.8) | 16.8 → 16.8 | 0.459–0.462 → 0.461–0.462 |
| Production | Seam Offset | 33.4 (33.4–33.4) → 33.4 (33.4–33.4) | 83.4 → 66.6 | 4.474–4.560 → 4.220–4.369 |

| Build | Existing click | Median click-to-frame and range in ms, base → reviewed | Median Shift-click and range in ms, base → reviewed |
| --- | --- | ---: | ---: |
| Development | Connected fill | 285.0 (278.7–287.8) → 297.1 (294.1–302.9) | — |
| Development | 3-position motif selection | 15.9 (15.4–16.8) → 16.6 (16.6–17.2) | 11.7 (10.9–12.1) → 13.5 (13.0–13.8) |
| Development | 3,455-position motif selection | 148.5 (144.7–148.8) → 148.9 (147.8–158.0) | 108.4 (106.2–134.9) → 133.8 (116.5–153.8) |
| Production | Connected fill | 100.3 (99.1–101.7) → 93.7 (89.5–95.9) | — |
| Production | 3-position motif selection | 9.2 (8.6–9.9) → 8.7 (8.7–8.8) | 5.8 (5.8–6.1) → 5.2 (5.1–5.3) |
| Production | 3,455-position motif selection | 107.0 (107.0–107.2) → 112.1 (111.6–115.2) | 79.0 (78.6–81.1) → 78.4 (78.4–78.8) |

| Build | New motif drag | Median p95 interval and range in ms | Worst interval in ms | Gesture duration range in s | Frames with visible preview |
| --- | --- | ---: | ---: | ---: | ---: |
| Development | 3-position move | 16.8 (16.7–16.8) | 16.8 | 0.772–0.788 | 45–45 |
| Development | 1,440-position overlapping move | 16.7 (16.7–16.8) | 16.8 | 0.806–0.807 | 46–46 |
| Development | 500-position two-motif duplicate | 16.7 (16.7–16.8) | 16.8 | 0.825–0.828 | 46–46 |
| Production | 3-position move | 16.7 (16.7–16.8) | 16.8 | 0.749–0.750 | 44–44 |
| Production | 1,440-position overlapping move | 16.7 (16.7–16.8) | 16.8 | 0.768–0.778 | 45–45 |
| Production | 500-position two-motif duplicate | 16.7 (16.7–16.8) | 16.8 | 0.769–0.772 | 45–45 |

All measured runs delivered their requested pointer moves and passed the geometry, hit-target, selection, and committed assignment checks. Every new drag preview was visible during the gesture, and each landing selected exactly the expected IDs. Both builds kept existing paint and Seam Offset median p95 intervals within 0.1 ms of the isolated base, in line with the established #53 frame-interval baseline. The initial implementation pass had a development Seam Offset median of 66.6 ms. The reviewed pass returned to 50.1 ms.

Connected fill was 12.1 ms slower in development and 6.6 ms faster in production. A focused repeat of the 3,455-position selection workload used the same warmup and three measured runs per build and revision. The development click median went from 164.2 to 158.8 ms and Shift-click from 105.2 to 117.5 ms. The production click median went from 105.0 to 118.9 ms and Shift-click from 74.4 to 86.4 ms. Across both passes, development Shift-click rose by 12.3–25.4 ms and production initial selection rose by 5.1–13.9 ms. All selection and deselection checks passed. [Issue #63 checkpoint](pilot-pattern-geometry.md#issue-63-implementation-checkpoint)
