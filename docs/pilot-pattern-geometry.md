# Verified pilot Pattern geometry

The native creation fixture includes 3,564 physical beads, 60 Skipped Stitches, and 38 Design Rows. The reference Stringing Charts emit 3,563 beads. Karli confirmed that she strings one additional terminal bead, which is included in the native editor and Stringing Order. [Issue #51](https://github.com/bsul24/bead-chart-generator/issues/51)

The [pilot geometry fixture](../src/lib/pilot-pattern-geometry.ts) covers 95 stitches around, 38 Design Rows, 8/0 beads, and a four-row tapered bottom. The fixture gives each slot a stable one-based `row:slot` identity and stores the First-Row Marker as `1:2`. The editor and both native artworks can use the same geometry under [ADR 0003](adr/0003-preserve-explicit-native-pattern-geometry.md).

## Regular lattice and positional evidence

The embedded Design Previews provide the positional check. Fit a staggered lattice to the occupied upper rows and keep that alignment through the taper. In the 400 × 201 previews, the pitch is about 3.886 pixels between slot centers and 4.619 pixels between rows. Number slots left to right within each Design Row in the default view. Two previews independently expose all 60 gaps as light, partially transparent cells between opaque beads. One other preview colors some gap centers like the bordering beads, so it serves as a sequence cross-check using the independently traced gaps.

At that scale the default view steps the row origin about 1.09 pixels to the right for the second Design Row of each three-row block and 2.18 pixels to the right for the third, relative to the first row of the block. Each successive three-row block starts about 0.49 pixels to the left of the previous block. These measurements define the relative stagger and drift for the handoff.

| Design Row | Regular lattice slots | Left Skipped Stitch slots | Right Skipped Stitch slots | Beads on regular lattice |
| --- | ---: | --- | --- | ---: |
| 35 | 95 | 35, 40, 45 | 83, 88, 93 | 89 |
| 36 | 95 | 34–35, 39–40, 44–45 | 82–83, 87–88, 92–93 | 83 |
| 37 | 96 | 34–36, 39–41, 44–46 | 82–84, 87–89, 92–94 | 78 |
| 38 | 95 | 33–36, 38–41, 43–46 | 81–84, 86–89, 91–94 | 71 |

Spiral Compensation adds Slot 96 in Rows 1, 4, 7, and every third row through Row 37. The 12-row prototype adds its extra taper slot in the second taper row. The 38-row pilot adds it in the third. In the pilot, the first gap moves one slot left between Rows 35 and 36 and keeps that start in Row 37. The fixture lists the observed slots directly.

Each gap has two structural Indicator Beads, one immediately before it and one immediately after it in the same Design Row. This matches the designer’s description of the paired decrease cues and the colored boundaries in Rows 35–37. In Row 38, neighboring gaps within a corner share their bordering bead. There are 12 distinct Indicator Beads in each of Rows 35–37 and eight in Row 38. The uniform paint across Row 38 leaves the roles indistinguishable by color there. The traced gaps and the paired-decrease rule determine those positions.

## Traversal and First-Row Marker

After tracing the gaps, read the remaining bead centers from left to right within each Design Row. Compare the rows from top to bottom with the numbered Crochet Rows in the instruction export. Classify the colors using each reference’s Original swatches, then compare the trace with the expanded Bead Groups. All 38 expanded rows match the regular lattice in the two original instruction references. Those exports contain 3,563 ordered beads, including 71 in Row 38. The 3,623 regular-lattice slots include the 60 Skipped Stitches. The follow-up confirms that the exports omit the terminal bead.

Both exports draw the First-Row Marker outline around the second singleton group in Crochet Row 1. With the verified traversal, that is Slot 2 of Design Row 1. The initial two beads share a color in those exports. The asymmetric 95-stitch prototype at the same Row 1 compensation phase independently shows that the second visible slot is the second strung bead. [Prototype marker check](prototypes/native-authoring-geometry.md#earlier-reference-checks)

The [fixture tests](../src/lib/pilot-pattern-geometry.test.ts) check the exact Skipped Stitch slots and Indicator Beads independently of the sequence. The synthetic paint distinguishes both ends of Row 1, both taper corners, and the shared border beads in Row 38. The assertions check the marker identity, the ordered landmarks, each Crochet Row’s bead count, and the full count.

## Terminal Bead evidence

| Source | What it establishes |
| --- | --- |
| Reference observation | Two follow-up Stringer PDFs emit 71 Row 38 beads and 3,563 ordered beads. The Editor, Visual Preview, and Shopping List account for the extra bead. In the red experiment, the Editor and Shopping List show 108 red beads and the instructions account for 107. The extra center lies below the default bottom edge, moves with the spiral wrap, and changes color with the bottom boundary in the observed palette change. |
| Karli-confirmed crochet requirement | She strings the extra physical bead at the end of Row 38. Row 38 has 72 physical beads, and the native pilot has 3,564. |
| Native product decision | Preserve a separate Position ID, explicit placement, and the modeled end contact with `38:95` at every Seam Offset. #57 supersedes #51’s independent terminal painting decision with linked coloring. |
| Open reference and physical questions | The palette change leaves independent editing in Bead-n-String unverified. Screen adjacency to `38:1` and `37:1` at offset 2 leaves physical contact with those beads unverified. |

The short-fixture experiment originally left the glyph’s identity open. The #51 follow-up resolved the omission for the full pilot. Keep private captures and designer exports in the ignored local `docs/examples/` directory. Use synthetic fixtures to pin placement, paint, traversal and contact behavior. [Earlier finding](prototypes/native-authoring-geometry.md#earlier-reference-checks) · [Issue #51](https://github.com/bsul24/bead-chart-generator/issues/51) · [Domain regressions](../src/lib/native-pattern.test.ts) · [Browser regressions](../tests/outline-editor.browser.mjs)

## Canonical representation

| Property | Implementation |
| --- | --- |
| Identity and ownership | Append `38:96` to the ordered slots of Design Row 38. Keep all existing IDs and the First-Row Marker at `1:2`. The corrected geometry contains 3,624 positions across 38 Design Rows. |
| Placement | Version 2 saves `terminalPlacement: { id: "38:96", latticeRow: 39, latticeSlot: 95 }`. Relative to `38:95`, Test B displays the unshifted center about 0.29 column right and one band down. The [approved Designer projection](#round-five--visual-preview-placement) displays it one-third column right and one band down. The editor projects it with the regular lattice and includes its center in the bounds. The regular Row 38 run has 95 slots. |
| Structural role and color | The terminal is an ordinary paintable bead. Slot `38:95` borders the last Skipped Stitch and retains its Indicator Bead role. Native Patterns store the terminal’s Swatch by its own ID. Linked color edits include it with the rest of the group. Blank Patterns and upgraded copies start with an unassigned terminal. |
| Traversal | Emit `38:96` once, after `38:95`, as physical bead 72 of Row 38 and position 3,564 in canonical Pattern traversal. It is the first bead worked within Row 38. In Karli’s final pre-strung batch, she strings Rows 38 through 35 and starts crocheting at the end of Row 35. [Confirmed Worksheet workflow](prototypes/native-artwork-45.md#confirmed-workflow) |
| Artwork and quantities | The normalized coordinates, canonical Stringing Rows and Stringing Quantities are available from the same saved design. #45 uses them for the Visual Preview and Stringing Charts. An unassigned terminal is visible in the editor, and final native export requires its Swatch under ADR 0002. |

The right corner has four unique Indicator Beads at Slots 80, 85, 90 and 95. The left corner has four at Slots 32, 37, 42 and 47. The terminal and the other ordinary final-row beads share the Swatch after a linked edit and retain their ordinary role. Karli chose Combined by default and approved Broken out with `(4)IB` per corner as an option. Both follow normal section grouping. [Row 38 presentation](prototypes/native-artwork-45.md#row-38-presentation)

## Seam Offset and connected fill

The production baseline at #60 approval uses the Test B projection. [Round five](#round-five--visual-preview-placement) supersedes its display pitch, drift and rectangular targeting. The measured lattice remains the basis for canonical contacts. For a one-based lattice row `r` and slot `s`, let `i = r - 1` and let `w` be 1 when `s <= cut` and 0 otherwise. The display band is `i + w`. The horizontal bead center, in units of bead pitch, is `s - 1 - cut + 95*w + (4.8*(i % 3) - 2.1*floor(i/3) + 4.8*w)/16.55`. The display band pitch is `19.67/16.55` times the horizontal pitch. The slider uses cuts 0–94. Tests also cover reference cut 95. [Projection](../src/lib/native-spatial-map.ts) · [Test B prototype](prototypes/native-authoring-geometry.html#L206)

The view projects each position once and keeps its canonical ID through painting and keyboard navigation. A display band can contain runs owned by two Design Rows. Its gutter lists the contributing Design Rows in visible order. The baseline drag hit map groups cells by projected band and run, with current viewport clipping and scroll position. A stroke previews once per frame and commits on release. Changes to the projection or cell size cancel an active stroke. Some version 1 backups contain different compensation phases. Where the measured offsets would overlap their cells, the editor moves the later display run enough to keep the hit areas usable.

Connected fill uses contacts from the normalized lattice and the join between regular lattice edges. For the join, the wrap translation moves the regular lattice one band down and one circumference plus the wrapped stagger to the right. This calculation precedes any display spacing adjustment for alternate compensation phases. Fill follows `1:96` to `2:95` and reaches `2:1` through contacts such as `1:1`. [Fill](../src/lib/native-pattern.ts) · [Stringing Quantities](../src/lib/native-artwork.ts) · [Structure and view decision](adr/0001-separate-crochet-structure-from-color-and-view.md)

The Terminal Bead’s modeled end contact at `38:95` immediately precedes it in Stringing Order. An ordinary connected fill stops at structural Indicator Beads and Skipped Stitches. When it reaches an ordinary final-row bead, the edit includes the full linked group. A fill seeded on a linked member applies just the linked edit. Only the original region’s matching-color spatial contacts extend the flood.

For #44, resolve screen targets to canonical IDs with the projected coordinate map. Derive connectivity and translated placement from the canonical lattice and spiral seam. Equivalent moves resolve to the same Position IDs at different Seam Offsets. Validate that the retained placement preserves the motif shape and internal contacts through the stagger and Spiral Compensation before changing paint. The Terminal Bead keeps its canonical ownership and modeled contact. [Motif editing requirements](native-authoring-discovery.md#motif-editing-requirements) · [Projection](../src/lib/native-spatial-map.ts)

## Linked coloring

Karli confirmed that one linked color covers all structural Indicator Beads and all physical beads in the final Design Row, including the Terminal Bead. The corrected pilot has 108 distinct members: 44 structural Indicator Beads and 72 final-row beads with an overlap of eight. Membership uses canonical roles and final-row ownership at every Seam Offset. New Patterns begin with the group unassigned. [Issue #57](https://github.com/bsul24/bead-chart-generator/issues/57)

V1 and V2 retain their per-position ordinary paint and shared structural Indicator Bead assignment. Opening, restoring, or creating an upgraded copy can show mixed colors or a mixture of assigned and unassigned members. The editor identifies the mixed group and lets the designer normalize it using a linked edit. The saved revision retains the authored colors until the designer saves the edit.

For #44, record the complete linked edit in the same history action as the triggering stroke or fill. Undo must restore the exact prior assignments, including mixed legacy assignments. Keep linked positions outside motif selection, placement writes, and background restoration. The final canonical Design Row marks the lower clipping boundary, including when the view shows that row in multiple display bands. Clip targets on or beyond this boundary and preserve the entire row. Reject a placement if any retained target hits an internal Skipped Stitch or another Linked Color Group position. [Motif movement](https://github.com/bsul24/bead-chart-generator/issues/44)

For #45, derive IB grouping and notation from structural roles and read colors from the saved revision. Ordinary final-row beads keep their role and each physical bead counts once. A saved mixed final row remains a valid authored layout. [Native artwork](https://github.com/bsul24/bead-chart-generator/issues/45)

## Persistence and rollout

Version 1 saves and backups retain their exact geometry and paint. Version 2 stores and validates the terminal’s identity, lattice placement, final-row ownership, traversal position and ordinary bead role. A mixed library keeps a version per record, so the original can still produce version 1 backups. The version 1 format records regular row lengths of width or width plus one. The terminal is identified by explicit version 2 placement.

| Event | Result |
| --- | --- |
| Open, restore or back up an existing version 1 Pattern | Recover exact saved geometry, assignments and unassigned positions, Swatches, Indicator Bead assignment, marker identity and visibility. An exact legacy pilot displays its 71-bead final row and offers **Upgrade as a copy**. |
| Start a corrected pilot | Create the 3,564-bead geometry with the terminal unassigned and save the new representation as version 2. |
| Upgrade an eligible legacy pilot | Require the exact legacy pilot dimensions, row lengths, IDs, roles, gaps and marker identity. Copy the working design and add unassigned `38:96`. Preserve the source revision and its backup. Other shapes remain editable as saved. |
| Save the upgraded copy | Recheck the original revision and eligibility under the cross-tab lock and write the library atomically. The copy receives its own name and revision. A version 2 library prevents writes from the older app. |
| Cancel, fail or encounter a concurrent change | Cancellation leaves the session and library intact. Read, validation or write failure leaves the prior library and working edits recoverable. A stale source can be reopened at its current revision and upgraded. A late result stays tied to the initiating editor session. |
| Restore a version 2 backup | Restore exact geometry, terminal placement and assignment from the file alone. Apply the existing copy or explicit replacement behavior for name collisions. A malformed terminal or unsupported version leaves the current editor and library intact. |

The automated projection sweep covers cuts 0–95 and checks 3,624 distinct centers per cut. Browser tests cover painting across shifted runs, terminal hits, scroll and resize, fill identity and persistence recovery. [Domain regressions](../src/lib/native-pattern.test.ts) · [Browser regressions](../tests/outline-editor.browser.mjs) · [Saved geometry decision](adr/0003-preserve-explicit-native-pattern-geometry.md)

## Issue #51 resolution and acceptance

Bill and Karli manually accepted the corrected pilot geometry and the optimized Seam Offset interaction. The wrapped run moves down a display band, the artificial interior gaps are gone, and the canvas updates continuously while dragging. The final slider position matches the displayed bead positions and their hit targets.

The corrected pilot strings the Terminal Bead `38:96` once at the end of Row 38, bringing the Pattern to 3,564 physical beads. Version 1 Patterns and backups still open as saved. An eligible pilot can be upgraded as a separate version 2 copy, with the terminal unassigned and the original preserved.

At #51 acceptance, `npm run verify` passed 159 unit tests and 45 Chromium browser tests, plus lint, the production build, and the glyph check. In the #51 profiling run, two full slider sweeps per build on the 95 × 38 Pattern rendered all 94 offset changes. The p95 frame interval fell from 350–383 ms to 50 ms in development and from 233 ms to 33 ms in production. Some headless production frames still exceeded a 60 Hz frame budget. Use the [reusable benchmark](interaction-benchmark.md) for future same-machine comparisons.

Countable Skipped Stitch placeholders are tracked in [#52](https://github.com/bsul24/bead-chart-generator/issues/52). The approved retrospective improvements are tracked in [#53](https://github.com/bsul24/bead-chart-generator/issues/53). Motif movement remains with [#44](https://github.com/bsul24/bead-chart-generator/issues/44), and native artwork and final-row Worksheet notation remain with [#45](https://github.com/bsul24/bead-chart-generator/issues/45).

## Issue #53 restart checkpoint

- Base SHA `f7ed07bf8e9a81b68e73adb8b4ad306254d37955`. The working tree has uncommitted benchmark, test helper, and documentation changes.
- Approved decisions and superseded evidence. [Issue #51 acceptance](#issue-51-resolution-and-acceptance) · [Terminal Bead evidence](#terminal-bead-evidence) · [Earlier short-fixture finding](prototypes/native-authoring-geometry.md#earlier-reference-checks)
- Last verification passed `npm run verify` with 159 unit and 45 Chromium tests, lint, build, and the glyph check. Both benchmark workloads passed again in both modes after review. [Benchmark baseline](interaction-benchmark.md#baseline-on-the-current-editor)
- Next check is human review of the uncommitted changes.

## Issue #52 restart checkpoint

- Base SHA `2e119bfc066cbe515a2f2dfbb311ebb4750d1312`. The working tree has uncommitted canvas CSS, browser regression coverage, and this checkpoint. [Issue #52](https://github.com/bsul24/bead-chart-generator/issues/52) · [Issue #51 acceptance](#issue-51-resolution-and-acceptance) · [Earlier short-fixture finding](prototypes/native-authoring-geometry.md#earlier-reference-checks)
- The existing Skipped Stitch cells get hollow bead outlines when the canvas renders. Seam Offset moves those cells with their existing display runs. Painting across a placeholder can reach the next bead, and keyboard navigation continues to skip the locked cell.
- The focused Chromium regression failed on the old hatch and passed with the hollow outline. `npm run verify` passed 159 unit and 46 Chromium tests, lint, the production build, and the glyph check. The focused Chromium regression and lint passed again after review strengthened the shifted appearance check.
- Standards and scope review findings are resolved. The remaining check is Karli's visual acceptance in the native editor.

Two benchmark passes before and two after ran on the same Ubuntu 24.04 WSL2 machine with an Intel Core i7-8700K, Node 24.18.0, Vite 8.3.8, Playwright 1.64.1, and headless Chromium 156.0.8078.4. Each pass used the standard 1920 × 1080 viewport at device scale 1 and the same 95 × 38 pilot, with one warmup and three measured runs per gesture and mode. [Workloads and checks](interaction-benchmark.md#workloads-and-checks)

| Build | Gesture | Median run p95 per pass, before → after | Worst interval, before → after | Gesture duration range, before → after |
| --- | --- | ---: | ---: | ---: |
| Development | Drag painting | 16.7 / 16.7 → 16.7 / 16.8 ms | 16.8 → 16.8 ms | 0.93–1.06 → 0.99–1.32 s |
| Production | Drag painting | 16.7 / 16.7 → 16.7 / 16.7 ms | 16.8 → 16.8 ms | 0.758–0.771 → 0.758–0.773 s |
| Development | Seam Offset | 50.1 / 50.1 → 50.1 / 50.1 ms | 116.7 → 116.7 ms | 6.38–6.79 → 6.48–6.73 s |
| Production | Seam Offset | 33.4 / 33.4 → 33.4 / 33.4 ms | 66.7 → 83.3 ms | 4.31–4.57 → 4.42–4.60 s |

Development drag inputs took longer to complete in some post-change runs, with individual p95 and maximum frame intervals within 0.1 ms of baseline. Development Seam Offset p95 ranged from 50.0–66.7 ms before and 50.1–66.6 ms after. Production Seam Offset p95 was 33.4 ms in every run, with one longer maximum interval after the change. Animation callback intervals measure browser scheduling and input pacing.

Every paint stroke delivered 45 moves and committed all 91 expected positions. Every slider sweep delivered 94 moves, ended at cut 94, kept the expected wrapped geometry and seeded paint, and passed all three pointer-hit checks.

## Issue #57 implementation checkpoint

Base SHA `bbe0022de2aa710fe42e96a2ef217ff878c18c06`. The working tree was clean before implementation. [Approved linked coloring and legacy exception](https://github.com/bsul24/bead-chart-generator/issues/57) · [Earlier terminal decision superseded for paint](#terminal-bead-evidence).

| Event | Transition and visible result |
| --- | --- |
| Begin or extend a paint stroke | Capture the active Swatch and track canonical hits. Any linked hit previews the selected Swatch on the full group. The saved revision and committed assignments stay intact. |
| Release a stroke | Sample the final segment and commit all its hits and the full linked group in one edit. Clear the preview and pointer capture. |
| Cancel, lose capture or focus, change canvas geometry, or leave the editor | Clear the pending stroke and preview. The committed assignments become visible again, and another stroke can start. |
| Activate a bead by keyboard or touch, or choose the Indicator Bead Swatch | Commit one edit. A linked target or the Swatch control recolors the full group. |
| Fill | A connected fill seeded on a linked bead recolors the group. A fill seeded elsewhere follows the existing matching-color spatial region and expands to the whole group if it reaches an ordinary final-row bead. Remote linked members do not extend the flood. Fill all colors every physical bead. Invalid targets and Swatches leave the Pattern intact. |
| Open or restore mixed assignments | Display the authored colors and identify the mixed group. A deliberate linked edit makes it uniform in the editor. Saving replaces the saved revision through the existing save flow. Closing or reopening without saving leaves the saved colors intact. |

The uncommitted diff covers the domain edit, editor preview, regression tests, benchmark, and documentation. The focused domain test reproduced the partial Terminal Bead edit on the base. Standards and scope review findings are resolved. `npm run verify` passed 160 unit tests, 47 Chromium tests, lint, build, and the glyph check. Both before-and-after comparisons passed all correctness checks in both build modes, and the final focused Chromium drag test passed. The remaining check is Karli’s acceptance in the editor. [Benchmark results](interaction-benchmark.md#issue-57-linked-color-comparison) · [History guidance in #44](https://github.com/bsul24/bead-chart-generator/issues/44) · [Artwork guidance in #45](https://github.com/bsul24/bead-chart-generator/issues/45)

## Issue #62 implementation checkpoint

Base SHA `579921359750629c20d22b9eb9340930b56b1483`. The working tree was clean at handoff. [Approved slice #62](https://github.com/bsul24/bead-chart-generator/issues/62) · [Parent requirements #44](https://github.com/bsul24/bead-chart-generator/issues/44) · [Editing session #61](https://github.com/bsul24/bead-chart-generator/issues/61)

| Event | Transition and visible result |
| --- | --- |
| Click a selectable bead | Derive its component from current committed assignments and replace the selected Position IDs. |
| Shift-click a selectable bead | Remove the component if all its IDs are selected, or add the full component otherwise. |
| Activate an excluded bead or click empty canvas | Clear selection on a plain click. Keep the current selection on Shift-click. |
| Change background letters | Clear the current highlight. The next click uses the new designation. An empty designation allows every assigned ordinary bead outside the Linked Color Group. |
| Commit a bead assignment change, including through Undo or Redo | Advance the session's bead assignment revision and clear the active highlight. Keep background choices. A fresh selection uses the current committed assignments. |
| Change the view, save, commit a visual edit, or attempt a no-op | Keep the background choices and selected Position IDs. Choices for Swatches absent from the current Pattern are hidden. |
| Replace the editing session | Start with empty background choices and selection. A failed or canceled replacement keeps both. |

Selection and background events stay in the editor alongside Seam Offset. They leave the saved data and both history branches intact.

For a successful move or duplicate, #63 can explicitly replace the editor selection with `{ revision: nextSession.beadAssignmentRevision, positions: landedIds }`, using the session returned by `commitNativeEdit` for the accepted placement. Publish the next session and that selection together for the active editor so the landed IDs are tied to the exact committed assignments. A successful placement with identical assignments uses the current revision. A canceled, rejected, or fully clipped placement keeps the source selection. Later assignment changes, including Undo and Redo, invalidate the landed highlight. [Placement slice #63](https://github.com/bsul24/bead-chart-generator/issues/63)

The spatial map uses the normalized lattice and spiral join to compute canonical contacts for connected fill and motif detection. Arrow keys use the fitted display bands. The browser adapter measures those bands and runs, clips captured paint samples to the visible scroller, and resolves each sample through the map. A shift in the display keeps the same canonical Position IDs. [Spatial map](../src/lib/native-spatial-map.ts) · [Browser adapter](../src/lib/native-canvas-hit-test.ts)

The working tree contains the uncommitted #62 implementation, tests, and profiling notes. Standards review identified a selection ring that covered the First-Row Marker border. The marker now has a separate inset selection ring, and Chromium verifies both cues. Follow-up review reproduced stale highlights after paint, Undo, and Redo. The bead assignment revision now covers pointer and keyboard paint, connected and whole-Pattern fill, linked recoloring, and history navigation through the same committed edit paths. Save, Swatch appearance, and First-Row Marker visibility preserve the revision. After the lifecycle fix, `npm run verify` passed 170 unit tests, 53 Chromium tests, lint, build, and the glyph check. The interaction benchmarks passed in both build modes before the lifecycle correction. Human acceptance and commit approval are pending. [Benchmark results](interaction-benchmark.md#issue-62-spatial-mapping-and-motif-selection)

## Issue #63 implementation checkpoint

Base SHA `2769303b57f48d1c766be5e92f3db0539d612d6e`. The working tree was clean before implementation. The approved placement requirements supersede the earlier edge and ordinary-bead collision rejection. [Placement slice #63](https://github.com/bsul24/bead-chart-generator/issues/63) · [Approved decisions #44](https://github.com/bsul24/bead-chart-generator/issues/44) · [Selection #62](https://github.com/bsul24/bead-chart-generator/issues/62) · [Benchmark #53](https://github.com/bsul24/bead-chart-generator/issues/53)

| Event | Transition and visible result |
| --- | --- |
| Press a selected bead | Track the pointer against the committed source. A press and release without a drag retains ordinary click behavior. Duplicate arms the same drag gesture for copying. |
| Move the captured pointer | Show the translated footprint, overwrite indicators, clipping count, or the blocking reason. The drag uses the current view for pointer measurement and canonical geometry for placement. |
| Release with a valid placement | Consume the validated result once and select its landed IDs. Record one history action when assignments change. A successful duplicate returns to move mode. |
| Release blocked or fully clipped | Clear the preview, report the outcome, and keep the source selection and both history branches available for retry. |
| Escape, lost capture, blur, view geometry change, or another edit | Cancel the preview and preserve any source selection still valid under #62. Opening a fresh editing session resets the placement controls. |
| Undo or Redo, then select again | Restore exact committed assignments. Assignment changes clear the selection. Fresh selection derives components from those assignments. |

Focused domain and Chromium regressions cover overlapping movement and duplication, clipping at both boundaries, a shifted lower boundary, internal protected destinations, retry, and exact history. A pilot-wide sweep preserved retained ordinary bead contacts for one-band shifts in both directions and three-column displacements across the seam. The Chromium seam regression lands an asymmetric motif on the same IDs at cuts 0 and 3.

**Alternate compensation review case.** Restore the supported five-stitch V1 fixture with row lengths 5/6/5/6. At Seam Offset 0, select the pair `2:4` and `2:5` and drag one pitch right. The canonical join places `1:1` at the same unrolled coordinate as `2:6`. Both can preserve a contact to `2:5`, and the editor displays the runs separately. The drop reports an ambiguous destination and keeps the source selected. The same ambiguity can affect clipping. In a five-stitch V1 Pattern with rows 6/5/5/6/6, moving `3:5` and `4:6` down one band sends the first to `4:6`, while the second has an ambiguous target shared by ordinary `4:1` and final-row `5:6`. The drop is blocked. Choosing a candidate would need a placement rule for ambiguous explicit geometry. [Focused domain regression](../src/lib/native-motif-placement.test.ts)

**Standards review.** Selection and its accepted placement now update together in the workspace using the actual session returned by the edit. Keyboard activation that changes the selected component cancels an in-progress drag. The related paths for undo and redo, fill, linked recoloring, visual edits, and Seam Offset and Cell size changes were checked for cancellation and selection lifecycle.

**Spec review.** The effective Restore with value uses the available Swatches for the control and the drag, including after Undo. The preview marks changed assignments inside and outside the source footprint, including in blocked previews. The alternate compensation case remains for product review.

The reviewed implementation, focused tests and benchmark remain in the working tree. `npm run verify` passed 177 unit tests, 58 Chromium tests, lint, the production build and the glyph check. The isolated base and reviewed editor passed the full development and production interaction benchmarks. The standards and spec fixes passed focused Chromium verification and follow-up review. The open product check is the ambiguous drop on alternate V1 compensation geometry. [Benchmark results](interaction-benchmark.md#issue-63-motif-placement-comparison)

## Issue #67 implementation checkpoint

Base SHA `382c04557dab25a983f7dd96512f6f0ba8710e77`. The working tree was clean at handoff. This slice consolidates the selection rules documented in #62 and #63. [Approved issue #67](https://github.com/bsul24/bead-chart-generator/issues/67)

| Event | Transition and visible result |
| --- | --- |
| Activate a position | Resolve its component against current assignments and background choices. Plain activation replaces or clears the footprint. Shift activation adds or removes a component. An armed Duplicate survives a plain activation of the identical footprint and a Shift activation with no component. |
| Change a background choice | Clear selection and Duplicate. Reconcile the Restore with choice and keep both history branches. |
| Commit an edit, Undo, or Redo | If the assignment revision advances or the geometry changes, clear selection and Duplicate. Keep background and restoration choices. Save, view changes, visual edits, and no-ops preserve the footprint and arming. |
| Choose Restore with, or change its Swatch availability | Keep the footprint and arming. If the chosen letter is unavailable, show Unassigned while retaining the underlying choice. A move prepared with a different effective restoration letter expires. |
| Replace the editing session | Reset selection, Duplicate, background, and restoration choices. |
| Cancel, block, or fully clip a drag | Keep the footprint and arming available for retry. |
| Release an accepted placement | Publish the committed Pattern with the exact landed IDs and disarm Duplicate. Create one history entry for a changed Pattern. Keep Undo and Redo for a footprint-only landing. Ignore a placement prepared for stale inputs. |

The working tree contains the uncommitted implementation and review fixes. Spec review led to one Duplicate eligibility query for the button and arming transition. Standards review clarified the preview type and the restoration lifecycle. Follow-up review checked selection and cancellation across paint, fill, linked recoloring, Undo and Redo, saves, session replacement, and view changes.

The focused run passed 20 tests across the transition, session, and placement modules. `npm run verify` passed 184 unit tests, 58 Chromium regressions, lint, the production build, and the glyph check. Both full benchmark runs and the filtered repeats passed. The runner also rejected an unknown workload name with the available names in the error. Spec and standards follow-up found no open implementation findings. The changes are ready for human review. [Benchmark results](interaction-benchmark.md#issue-67-selection-transition-comparison)

## Designer bead placement and targeting

### Round five · Visual Preview placement

**Karli approved round five for [#60](https://github.com/bsul24/bead-chart-generator/issues/60).** The interlocking edges depend on the placement and rotation together. Use the [default Visual Preview layout](prototypes/native-artwork-45.md#round-four--rotated-rectangles) in the Designer. This supersedes the [Test B display projection](#seam-offset-and-connected-fill), the fixed rectangular hit cells and [rounds one through four](#superseded-designer-comparisons).

Center an upright 8.43364 × 12.74252 rectangle with corner radius 0.75 on each projected position. Rotate 31.2° clockwise about its center, top leaning right. Ordinary colored faces have no outline. Keep horizontal pitch 10, vertical pitch 11 and the exact 10/3 stagger in the same units. Scale all dimensions together at each Cell size. Use the [approved defaults](../src/lib/native-artwork-settings.ts) independently of custom Artwork settings. The [print renderer](../src/lib/native-visual-preview.ts), lettering, rulers and exported files stay unchanged.

For the pilot, let `r, s` be the one-based lattice row and slot, `cut` the Seam Offset and `w` equal 1 when `s <= cut`, otherwise 0. Measure centers relative to the unshifted first center, before viewport translation and uniform scaling.

```text
band = r - 1 + w
phase = band % 3
wrap = w * (95 + (phase == 0 ? 1 : 0))
x = 10 * (s - 1 - cut + wrap) + phase * (10 / 3)
y = 11 * band
```

At zero offset the phase cycles 0, ⅓, ⅔ column without drift. Keep full precision. The wrapped prefix moves down one band and continues that band's phase. The extra column at the reset accounts for Spiral Compensation. Retain distinct, reachable positions for alternate legacy compensation phases. The Terminal Bead uses lattice position (39, 95) and remains `38:96`.

Only screen placement, input mapping and overlay drawing change. Preserve explicit saved geometry, IDs, roles, linked coloring, canonical contacts, connected fill, motif membership and validation, history, traversal and quantities. Keep the [structure/view boundary](adr/0001-separate-crochet-structure-from-color-and-view.md) and [saved geometry](adr/0003-preserve-explicit-native-pattern-geometry.md). Visible neighbors do not establish physical contact.

| Event | Expected behavior |
| --- | --- |
| Open, restore or switch Pattern | Derive the view from the current geometry, Seam Offset and cell size. Discard stale targets and previews. Show assigned faces, unassigned dots, locked hollow Skipped Stitches, Indicator Beads, the Terminal Bead and First-Row Marker. Keep labels, guide, focus and selection legible. |
| Click, touch, paint or select | Resolve the rotated face by ID, including tips crossing a band or column edge. Use the same boundary for interpolated samples during capture. Gaps and locked positions receive no paint. Respect the gutter, clipping and current scroll. Arrow keys follow projected neighbors and skip locked positions. |
| Shift the seam, resize or scroll | Reproject or remeasure as needed. Cancel gestures invalidated by projection or size changes and clear stale overlays. Preserve committed paint and selected IDs. Scroll updates viewport targeting and overlay alignment. View changes add no history. |
| Move or duplicate | Snap the translated anchor against the same rotated lattice. Draw the actual footprint, overwrite, blocked and clipped cues on those faces. Preview and release must agree on the canonical destination IDs. Apply [motif rules](native-authoring-discovery.md#placement). A valid change is one history action. Cancellation or rejection leaves paint and history intact. |

### Superseded Designer comparisons

The first two rounds explored silhouette and packing inside or across fixed cells. The third tried horizontal rectangles. The fourth restored upright faces but kept the old stagger. None reproduced the approved interlock. Local evidence in `docs/prototypes/` includes `bead-face-prototype.png` and `bead-face-round-2.png` through `bead-face-round-4.png`. These trials no longer define acceptance criteria.

### Round five verification

The 6× comparison used synthetic Design Rows 11–19, Slots 2–10 at Seam Offset 0. The left panel isolated the original SVG rectangles without letters. The right rendered the Designer's projected bands and slots. Both panels kept the same initial paint while the separate editable copy changed.

- Chromium compared all 81 faces by Position ID. Fills and dimensions matched. The maximum difference across the frame-relative screen transform components was below 0.00003 at 6×. All 3,564 projected physical centers at offset zero matched the SVG within 0.000000000001 layout units. All 95 offsets retained 3,624 IDs, continuous band spacing and the expected third-column phase.
- A later row initially intercepted tips from above. Made the rows transparent to pointer input and tested the SVG faces directly. Center and four off-center probes passed at Small through Extra large and offsets 0, 1 and 94. At offset 1 a projecting tip painted 21:11 without affecting 21:12, a drag painted 21:12–16 and keyboard navigation skipped 35:35. Gaps between faces are inactive.
- In development Chromium at 1320 × 870, Large and offset 0, dragged 41 selected beads from `5:6` toward `5:15` in 18 pointer moves after one warmup. Move times were 328/346/329 ms, with 12 overwrites and all 41 selected after Escape. A separate drop verified both colors and selection. A diagonal move from 5:6 landed on 8:15 at offsets 0, 1 and 94.

### Issue 60 restart checkpoint

- **Approved, ready for implementation.** [#60](https://github.com/bsul24/bead-chart-generator/issues/60) · [Decision](#round-five--visual-preview-placement) · [Superseded trials](#superseded-designer-comparisons) · [Prototype results](#round-five-verification).
- Base `d0d537aa1db8ec6d906fabce8398f57a6c6ebc7b` on `main`. Uncommitted changes in this spec, `docs/native-authoring-discovery.md` and `docs/prototypes/native-artwork-45.md`. No production changes or staged files.
- The local primary source is untracked in `docs/prototypes/`. Run `node docs/prototypes/bead-face-prototype.mjs` and open [the comparison](http://127.0.0.1:5160/). Keep the runner, companion JSX and CSS, `preview-face.jsx` and all five synthetic sheets including `bead-face-round-5.png` together. No branch capture or commit has been authorized. Keep this throwaway code out of production. Private references stay local.
- The focused Chromium checks above passed after correcting tip interception. The development drag sample is a smoke check. Next capture the unchanged baseline with the [#53 benchmark](interaction-benchmark.md), then pin projection and hit behavior in regression tests. Check the same diagonal move at offsets 0, 1 and 94, all sizes, linked paint, alternate legacy layouts, duplication and history. Update obsolete presentation expectations while keeping canonical assertions. Run `npm run verify` and repeat affected benchmarks on the same machine in development and production. Review the uncommitted implementation at normal editing sizes before seeking commit approval.

### Issue 60 implementation checkpoint

Base `d0d537aa1db8ec6d906fabce8398f57a6c6ebc7b`, branch `feat/60-slanted-designer-beads`. Uncommitted source, browser and projection tests, benchmark checks and documentation include the three original handoff edits. [Approved placement and transitions](#round-five--visual-preview-placement) · [Superseded comparisons](#superseded-designer-comparisons) · [Issue #60](https://github.com/bsul24/bead-chart-generator/issues/60). The local prototype files mentioned in the approval checkpoint were absent in this checkout. The regression uses the default Visual Preview renderer directly.

At 1366 × 900 and Standard size, checked the labels, guide, taper, marker, empty positions and an 84-bead move. Chromium matched the 81 enlarged faces and landed the 41-bead diamond at all three cuts. Review caught a legacy run shift that sent a drop on 1:2 to 1:3. The new test verifies both directions. Also checked move and duplicate, blocked and clipped drops, selection contrast, marker focus, primary touch ownership, canceled touches and changes to Cell size and Seam Offset.

Final `npm run verify` passed 220 unit tests, 94 Chromium tests, lint, production build and the glyph check. The all-center comparison covers all 3,564 physical beads, and the offset sweep retains all 3,624 positions. The first clipping optimization left visible tips outside the browser hit area. Padded runs fixed the regression at all four sizes. Independent standards and spec reviews found no remaining issues after the fix. [Interaction results](interaction-benchmark.md#issue-60-slanted-designer-beads) cover all nine workloads in development and production. Review the slower Seam Offset, selection and paint durations during human acceptance. No commit, push or issue closure. Next step is human review and commit approval.

### Issue 60 touch follow-up

Base `d0d537aa1db8ec6d906fabce8398f57a6c6ebc7b`. The round-five implementation remains uncommitted. Chromium reproduced the report at Extra large and Seam Offset 94. At the upper-right tip of `21:30`, the actual contact hits that face while Chromium targets `21:31` for default focus and scrolling. Center drags pass for Move and Duplicate. Tip drags capture on `21:30` and then receive `pointercancel`. [Issue #60](https://github.com/bsul24/bead-chart-generator/issues/60)

| Event | Transition and visible result |
| --- | --- |
| Activate a face by touch | Resolve the original contact and focus that position for the same activation that paints, fills, or selects it. |
| Drag an eligible selected face | The active contact owns the gesture from center or tip. Move and Duplicate preview the translated selection and commit the landing on release. Touches starting outside an eligible selection can still scroll. |
| Cancel or invalidate the contact | Clear the gesture and preview. Preserve assignments, selection and Duplicate arming for retry. |

The Chromium regressions use Playwright's touchscreen for the tap and Chromium's touch input protocol for the drag. The drag sends six moves from `21:30` toward `21:36`. It checks the preview, the landed selection and the assignments at both ends. The Duplicate tip case also checks cancellation, retry and scrolling from an unselected bead. [Browser regressions](../tests/outline-editor.browser.mjs)

In development on Ubuntu 24.04 WSL2, Core i7-8700K, Node 24.18.0, Vite 8.3.8 and Chromium 156.0.8078.4 at 1150 × 900, a before-and-after trace measured pointerdown to pointerup or pointercancel. Each cell reports one gesture. Durations include input dispatch and the preview check and serve as a correctness smoke check.

| Gesture | Before | After |
| --- | --- | --- |
| Move from center | 138 ms, landed | 201 ms, landed |
| Move from tip | 38 ms, canceled | 282 ms, landed |
| Duplicate from center | 150 ms, landed | 214 ms, landed |
| Duplicate from tip | 51 ms, canceled | 283 ms, landed |

The touch fix and regressions are uncommitted on `feat/60-slanted-designer-beads`. Review checked gesture ownership, touch cancellation, selection and color assignments on release, and ordinary panning outside the selection. `npm run verify` passed 220 unit tests, 101 Chromium tests, lint, the production build and the glyph check. The next step is human review of the working tree.

### Issue 60 adjacent tip panning

With `21:30` selected at Extra large and Seam Offset 94, a contact on the upper-right tip of unselected `21:29` should pan. Keep the selected footprint, assignments, and any armed Duplicate while the browser scrolls. A contact on the selected face still owns its Move or Duplicate gesture through release or cancellation. Tap activation still uses the original face for painting and focus. [Issue #60](https://github.com/bsul24/bead-chart-generator/issues/60)

The browser retargets the touch to `21:30` even though a point hit test returns `21:29`. The selected bead's `touch-action: none` prevented scrolling with no canceled `touchmove` events and room to pan. Removed that declaration. The active motif drag still prevents panning through the touchmove handler when the original contact resolves to a selected bead.

A development Chromium trace on the same host and viewport as the preceding touch check sent six 30 px horizontal moves. Before the change, scrollLeft stayed at 458 through release and the scroll assertion timed out. After the change, the first scroll updated scrollLeft to 473 about 59 ms after pointerdown. The completed pan retained the selection and both bead assignments. Timing reflects one gesture per build. [Browser regression](../tests/outline-editor.browser.mjs)

The CSS change and browser regression remain uncommitted on `feat/60-slanted-designer-beads` at base `d0d537aa1db8ec6d906fabce8398f57a6c6ebc7b`. The focused run passed 13 Chromium tests, including the adjacent tip pan, tap focus, center and tip Move and Duplicate, cancellation and retry, and related placement checks. All 220 unit tests, lint, the production build and the glyph check passed. The working tree is ready for human review.
