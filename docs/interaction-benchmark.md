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

The runner reports browser-side pointer-down to pointer-up duration, requested and delivered move counts, and the p50, p95, and maximum gaps between consecutive browser animation callbacks through the first callback after release. The optional Seam Offset count records distinct slider readout values seen by those callbacks and can skip values between callbacks. The intervals reflect input pacing, browser scheduling, and host load. Presented frame, GPU, and physical input-to-display latency measurements require separate instrumentation.

A correctness failure exits the command with an error. Timing values are informational. The deterministic browser regressions remain part of `npm run verify`.

When #44 adds motif movement, add its concrete fixture setup, gesture, and position assertions alongside the existing workloads in the [runner](../tests/native-interactions.benchmark.mjs). Reuse the fresh-page setup and drag measurement.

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
