# Native authoring discovery

The pilot succeeds when Karli creates a representative Pattern, saves and reopens it, repositions a motif, and uses its regenerated Stringing Charts and Visual Preview in a real Canva Worksheet. She can choose the motif when she starts. Production import, re-import, and chart export remain available during development.

Pilot scope discovery, verification of the 38-row creation geometry, and the exploratory Canva trials are complete. Karli [accepted the regenerated artwork for digital guides](#digital-guide-acceptance). After the original trials, Karli confirmed in #51 that the pilot includes a terminal bead omitted by the reference instructions. The corrected pilot has 3,564 physical beads. [Verified pilot Pattern geometry](pilot-pattern-geometry.md) · [Canva artwork experiment](prototypes/canva-artwork.md)

The questionnaire answers, Designer Guide and interface screenshots, and controlled experiment exports are kept locally in `docs/examples/native-authoring-research/`. The [first-version requirements](first-version.md) describe the production workflow.

## Confirmed behavior in the reference workflow

- Read displayed stringing instructions left to right. Crochet Order reverses Stringing Order for a pre-strung batch because the last bead strung is the first bead crocheted. Karli confirmed that the First-Row Marker identifies the last stitch of the first crochet round. The marked bead is second in the exported sequence in the tested examples and can split a run of one color.
- Karli confirmed that she strings the taper batch from the beginning of Row 38 and starts crocheting at the end of Row 35. This batch needs no dedicated Stringing Section. Stringing Charts display rows within each section in reverse Pattern order. [Confirmed Worksheet workflow](prototypes/native-artwork-45.md#confirmed-workflow)
- Beginning with Design Row 1, every third row contains one extra bead for spiral compensation. Test A, 31 stitches around by 12 rows with no bottom, has 32 beads on rows 1, 4, 7, and 10 and 31 on the other rows, totaling 376 beads.
- Test B, 95 stitches around by 12 rows with a bottom depth of four, has 1,084 beads in Stringing Order. Test C holds height and depth fixed and increases the width to 96, giving 1,096 beads. Both Shopping Lists report 60 more blue beads and one more red bead than the instructions. The calculation behind the difference remains open.
- Unassigned Bead Positions are editable and omitted from Bead-n-String instructions. Skipped Stitches are locked. Indicator Beads start unassigned and can be recolored independently of the decrease structure.
- Seam Offsets changed the editor view while preserving the exported instructions in the tested cases. The asymmetric fixture also shows vertical displacement where the editor view wraps. Existing Pattern dimensions can be changed. Preserving edits during resize is a post-pilot discovery question.

## Karli's preferences and working needs

- Karli wants the First-Row Marker to be optional. With it enabled, isolate the exact bead and highlight it. With it disabled, same-color beads can appear in a combined group such as `96A`.
- She regularly uses individual painting, fill, and undo. Her top desired additions are duplicating and moving selected motifs and using center or corner guides. Seam viewing, bead quantities, and estimated finished dimensions are recurring needs. Her follow-up confirmed the [motif editing requirements](#motif-editing-requirements).
- She often duplicates Patterns and wants dimensions, colors, and both artwork settings copied. Her usual computer is sufficient. She expects to keep roughly 10 of 23 existing designs editable and named her Cat Moon draft for a transfer trial.
- Karli uses the Visual Preview to understand the design and track Crochet Rows. She approved a dedicated landscape reference page with Bead Letters, row numbers on both sides, and optional column numbers every five positions. Karli approved [round-four C](prototypes/native-artwork-45.md#round-four--rotated-rectangles) as the default. Preserve the tightly packed rotated rectangles, subtle rounding, presentation lattice and upright Bead Letters. Use approved defaults for new Patterns, preserve customized settings on reopen, copy and restore, and keep Import preferences independent. Retain independent width and height controls. No additional styling controls are needed.
- Karli approved [round five for the Designer](pilot-pattern-geometry.md#round-five--visual-preview-placement) in [#60](https://github.com/bsul24/bead-chart-generator/issues/60). Use the default Visual Preview’s interlocking placement and rotated faces. Target the visible bead, including protruding tips. Seam Offset changes the projection while canonical Pattern geometry and contacts remain stable.
- Karli uses bead quantities by color to decide how many beads to buy. She also uses estimated finished dimensions to size future designs and may omit them from her Worksheets.
- Karli used to mark off Bead Groups on exported PDFs on her iPad. She now finds the interactive Stringer substantially easier. Bead-n-String loses her progress when she reopens it and grays out completed groups. She wants progress to survive reopening and a separate completion cue that keeps the bead color visible.

## Agreed pilot scope

- Start a blank Pattern with Karli’s recurring setup of 95 stitches around, 38 Design Rows, 8/0 beads, and a four-row tapered bottom. Use the verified Skipped Stitch positions and First-Row Marker. Preserve explicit saved geometry so future creation configurations can use the same representation. [Verified pilot Pattern geometry](pilot-pattern-geometry.md) · [Saved geometry decision](adr/0003-preserve-explicit-native-pattern-geometry.md)
- Support precise individual painting, whole-design and connected-area fill, a center guide, Seam Offset, and motif selection, movement, and duplication within a Pattern. The representative revision moves a motif after reopening the Pattern and restores the chosen background where the motif was. Session undo and redo are required. [Motif editing requirements](#motif-editing-requirements)
- Keep multiple named Patterns in a local library and offer an editable backup with a versioned format. Verify reopening after a browser restart and recovering from backup when the browser copy is unavailable. Accounts and cloud synchronization are outside the pilot.
- Show exact Stringing Quantities by Bead Letter. Karli can apply her own purchasing allowance. A separate purchasing estimate can follow if she identifies a specific calculation to automate.
- Use one Indicator Bead swatch per pilot Pattern. Derive distinct groups from structural positions, reuse embedded count-plus-IB labels, and count shared beads once. Karli chose [Combined Row 38 by default with Broken out available](prototypes/native-artwork-45.md#row-38-presentation). Mixed-color Indicator Bead presentation is deferred.
- Prefer SVG for a single continuous, upright landscape Visual Preview with normalized staggering and transparent Skipped Stitches. Reuse the established Stringing Chart export pipeline. Validate the regenerated native artworks in the actual Canva Worksheet and its landscape reference template, including readability at customer size and PDF output with the export settings recorded. [Canva artwork handoff](prototypes/canva-artwork.md#handoff-to-45)

## Motif editing requirements

### Selection and background

Karli designates one or more background Bead Letters. Detect motifs as connected components of assigned ordinary beads outside those background letters and the Linked Color Group. Use canonical contacts across colors and the seam. Unassigned Bead Positions are excluded. Click selects a motif and Shift-click adds or removes a motif. Selection is a set of Position IDs that follows the beads through Seam Offset changes.

**Restore with** specifies one background Bead Letter or **Unassigned** for vacated positions. Preselect the letter when there is only one designated background letter. Background layers and automatic reconstruction of multicolor backgrounds are deferred.

### Placement

Drag the selection to move it. **Duplicate** uses the same drag interaction to place a copy while preserving the source. Highlight existing ordinary bead assignments that would be overwritten and preview the surviving footprint and any clipping. Pointer release commits a valid placement. A move may overlap the source. Read all source assignments before writing, and restore background only at source positions outside the landed footprint. A duplicate whose destination overlaps its own source is rejected.

Wrap horizontal movement through the spiral seam. Allow normal stagger on single-row moves while preserving the motif shape and the internal contacts among retained beads. Use the final canonical Design Row as the lower clipping boundary. All its assignments stay intact, including the Terminal Bead. Above the top and at or beyond the lower clipping boundary, omit the out-of-bounds portion. An internal target on a Skipped Stitch or a Linked Color Group position rejects the entire placement. Fully clipped placements preserve the Pattern. [Pilot geometry](pilot-pattern-geometry.md#seam-offset-and-connected-fill) · [Issue #57](https://github.com/bsul24/bead-chart-generator/issues/57)

Keep the landed footprint selected after movement or duplication so Karli can nudge it again. On fresh selection, recompute connectivity from the current Pattern. Touching shapes then select together, and an overwritten shape can split. Motifs have no persistent identities. [Issue #44](https://github.com/bsul24/bead-chart-generator/issues/44)

### Editing session

One chronological history covers committed native Pattern edits. Each completed stroke, click, fill, linked color change, Swatch edit, First-Row Marker visibility change, move, or duplicate is one action. A linked recolor belongs to the triggering edit. A move includes overwritten assignments and background restoration, and both move and duplicate cover the effects of clipping. Undo restores exact prior assignments, including legacy mixed linked colors. A new committed edit after undo clears redo. Preview, selection, view changes, and placements that leave the Pattern unchanged do not affect history.

Ordinary saves keep undo and redo and advance the saved baseline to the committed state captured by the save. Undo or redo to that baseline shows the Pattern as saved. A save failure preserves the working state and history. A late completion can update the initiating session's saved baseline when appropriate while preserving newer committed edits. A replaced session ignores the completion. Opening or reopening a Pattern, creating another Pattern, restoring a backup, or reloading starts an empty history. Visiting the Import workspace keeps the existing native session. Periodic autosave, manual Save availability, and Swatch save feedback are tracked separately. [Issue #59](https://github.com/bsul24/bead-chart-generator/issues/59)

### Line painting

Karli approved both line-painting tools in the prototype. Paint Row follows a Display Band and Paint Column follows a Display Column at the current Seam Offset. Both tools preview only eligible beads, preserving their colors until one undoable edit applies the active Swatch. [Issue #97](https://github.com/bsul24/bead-chart-generator/issues/97) · [Discovery decisions and acceptance scenarios](prototypes/native-line-painting.md)

## Subscription replacement roadmap

Two independent discovery issues follow the pilot. Neither blocks acceptance.

- [#90](https://github.com/bsul24/bead-chart-generator/issues/90) explores configurable Pattern dimensions, generalized taper geometry and resizing existing Patterns, including what happens to existing motifs.
- [#91](https://github.com/bsul24/bead-chart-generator/issues/91) explores an interactive Stringer. Karli wants to mark Bead Groups and Crochet Rows complete, save progress automatically per Pattern, reliably resume after reopening, and distinguish completed groups with a cue that leaves bead color visible. Both imported and native Patterns can supply ordered Bead Groups. The Stringer spec should address progress when instructions change so a completion cue cannot be carried over to a different group by accident.

Keep estimated finished dimensions as a lower-priority design aid. The Cat Moon editable transfer trial can proceed independently. Both inform subscription replacement alongside the native authoring pilot and the interactive Stringer.

## Working hypotheses and open decisions

- The observed row counts fit a model that removes 6, 12, 18, and 24 beads in successive bottom rows after spiral compensation. The last four rows in Test B and the older 38-row references fit this calculation despite different spiral phases. Karli describes three pairs of Indicator Beads at each of two corners per bottom row, with a Skipped Stitch between each pair. Counts alone cannot identify the corner anchors, exact positions, or how the row turns at the seam.
- The two tapered fixtures establish the exact gaps at widths 95 and 96 for the tested height, depth, and Spiral Compensation phase. Absolute anchor placement and gap widening at other depths and phases remain open. Test B shows vertical displacement where the editor view wraps. The required seam editing behavior depends on Karli's pilot task.
- Bead-n-String changes the observed bottom boundary together. The native editor links the Terminal Bead with the rest of the final Design Row and all structural Indicator Beads. Karli accepted the broken-out representation, which shows the Terminal Bead in an ordinary one-bead box. The combined format includes it in the row total. [Linked coloring](pilot-pattern-geometry.md#linked-coloring) · [Row 38 presentation](prototypes/native-artwork-45.md#row-38-presentation)
- Native artwork comes from one saved design with complete coloring for final export. An unfinished design can be saved and previewed. See the [structure, color, and view decision](adr/0001-separate-crochet-structure-from-color-and-view.md) and the [native artwork decision](adr/0002-derive-native-artwork-from-one-complete-design.md). The pilot uses [explicit saved geometry](adr/0003-preserve-explicit-native-pattern-geometry.md).
- Imported instructions can support Stringing Charts without establishing a complete editable layout. Unassigned positions are omitted, and exact Skipped Stitch positions need verification. Use Cat Moon to test one editable transfer.
- The source library contains paired Stringer entries labeled “Pattern” and “For Generator.” Whether Karli needs distinct repeatable outputs or uses the pair as a workaround remains open for subscription replacement.

## Asymmetric tapered fixture results

The default `Bead-n-String(3).pdf`, the `Bead-n-String-shifted-left.pdf` export, and the editor screenshots and corner close-ups are in the local `geometry/TestB/` reference folder.

- All 12 rows match Test B's predicted counts, totaling 1,084 beads. Section 1 reads `1D 1E 1A 92B 1C`, corresponding to red, yellow, green, blue, and purple. The First-Row Marker is on the yellow bead, second in this exported sequence.
- The default and shifted exports have identical ordered Bead Groups and expanded sequences for all 12 rows. The First-Row Marker, Shopping List, and exported Visual Preview are also identical. In the shifted editor, the wrapped portion is vertically displaced.
- Painting one of the bottommost beads recolors the linked boundary, including beads bordering the corner gaps. The fixture kept this boundary red and placed individually editable landmarks nearby. The linked region contributes 12 beads in each of Rows 9–11 and all 71 beads in Row 12.
- The Shopping List contains 60 more blue beads and one more red bead than the instructions. The blue difference equals the cumulative skipped-position count across the four taper rows. This numerical match leaves the cause open.

## Geometry prototype

The exploratory geometry phase is complete. The project maintainer performed the manual walkthrough. An independent review reproduced the three fixture totals, expanded stringing sequences, marker indices, competing spacing rules, and locked-gap counterexample and reported no blocking findings. The supporting prototype and experiment notes remain available. [Prototype](prototypes/native-authoring-geometry.html) · [Experiment notes](prototypes/native-authoring-geometry.md)

- **Test A** reproduced the stagger and Spiral Compensation pattern. All 12 rows matched the export, totaling 376 beads.
- **Test B** reproduced both taper clusters, all 12 exported color sequences, and the yellow First-Row Marker at bead 2. The shifted view reproduced the wrapped landmarks and preserved the Stringing Order and marker index.
- **Test C** held height, bottom depth, and Spiral Compensation phase fixed while changing the width from 95 to 96. The corresponding gaps are 48 slots apart in both fixtures, which agrees with `ceil(width / 2)`. At width 96, `floor(width / 2) + 1` predicts 49 slots and moves 12 locked positions. Carrying the paint by Stringing Order preserves the expanded sequences despite those geometry changes.
- **Editing and reopen** confirmed locked-gap painting protection, optional marker display, and in-memory snapshot restoration for complete and unfinished Patterns.

The accepted representation preserves stable Design Row and slot identities, explicit Skipped Stitches, and color assignments by position. It preserves the marker's bead identity separately from its display and treats Seam Offset as view state. [Saved Pattern geometry decision](adr/0003-preserve-explicit-native-pattern-geometry.md)

The tapered fixtures leave the generalized anchor and widening rules open. The extra bottom-right red glyph appears in both tapered editors and in Test C's exported Visual Preview. The original short-fixture experiment left its relationship to the crochet structure and Shopping List unresolved. The corrected 38-row native pilot has an independent terminal position and an explicit copy upgrade for eligible legacy Patterns. [Pilot geometry and rollout](pilot-pattern-geometry.md)

## Asymmetric tapered fixture procedure

1. **Duplicate Test B or recreate it.** Use 95 stitches around, 12 Design Rows, 8/0 beads, bottom depth 4, and the default Seam Offset. Fill all paintable positions blue. Capture setup and a full editor view. This holds dimensions and spiral phase fixed and gives the bottom rows a uniform background.
2. **Mark Row 1.** In the default view, paint the first, second, and third paintable positions from the left red, yellow, and green, respectively. Paint the rightmost position purple. If the First-Row Marker is separately visible elsewhere, record its position and give that bead a distinct color too. Capture a Row 1 close-up with both ends in view, or two crops with clear left/right labels. Match the colors to the expanded instructions and identify the outlined bead. In the tested reference the outline is on bead 2 of the exported sequence.
3. **Mark both corners.** In Design Row 9, the first taper row, pick the middle visible gap in each corner. Paint the closest paintable position immediately to either side in the same Design Row. In the left corner use red on the left and yellow on the right. In the right corner use green on the left and purple on the right. If a gap is at the seam, follow the row across the seam and annotate the wrap. Try painting one gap and capture that it stays blank while its neighbors accept color. Take zoomed crops of both corners covering Rows 8–12. Mark the target gaps on copies of the screenshots and use Row 8 as an intact alignment reference when tracing the stagger into the bottom. If a wedge spans several positions, record what is visible and identify the two bordering beads.
4. **Export at the default offset.** Save the marked Stringer PDF or full copyable page text, plus the Original color-to-letter key and a screenshot of the Row 1 outline. Keep the Shopping List with the reference. Use the same grouping for both exports, preferably one row per section if available, with the final merge disabled. Expand the groups and trace the marked colors. Test B predicts `89, 84, 77, 71` beads on Rows 9–12 and 1,084 overall. Record any mismatch alongside the evidence.
5. **Shift the view and export again.** Move the Seam Offset far enough for one colored landmark to cross the visible seam, without painting or changing settings. Capture the full shifted view and the Row 1 outline, and export in the same format with the same settings. Compare all expanded instruction rows by color, using the keys if letters changed. Compare the marked bead's index separately. This checks whether the view moved while the instructions and First-Row Marker stayed tied to the design.

Keep the artifacts under `docs/examples/native-authoring-research/geometry/`. Test B covers one width, depth, and Spiral Compensation phase. Test C repeated the geometry comparison at width 96 to distinguish the two corner-spacing rules.

## Issue #61 implementation plan

[Native editing-session history](https://github.com/bsul24/bead-chart-generator/issues/61) implements the first slice of the [approved #44 architecture and transitions](https://github.com/bsul24/bead-chart-generator/issues/44#approved-architecture). Domain tests exercise committed edits and captured saves through the session interface. Browser tests exercise the existing editor, library, and backup controls.

| Event and starting state | Transition and observable result |
| --- | --- |
| Release a stroke or complete a click, fill, linked recolor, Swatch change, or marker change | Record one committed revision with exact assignments. Undo and Redo move between revisions. A changing edit after Undo discards the redo branch. |
| Preview, cancel, change the view, or repeat a no-op | Keep the committed revision, saved baseline, and both history branches. |
| Start a save with a committed revision open | Capture the Pattern, saved storage revision, session identity, and request order. The current editor serializes writes. |
| Save succeeds while that session is open | Advance the saved baseline to the capture and keep working edits and both history branches. Saved status follows the current committed design's equality with the baseline. |
| Save fails or conflicts | Keep the working design, baseline, and history. Show the current error and allow retry. A conflict offers Save as a copy. |
| Save as a copy succeeds or fails | Success adopts the new storage identity and captured baseline while keeping edit history. Undo, Redo, and future saves use the copy's name. Failure keeps the previous identity and permits retry. |
| A save completes after another result, copy, or session replacement | An older success cannot move the baseline behind a newer accepted success. Older results cannot replace newer feedback. Results for a previous session or storage identity have no effect on the active session. |
| Create, open, reopen, restore, upgrade as a copy, or reload | Successful replacement starts fresh history. Failure, cancellation, and a visit to the Import workspace preserve the existing native session. |

### Issue #61 restart checkpoint

Base SHA `94f7cb72b10c60d68e147853bec6a3398ff15b42`. The uncommitted review scope includes the original discovery edits in this document and the pilot geometry record, the new session module and its tests, the native editor changes, browser regressions, and the benchmark comparison. The approved #44 discovery checkpoint records the superseded placement findings. [Approved discovery checkpoint](https://github.com/bsul24/bead-chart-generator/issues/44#discovery-checkpoint) · [Pilot geometry](pilot-pattern-geometry.md)

The spec and standards reviews covered ordinary Save, Save as a copy, backup restore, and legacy upgrade. Save and copy preserve history, and restore and upgrade replace it only after success. All four check the initiating session before publishing write results to the editor. The workspace retains the existing serialized writes, and the session tests cover overlapping completions. [Workflow and profiling requirements](agents/workflow.md)

`npm run verify` passed all 165 unit tests and 49 Chromium regressions, plus lint, the production build, and the generated glyph check. Two benchmark passes per revision passed every correctness check and recorded comparable p95 frame intervals in both build modes. The next step is human review and commit approval. [Interaction comparison](interaction-benchmark.md#issue-61-editing-session-comparison)

## Issue #45 restart checkpoint

At discovery base `2e884232f61f54fbb8c375332380d239d20b7e92`, changes covered the glossary, discovery and geometry records, Canva notes, prototype generator and new [#45 discovery notes](prototypes/native-artwork-45.md). See the [current acceptance checkpoint](#digital-guide-acceptance).

Karli approved [round-four C](prototypes/native-artwork-45.md#round-four--rotated-rectangles), superseding [softened B and C](prototypes/native-artwork-45.md#round-three--softened-comparison-superseded) and horizontal elongation. [Combined Row 38](prototypes/native-artwork-45.md#row-38-presentation) is the default with Broken out available. [Both planning decisions are settled](prototypes/native-artwork-45.md#approved-settings-and-grouping). Fresh Patterns start with approved defaults. The taper follows normal configurable grouping and final partial merge.

| Approved child of [#45](https://github.com/bsul24/bead-chart-generator/issues/45) | Direct prerequisites |
| --- | --- |
| [#69](https://github.com/bsul24/bead-chart-generator/issues/69) Shared derivation and quantities | None |
| [#70](https://github.com/bsul24/bead-chart-generator/issues/70) Saved artwork settings | None |
| [#71](https://github.com/bsul24/bead-chart-generator/issues/71) Visual Preview SVG | #69 |
| [#72](https://github.com/bsul24/bead-chart-generator/issues/72) Stringing Charts | #69 |
| [#73](https://github.com/bsul24/bead-chart-generator/issues/73) Artwork view | #70, #71, #72 |
| [#74](https://github.com/bsul24/bead-chart-generator/issues/74) Individual SVG delivery | #73 |
| [#75](https://github.com/bsul24/bead-chart-generator/issues/75) Chart ZIP and Import regression | #74 |
| [#76](https://github.com/bsul24/bead-chart-generator/issues/76) Production Canva and digital PDF acceptance | #75 |

The discovery review covered all five modified files and the untracked prototype notes. The projected face clearance now accounts for the outline, and overridden dimensions no longer display the default gap. Both the individual SVG and ZIP plans keep cancellation, retry and late results scoped to the owning request. No production lifecycle code changed.

`npm run verify` passed 184 unit tests, 58 Chromium tests, lint, the production build and the generated glyph check. Two generation passes across #41 and all four #45 rounds reproduced all 30 files byte-for-byte. All references and outputs under `docs/examples/` remain ignored and untracked.

The [early Canva smoke test](prototypes/native-artwork-45.md#early-canva-smoke-test) passed for round-four C. Both US Letter landscape PDFs preserved the artwork, rulers, upright lettering and taper gaps visually. PDF Standard export (5) retained outlined lettering and 7,339 vector drawing operations with no raster images. PDF Print export (6) embedded a 3,084 × 1,919 raster at 300 PPI with its transparency mask. Canva compatibility and vector export feasibility are confirmed. Additional export options remain unconfirmed.

## Issue #69 implementation checkpoint

Base SHA `9eaaa6db5ebb59bd8849ba401c56f1c9538f021b`. The branch started clean. [Shared derivation #69](https://github.com/bsul24/bead-chart-generator/issues/69) · [Approved #45 decisions](#issue-45-restart-checkpoint) · [Corrected geometry and superseded terminal evidence](pilot-pattern-geometry.md#terminal-bead-evidence)

| Input change | Derived result |
| --- | --- |
| Open, edit, undo or replace a Pattern | Derive positions, structural groups, missing IDs and quantities together from the supplied immutable Pattern. Read mixed assignments as saved until a linked edit replaces them. |
| Leave a bead unassigned or open the known legacy pilot | Keep the available positions and Partial totals. Report missing colors separately from the legacy geometry requiring upgrade. |
| Complete coloring | Show exact totals. Only a complete saved revision can supply final artwork. Later working edits leave the captured result intact. |
| Change marker visibility or Seam Offset | Visibility controls isolation of the same marker ID. Seam Offset has no input to derivation. |

[Shared derivation](../src/lib/native-artwork.ts) replaces the two standalone native traversal and counting helpers. `deriveNativeArtwork(pattern)` returns canonical rows. Each row exposes all positions with lattice coordinates for [#71](https://github.com/bsul24/bead-chart-generator/issues/71), physical beads in Stringing Order, and structural groups referencing those beads for [#72](https://github.com/bsul24/bead-chart-generator/issues/72). Row 38 presentation remains with #72. The ordinary terminal belongs to Row 38 at lattice row 39, slot 95.

`deriveSavedNativeArtwork(saved)` takes the library's saved Pattern and revision together. It returns a complete result with that revision or `undefined` for Partial work. Working previews carry no revision. The future Artwork view owns checking whether the working copy matches the saved baseline.

The working tree contains the uncommitted derivation, migrated callers in existing tests, new [domain tests](../src/lib/native-artwork.test.ts) and documentation. `npm run verify` passed 190 unit tests, 58 Chromium tests, lint, the production build and the generated glyph check. After review strengthened canonical identity and mixed assignment assertions, all 190 unit tests, lint and build passed again. Standards and spec follow-up found no open issues. The next check is human review of the uncommitted diff.

## Issue #70 implementation checkpoint

Base SHA `95604d3b1db611ef2e9743646be71e9b76db2b1d`. The branch started clean after the #69 merge. [Saved artwork settings #70](https://github.com/bsul24/bead-chart-generator/issues/70) · [Approved settings and grouping](prototypes/native-artwork-45.md#approved-settings-and-grouping) · [Superseded preview proposals](#issue-45-restart-checkpoint) · [Saved revision derivation](#issue-69-implementation-checkpoint)

| Starting state and event | Result |
| --- | --- |
| Library or editor → create a fresh Pattern | Start an independent session with round-four C sizes, sparse rulers, Combined Row 38, default Chart Layout Settings and seven rows per section with final partial merge. Import preferences stay independent. |
| Working Pattern → apply settings, undo or redo | A valid changed value updates the working Pattern, history and dirty status together. Bead assignments, their revision and selection validity are preserved. Equal settings preserve redo. Invalid values leave the working Pattern and saved baseline intact. |
| Working Pattern → request save or save as a copy | Capture the working Pattern and its applied settings. Success installs the captured baseline and preserves later working edits and history. A successful copy gets an independent name and revision. Conflict or write failure preserves edits for retry or copy. Request identity and order continue to govern late results. |
| Saved library → reopen or download a saved backup | Read settings from that saved revision. A wholly absent settings field in either older format supplies defaults. An explicitly invalid field fails validation. Reopen starts a new session. Backup captures saved settings alongside geometry, paint and marker display. |
| Backup selection → read, replace file, cancel or restore | Keep current work while reading. A newer file or a closed restore view invalidates the pending read. Invalid settings block restore before any write. A valid file can restore as an independent copy or replace the confirmed revision. Cancel, conflict or write failure preserves work and storage. Success opens the restored revision. |
| Known incomplete pilot → upgrade or cancel | Save the captured working settings to an upgraded copy after checking the source revision. Keep the original saved revision and backup recoverable. Open the copy with the terminal unassigned. Cancel or failure preserves working edits for retry. Final artwork requires an assigned terminal in a saved revision. |

The existing write lock protects save, restore and upgrade checks and writes. The workspace blocks overlapping writes and scopes completion to the initiating editor. The regression seams are the committed editing session, the native library and portable backup, and browser restore and upgrade flows.

The working tree contains the artwork settings contract, native session and library changes, and focused unit and browser coverage. V1 and V2 retain their geometry meanings. New writes include the settings object. Chart validation reuses the established field and layout constraints. Fit of the actual native Bead Group labels belongs to #72. Dimension validation follows round-four C's rotated-face clearance check. `npm run verify` passed 195 unit tests, 58 Chromium tests, lint, the production build and the generated glyph check. `git diff --check` passed.

Independent standards and spec reviews covered settings edits and history, captured saves and copies, reopen and backup, restore as copy and replacement, and legacy upgrade. Review corrected the discovery description of the old schema and added regression coverage for customized settings after a full browser restart and independent settings edits to a saved copy. Both follow-up reviews found no open findings. The working tree remains uncommitted for human review.

## Issue #71 implementation checkpoint

Base SHA `e6af6e010a95eb8015d9a8b9c6e836bc0745257f`. The branch started clean after #70. [Visual Preview SVG #71](https://github.com/bsul24/bead-chart-generator/issues/71) · [Approved round-four C](prototypes/native-artwork-45.md#round-four--rotated-rectangles) · [Superseded proposals](#issue-45-restart-checkpoint) · [Shared derivation](#issue-69-implementation-checkpoint) · [Applied settings](#issue-70-implementation-checkpoint)

| Input change | Visual Preview |
| --- | --- |
| Open, edit, undo or replace a Pattern | Render one standalone SVG from the supplied artwork and applied Visual Preview settings. Preserve the canonical Design Rows, including the Terminal Bead in Row 38 when present. |
| Remove or restore a color | An Unassigned Bead Position has a visible placeholder without a Bead Letter. A Skipped Stitch stays transparent. Restoring the color restores the face and letter. Saved revision eligibility remains with #69. |
| Change dimensions or column rulers | Valid dimensions change faces without moving centers. Rulers toggle together without changing row numbers. Invalid settings fail before rendering. The caller retains the previous preview. |
| Shift the editor seam | The same inputs produce identical SVG. The renderer has no editor state or pending work. |

[`renderNativeVisualPreviewSvg(artwork, settings)`](../src/lib/native-visual-preview.ts) accepts the shared NativeArtwork and the same Pattern’s applied `artworkSettings.visualPreview`. It returns SVG markup with a 200 px intrinsic width. It uses local references to the bundled bold glyph paths to keep repeated lettering compact. The minimum face needs additional optical offsets for K, Q and V. M and W need smaller outlines even at the default size. The approved A–D outlines, sizes and placement are unchanged.

Regenerated the [approved prototype](prototypes/native-artwork-45.md#round-four--rotated-rectangles) and rendered the equivalent corrected assignments. All 3,564 centers matched at five decimals, with identical face dimensions, fills and order. All 3,680 label transforms, resolved paths and ink colors matched, including 76 row numbers and 40 ruler labels. All 60 skipped centers were transparent. Row 38 ended with bead 72, `38:96`, once at lattice row 39 slot 95. Seam Offsets 0, 1, 47 and 94 produced identical SVG. The default minimum face clearance was 0.11587 units. Width and height overrides retained positive clearance, including 8.54951 × 12.86252.

Production keeps full precision for the stagger because rounding can close a gap at the upper dimension limits. The maximum center difference from C was 0.00000334 units. Of 9,880,320 pixels at 4× in Chromium, 658 differed. Rounding only the face centers to the prototype’s precision in a comparison copy yielded zero differing pixels. Visual checks covered the motif, taper, terminal, rulers, unassigned positions and A–Z. The local comparison under `docs/examples/canva-artwork/issue-71/` remains ignored.

Independent review found a clipping case in wider legacy Patterns with trailing Skipped Stitches. The same frame check now covers both ruler endpoints, Design Row numbers and faces. A synthetic 100-slot regression reproduces the failure before the fix. Both row numbers now share one styling call. Review also checked the shared validation used by applied settings, save, copy, restore and upgrade, and the unchanged contrast behavior in Import.

`npm run verify` passed 201 unit tests, 59 Chromium tests, lint, the production build and the generated glyph check. After the review changes, all 202 unit tests, lint, build, the standalone Chromium A–Z regression and `git diff --check` passed. All eight locally generated SVGs retained identical checksums. A separate outline check bounded the smallest A–Z edge clearance above 0.056 units at 8 × 10. Numbering cleared the frame and faces. Firefox also resolved all 3,680 labels. Optional WebKit verification was unavailable due to missing system libraries.

**Human acceptance passed for #71.** Manual checks confirmed the match to approved round-four C, lettering under magnification, taper and Terminal Bead placement, transparent Skipped Stitches, A–Z coverage, partial Patterns, independent dimension overrides and ruler toggling. The production SVG imported successfully into Canva and visually preserved the artwork and lettering. See [#76 production PDF results](#digital-guide-acceptance).

The uncommitted tree has five modified files (this record, native artwork settings, Swatches, the existing Stringing Chart contrast caller and browser tests) and two new files ([renderer](../src/lib/native-visual-preview.ts) and [synthetic tests](../src/lib/native-visual-preview.test.ts)). Commit approval remains pending.

## Issue #72 implementation checkpoint

Base SHA `94716f3a6c19fe9d5b97c1cc55c65c8c50f0907f`. Clean at handoff. [#72](https://github.com/bsul24/bead-chart-generator/issues/72) · [Row 38 decision](prototypes/native-artwork-45.md#row-38-presentation) · [Grouping supersedes the isolated prototype batch](prototypes/native-artwork-45.md#approved-settings-and-grouping) · [Saved revision rules](#issue-69-implementation-checkpoint)

Each call derives all sections from one artwork and its applied settings. A Pattern or marker change replaces the groups and labels. Format, layout or grouping changes recompute fit and placement without changing canonical beads. A fit failure returns an error before rendering any section. Retry with corrected settings. Missing colors retain physical counts in previews. Only #69 supplies a complete saved revision. No editor, asynchronous or download state changes.

[deriveNativeStringingCharts](../src/lib/native-stringing-charts.ts) takes #69 artwork and the same Pattern’s applied artwork settings. It returns an error or ordered charts with status, marker identity when enabled, and layout. Each laid-out group carries the source beads. Combined joins adjacent equal letters in Row 38 only. Both fit and layout consume the resulting label. Import retains its existing possible-label checks and selected indicator letter.

[NativeStringingChart](../src/NativeStringingChart.tsx) renders one chart as a preview SVG with the shared typography and layout. As with Import, the host loads the chart fonts. A dark outer stroke and white inset identify the marker. Unassigned groups use the placeholder fill and a dashed edge except at the marker. Ordinary missing assignments display the count alone. Structural groups keep the IB suffix when broken out. A Partial chart has a Partial accessible name. The future Artwork view owns visible completeness and saved-baseline checks.

The uncommitted changes cover shared section grouping, chart layout and SVG rendering, the native derivation and component, [focused tests](../src/lib/native-stringing-charts.test.tsx) and this record. No gestures changed. Open the ignored local `docs/examples/canva-artwork/issue-72/compare.html` to inspect twelve synthetic pilot samples. Select a heading to inspect its outlined SVG. The comparison covers both formats, mixed colors, marker visibility, split sections, wrapping, missing colors and the 52-unit Combined label that fits Broken out at 49 units.

The first full run passed 211 unit tests, lint, build, 59 Chromium tests and the glyph check. Standards review led to carrying the applied dimensions with each layout. Spec review led to checking the mixed fills separately from the single IB Swatch. Visual inspection led to the two-tone marker. The 38 focused tests and type check passed after these changes. Chromium matched every comparison label to its layout and checked text bounds. Decoding the saved SVG glyph paths confirmed every displayed row count and identical expanded Row 38 letters across the uniform, mixed and width-sensitive pairs.

After review, `npm run verify` passed 212 unit tests, lint, the production build, 59 Chromium tests and the glyph check. `git diff --check` passed. Both independent follow-up reviews found no open issues.

**Human acceptance passed for #72.** All manual visual checks passed for Combined and Broken out Row 38 with uniform and mixed assignments, First-Row Marker visibility and contrast, section boundaries, wrapping, reading cues, incomplete Pattern placeholders and format-dependent label fit. The changes remain uncommitted pending commit approval.

## Issue #73 implementation checkpoint

Base SHA `e99d27aa0732bc05441b19dc3df110529d029a5b`. Started clean after #72. [Artwork review](https://github.com/bsul24/bead-chart-generator/issues/73) · [Approved workflow and ownership](prototypes/native-artwork-45.md#native-artwork-workflow-and-saved-ownership) · [Decisions and superseded proposals](#issue-45-restart-checkpoint) · [Saved eligibility](#issue-69-implementation-checkpoint) · [Session and library](#issue-70-implementation-checkpoint) · [Visual Preview](#issue-71-implementation-checkpoint) · [Label fit](#issue-72-implementation-checkpoint)

| Event | Ownership and visible result |
| --- | --- |
| Designer → Artwork → Designer | Cancel active gestures. Preserve the session, history and view preferences. Derive both previews and quantities from the same working Pattern or its matching saved capture. Locate a missing ID by focusing and scrolling to its projected paint button at the current Seam Offset. Leaving Artwork discards unapplied input. |
| Enter settings or change Row 38 format | Keep temporary values local. Check dimensions, grouping and actual label fit before applying together as one history entry. While pending, show applied previews and block readiness. Discard restores applied values. If an applied preview fails initially or after a design edit, explain the failure, keep controls usable and omit that output. |
| Edit, move motif, undo or redo | Replace derived results and clear obsolete drafts. Recheck completeness, renderability and saved equality. Never reuse earlier assignments. Missing positions or legacy geometry keep quantities Partial. |
| Save, conflict, copy or retry | Workspace captures applied settings even for incomplete Patterns. Existing write lock, session identity and request order protect against overlap and late results. Failure retains edits and history. Successful save or copy updates the baseline. Only a matching complete saved revision with valid previews and no pending input is ready. |
| Open, create, restore or upgrade | Successful replacement starts a keyed designer session. Replace all view state. Upgrade preserves the original and requires assigning and saving the new terminal. Existing file request guards reject late reads. Cancel or failure leaves current edits available. |
| Visit Import | Preserve the native session and view independently of Import settings. Native writes still belong to the initiating session. |

The regression seam is the browser workflow in #73, including visible SVG contents, quantities, controls, recovery and readiness. Downloads remain with #74 and #75.

### Review handoff for #73

The uncommitted changes cover the workspace and [Artwork view](../src/NativeArtworkView.tsx), [settings form](../src/NativeArtworkControls.tsx), styling, shared font loading with Import, Chromium regressions and this checkpoint. No new persistence format or export requests. The form owns unapplied input only. Apply commits one session edit, including marker visibility. Undo and redo reset pending input. Saving writes only applied values. A successful conflict copy preserves history and pending input through its rename. A changed library blocks readiness until refreshed and checked against the session revision.

Reviewed save, failed write, conflict, copy, restore, upgrade, replacement, undo, redo and navigation together. The first review identified pending input lost on copy rename and a restored Pattern whose trailing Skipped Stitches push ruler endpoints beyond the frame. The history cursor now owns draft validity across saves. Frame validation now checks both initial failure and subsequent ruler changes. The fourth browser regression covers both directions of ruler recovery and the two-tab conflict path. A single readiness decision now supplies the visible message and eligible revision.

Interaction profile on this machine used a production Vite preview, headless pinned Chromium at 1920 × 1080, a fresh pilot with two Swatches and Fill all B. Each round trip used two Playwright button clicks, waiting two animation frames after each. After one warmup, Designer → Import → Designer took 257, 276, 276 ms at the base and 256, 276, 260 ms with the changes. Designer → Artwork → Designer is new and took 477, 442, 511 ms. All returns retained 3,564 B assignments. Each Artwork visit showed the Visual Preview and five charts. The existing gesture benchmark does not cover view navigation. These wall times include automation overhead. Checked settings at 1366 and 390 px viewport widths and widened the dimension inputs to display all default digits.

Final `npm run verify` passed 212 unit tests, lint, type checking, the production build, 63 Chromium tests and the glyph check. `git diff --check` passed. A separate production walkthrough at Seam Offset 94 confirmed that 37:7 received focus and was visible at its center. Turning off rulers, the marker and partial merge removed 40 ruler labels and one marker, changed five sections to six and left A 1 and B 3,563 unchanged. Broken out showed both (4)IB corners. Independent standards and spec follow-ups found no open issues.

### Human acceptance for #73

**Human acceptance passed for #73.** All manual tests passed. No correctness issues were identified. The implementation remains uncommitted pending commit approval.

#### Acceptance walkthrough

1. Run `npm run dev` and open the local URL in Chromium. Under Native Pattern editor, create a uniquely named test Pattern. Add Swatches A `#abc` and B `#b25`. Paint one bead, change Seam Offset and open Artwork. Check the Partial quantities and both previews. Save Pattern should succeed without enabling final artwork.
2. Choose an unassigned row and slot. Select **Locate in designer**. Check that the corresponding bead is visible and focused with the seam unchanged. Press Space to paint it. Select B and Fill all. Paint one A on a regular row away from the edges. Check **Save to export**, A 1, B 3,563, total 3,564. Save and check **Ready to export**.
3. Enter width 9, then try 0 rows per section. Confirm a correction, disabled Apply and retained previews. Correct to width 8.2, height 11 and seven rows. Turn off rulers, marker and final partial merge. Choose Broken out and apply. Check six charts, Rows 38 through 36 in the last one, two (4)IB groups in Row 38 and unchanged quantities. Undo and redo should toggle all changes together. Visit Import and return. Save, reopen the Pattern and check the same output.
4. In Designer select the motif tool, designate B as background and drag A a few slots. Verify both previews reflect the move, quantities stay constant and readiness returns only after saving. Reopen to compare. Start an invalid input, open another Pattern and check that its settings, quantities and previews stand alone.
5. Run `node --test --test-name-pattern="native Artwork" tests/outline-editor.browser.mjs` for the repeatable failure and fixture checks. These use isolated Chromium contexts for quota failure and retry, the 52-unit Combined label at width 49, restored ruler overflow, two-tab conflicts, and the original 71-bead final row. The upgraded copy requires locating, assigning and saving 38:96. Reopening the original still gives Partial 3,563. No native SVG or ZIP buttons are expected.

### Artwork usability follow-up before #74

These product improvements are for a separate ticket before [#74](https://github.com/bsul24/bead-chart-generator/issues/74). All #73 acceptance criteria remain satisfied. The precise layout will be decided separately.

- Add **Reset to defaults** for all Artwork settings. Keep **Discard input** available to return to the currently applied settings.
- Consider separate **Visual Preview** and **Stringing Charts** tabs within one Artwork workspace. Both tabs must share the same working Pattern and saved revision.
- Keep each artwork’s settings beside its preview so Karli can adjust settings and inspect the result without repeatedly scrolling.
- Consider section navigation so Karli can go directly to an individual Stringing Chart.
- Move bead width, bead height and Chart Layout Settings under **Advanced settings**. Retain these controls until production acceptance establishes whether they are needed.

## Issue #83 implementation checkpoint

[Approved ticket and acceptance criteria](https://github.com/bsul24/bead-chart-generator/issues/83) · [Prior Artwork lifecycle](#issue-73-implementation-checkpoint)

Base SHA `bf7d16581e62874eed96b0a4a37245a2bba5185c`. Started on a clean `feat/83-artwork-usability` branch. The base production build passed.

| Event | Ownership and visible result |
| --- | --- |
| Open Artwork or replace a Pattern | Start at Visual Preview and Stringing Section 1. Successful replacement starts a keyed session with fresh presentation state. Failed or canceled replacement keeps the current view and edits. Returning to Designer still discards the draft. |
| Switch tabs or select a section | Keep the shared draft, applied previews, quantities, completeness and saved revision. Show one applied chart. Section selection follows the section number within the applied grouping. |
| Edit settings or reset | Use the existing history-owned temporary input. Reset stages all fresh-Pattern artwork defaults including marker visibility. Validate across both tabs. Invalid input keeps prior applied output visible and provides a route to the relevant control. |
| Apply or discard | Valid Apply commits one history edit and updates both previews and readiness together. Invalid Apply remains disabled. Discard restores the currently applied input and rechecks readiness. |
| Regroup, undo or redo | Keep the selected section number if it exists, otherwise select the last available section. A temporary failure to render sections leaves the selection available for recovery. History changes still invalidate the draft. |
| Save, conflict, copy or retry | Save the applied settings through the existing session. Preserve the history-owned draft across save and conflict copy. Readiness and write ownership follow #73, including late results and Pattern replacement. |

Verify through the Artwork workspace in Chromium using the existing save, restore, Import and history entry points. Compare the production Artwork interaction before and after on the same machine. Check short and tall charts at desktop sizes and stacked settings at narrow widths.

### Interaction profile and review

Compared the base and uncommitted builds in production Vite preview with headless Chromium 156.0.8078.4 on the same machine. Used a complete 3,564-bead pilot filled with B. The 1280 × 720 timing runs followed one warmup, used Playwright clicks and waited two animation frames. These are wall times that include browser automation.

| Interaction at 1280 × 720 | Base (ms) | #83 (ms) |
| --- | --- | --- |
| Designer → Artwork → Designer, including readiness | 491, 499, 467 | 501, 517, 516 |
| Apply grouping change from seven rows per section to one 38-row chart | 223, 239, 209 | 126, 142, 143 |

At 1280 × 720 and 1366 × 768, inspected the regular seven-row chart and the 1,938 px chart. From near the bottom, changing the First-Row Marker and applying required 2,694 px and 2,672 px of page scrolling on the base, respectively, and 0 px at both sizes with #83. Chromium also verified that the section picker stays within reach on tall charts, that the next chart starts at its first rows, and that advanced controls remain accessible. At 390 × 844, settings stacked above the preview and neither tab caused page-level horizontal overflow. Keyboard users could scroll both preview regions.

Independent standards and spec reviews found that dimension errors needed field-specific focus, and that navigation needed to stay reachable on tall charts. The fixes reused the saved-settings geometry rules, including the width limit imposed by neighboring beads, and kept desktop section navigation in view. Added browser checks for hidden invalid fields, the displayed chart after regrouping and history changes, selection recovery after a chart failure, and navigation between two tall sections. Rechecked sibling validation, navigation, history, save, conflict copy, restore, replacement and Import paths. Both independent re-reviews found no open issues.

Final `npm run verify` passed 212 unit tests, lint, type checking, the production build, 66 Chromium tests and the glyph check. `git diff --check` passed. The working tree contains the uncommitted #83 implementation, browser coverage and this checkpoint. Bill reviewed this build in the human acceptance walkthrough below.

### Human acceptance follow-up for #83

During his human acceptance walkthrough, Bill confirmed the functional checks and identified three remaining usability issues. The decisions below supersede the earlier Apply-only styling, single-section default, and side-by-side Visual Preview. The #73 verification baseline and ownership rules still apply. The implementation is uncommitted on base `bf7d16581e62874eed96b0a4a37245a2bba5185c`. The previous full run passed 212 unit tests and 66 Chromium tests.

| Event | Ownership and visible result |
| --- | --- |
| Change an advanced styling value | Apply each accepted value immediately to the working Pattern. Fit chart style against the applied format's actual native structural labels. A pointer drag uses one history entry. Keep the separate structural draft intact and recheck it against the new styling. Normalize numeric display on blur as in the MVP. |
| Type invalid styling | Keep temporary text and the last valid preview. Show the correction across tabs. Save still captures the working Pattern, and pending invalid text prevents readiness until corrected or discarded. |
| Stage structural input or Reset to defaults | Keep applied previews. Explicit Reset stages all defaults, including marker visibility, as one transaction. While that transaction is staged, adjustments to its defaults stay staged with it. Apply commits validated input in one edit. Discard clears pending input and restores the current applied values. |
| Undo, redo, save, switch tabs, leave or replace | History moves clear pending input. Save and conflict copy preserve pending input while capturing only live and explicitly applied settings. Switching tabs keeps the draft. Designer navigation and Pattern replacement retain their existing cleanup. |
| Open or change Stringing Charts mode | Start in All sections. Both modes use identical derived charts. In Single section, previous, next and direct selection remain available, with the existing clamp after regrouping. Preserve mode and selection across tabs only as view state. |
| Open Visual Preview | Put compact settings above the full-width artwork. Keep the sticky desktop sidebar for Stringing Charts in both modes. |

Reuse the MVP's paired fields, range and fit functions, numeric drafts, and responsive controls. Verify native structural label constraints, live input isolation, history, readiness, and both viewing modes in Chromium. Compare live slider behavior in production using the same fixture and browser in both modes.

#### MVP reuse and live interaction profile

Reviewed the [MVP Chart Layout Settings and verification](first-version.md#implementation-verification), the Import customization integration, and its browser regression for pointer steppers, keyboard, typing and sliders. Both workspaces now use the same paired fields and numeric draft behavior, and the same range and label-fit functions. Import supplies its original label constraints and keeps its suggestion, Reset layout and persistence rules. Native Artwork constructs constraints from the structural labels supplied to the renderer. Live edits write to the working session, with the pointer drag grouped in the existing undo history. Saving still uses the existing explicit Pattern save.

Ran production Vite with headless Chromium 156.0.8078.4 at 1366 × 768 on a saved 3,564-bead pilot. Painted alternating five-bead groups through Row 30 to include wrapping across a five-section Pattern. In each mode, used one warmup and three recorded 25-step Bead Group width drags, then repeated in reverse mode order. Each sample verified the paired inputs, final width 161 in every rendered chart, unchanged total, and a working revision that was not ready to export. Recorded browser animation callback intervals, which include browser scheduling rather than physical input-to-display latency.

| Mode | Median p95 per pass (ms) | Worst interval (ms) | Drag duration (ms) |
| --- | --- | --- | --- |
| All sections | 16.7 / 16.8 | 16.8 | 649–817 |
| Single section | 16.8 / 16.7 | 16.8 | 420–438 |

Every measured drag delivered 25 input events and the preview updated throughout the gesture. Both modes displayed identical final layout. All sections took longer for the automation to deliver the gesture. An earlier profile pass had a 66.7 ms callback gap in All sections. The browser suite covers the full-width Visual Preview and sticky controls in both modes, plus stacked phone controls.

The independent reviews found that a styling draft could become valid after another setting changed and fall out of readiness checks. It now stays pending with Enter and Discard available. Restored incompatible charts now show the actual single-field recovery range where a value can resolve the conflict. Selecting its already displayed minimum with Home applies that correction. A slider drag returning to its starting value restores the prior Undo and Redo history. The desktop sidebar leaves room for editor padding at the bottom of All sections, so the settings and Apply stay within the viewport there as well.

Final `npm run verify` passed 213 unit tests, lint, type checking, the production build, 68 Chromium tests and the glyph check. `git diff --check` passed. Independent standards and spec re-reviews found no open issues. [Issue #83](https://github.com/bsul24/bead-chart-generator/issues/83) records the revised acceptance criteria. The branch remains uncommitted.

#### Human acceptance result

**Human acceptance passed for the revised #83 implementation. All changes are approved.** The walkthrough confirmed that live customization, All sections and Single section viewing modes, sticky Stringing Charts settings, and the full-width Visual Preview made Artwork substantially more usable.

#### Follow-up considerations

- Schedule a separate in-app Help modal ticket after #75 and before #76, once the complete workflow exists. Keep the modal concise and cover the native authoring workflow, designer tools, keyboard shortcuts, Artwork customization, and export.
- Before designing native equivalents of existing Import features, review the [original MVP specification](first-version.md), the Import implementation, and its acceptance tests. Reuse previously validated behavior and infrastructure where appropriate.

## Issue #74 implementation checkpoint

Base SHA `68e55d4fa7d60ee604812c4dccaf96392cb19d48`. Started with a clean `feat/74-native-svg-downloads` checkout after #83. [Individual SVG delivery](https://github.com/bsul24/bead-chart-generator/issues/74) · [Approved Artwork workflow and saved ownership](prototypes/native-artwork-45.md#native-artwork-workflow-and-saved-ownership) · [Approved presentation](#human-acceptance-follow-up-for-83) · [MVP SVG behavior](first-version.md#implementation-verification)

| Event | Ownership and visible result |
| --- | --- |
| Request while blocked or ready | Check the shared readiness contract again at the request entry point. When ready, snapshot the saved revision, Pattern name, applied settings and requested artwork before queueing. |
| Queue, activate or overlap | Use the existing serial delivery queue. One in-flight request per artwork and revision in this view. Other sections, artwork types and revisions can queue independently. Show queued and preparing status for the matching artwork and revision. |
| Switch Artwork tab, chart mode or section | Keep the requests and their snapshots in the owning Artwork view. The action and feedback follow the same artwork in both chart modes. Visiting Import preserves the mounted native view, as before. |
| Edit, leave pending input, or save | Keep each in-flight capture. Edits and pending input disable new requests and retries. A failed save retains the working edits and previous saved revision. On a successful save of a new revision, clear old feedback and show the new revision's actions. Older deliveries can still finish with their original contents. |
| Library becomes stale or refresh finds a different revision | Keep existing captures. Disable fresh requests and retries while the library is stale or the saved record differs from the view. A successful refresh that still matches restores eligibility. |
| Success, failure or retry | Update feedback only if the request still owns the slot for this artwork and saved revision. A failure identifies the stage or size limit. Retry is available only while that revision is current and ready. It resubmits the frozen SVG source, or recaptures from the same revision if capture itself failed. A newly saved revision offers a fresh Download SVG action. |
| Cancel, replace a Pattern, or return to Designer | Cancel retires the request and allows a fresh click. Returning to Designer or successfully replacing the Pattern disposes Artwork and cancels its outstanding requests. Release the waiting timer and captured SVG on cancellation. Check cancellation before generating and before handing off to the browser. A completed browser handoff cannot be recalled. Late results cannot write feedback or clear another request. Failed or canceled Pattern replacement keeps the owning view. |

The browser seam is the existing native Artwork flow and actual download events, with controlled delays at the browser boundary. Inspect the SVG files and verify request ownership through navigation, edits, saves, retries, switching and disposal. Keep Import's individual and ZIP regressions in the full run.

### MVP reuse

The [MVP specification](first-version.md), Import controls and Chromium download regressions established the per-preview Download SVG action, click-time snapshot, status and retry, and shared delivery queue. Native Artwork uses that queue, normalized Pattern filenames, the same chart serializer and outlined Roboto paths, the same UTF-8 byte limit, and the shared Blob download and URL cleanup. The Visual Preview passes its standalone renderer output directly to the common SVG validation and delivery functions. The existing readiness contract also gates the request entry point. A ready view's preview inputs match the saved Pattern, including its applied settings and marker. Each request holds that saved record and the requested SVG source.

The individual chart action copies the rendered section through the shared snapshot helper. Both chart modes get the same data from the full derived section list. That list can be derived from one saved Pattern and its settings without a mounted view. #75 can use that list with the shared Stringing Chart renderer and serializer for each section, independent of the selected or mounted preview. The delivery queue and native request ownership code have no dependency on chart navigation.

### Browser evidence and interaction profile

Captured two real downloads from the production build in Chromium 156.0.8078.4 using the synthetic 3,564-bead pilot named `Étoile / Canvas?`. The browser comparisons used a separate two-Swatch fixture with a saved motif edit. They checked the standalone Visual Preview against the mounted SVG and compared rasterized chart output with the matching preview, allowing for rasterization differences between live text and outlines. They checked transparent margins and a Skipped Stitch, marker and ruler settings, the 3,000,000-byte boundary, outlined labels, Combined and Broken out Row 38, and identical bytes for the same section in both chart modes.

| Browser download | Bytes | Intrinsic dimensions (px) | ViewBox |
| --- | ---: | --- | --- |
| `etoile-canvas-visual-preview.svg` | 1,097,684 | 200 × 124.49799 | `0 0 996 620` |
| `etoile-canvas-section-5.svg` | 130,563 | 200 × 138.659793814433 | `0 0 776 538` |

Profiled the base and candidate on the same machine with Vite production preview and headless Chromium. Each row shows three runs after a warmup. Tab timing starts at the Playwright click and includes two animation frames after the preview is visible. Download timing includes Playwright click and the browser download event. Checked five mounted charts, 3,564 Visual Preview bead faces, no page-level horizontal overflow on the charts tab, and completed files within the byte limit. The existing canvas benchmark has no download workload.

| Viewport | Action | Base (ms) | Candidate (ms) |
| --- | --- | --- | --- |
| 1366 × 768 | Open Stringing Charts | 72, 73, 74 | 73, 71, 74 |
| 1366 × 768 | Open Visual Preview | 162, 180, 180 | 178, 179, 179 |
| 1366 × 768 | Download Visual Preview / Section 5 | — | 75, 73, 73 / 55, 53, 54 |
| 390 × 844 | Open Stringing Charts | 73, 72, 74 | 105, 72, 74 |
| 390 × 844 | Open Visual Preview | 180, 179, 213 | 163, 179, 180 |
| 390 × 844 | Download Visual Preview / Section 5 | — | 74, 73, 73 / 55, 54, 53 |

### Review handoff

The working tree contains the uncommitted Artwork controls and request lifecycle, shared SVG delivery changes, Chromium regressions, and this checkpoint. The base remains `68e55d4fa7d60ee604812c4dccaf96392cb19d48`. Independent standards and spec reviews identified missing capture error feedback, cancellation that held the queue until its timer fired, and incomplete retry and Pattern-switch coverage. The fixes scope preparation and browser errors, release canceled work, and cover both artwork types through the affected transitions. The reviewers checked both native actions and the existing Import individual and ZIP callers. Follow-up reviews found no open issues.

`npm run verify` passed 213 unit tests, lint, type checking, production build, 74 Chromium tests including the Import regressions, and the generated glyph check. Lint, the production build and `git diff --check` also passed after the final failure-message adjustment.

### Human acceptance for #74

All manual acceptance tests passed. Human review approved individual Visual Preview and Stringing Chart SVG downloads, saved-revision readiness, fidelity to the saved artwork, equivalent downloads in All sections and Single section modes, applied settings persistence, and Canva compatibility for these SVGs. No outstanding findings for #74.

#### Acceptance walkthrough

1. Run `npm run dev` and open the URL printed by Vite. Create a native Pattern named `Étoile / Canvas?`, add a Swatch, and open Artwork before coloring it. Confirm Download SVG is disabled. Return to Designer, use **Fill all**, then open Artwork again. Confirm **Save to export**, save the Pattern, and confirm **Ready to export**.
2. In **Visual Preview**, click **Download SVG** and open `etoile-canvas-visual-preview.svg`. Compare the saved preview with the file, including upright letters, sparse rulers, transparent taper gaps, and the Terminal Bead below the regular bottom edge.
3. In **Stringing Charts → All sections**, download Sections 1 and 5. Open both `.svg` files. Section 1 has the enabled First-Row Marker, and Section 5 has Rows 38 through 29 with Combined Row 38. Switch to **Single section**, select Section 5 and download it again. Keep the two copies of `etoile-canvas-section-5.svg` under different names or in different folders. Use `cmp` to check that their contents match byte for byte.
4. In Artwork, stage **Broken out**, turn off the marker and rulers across the two tabs, and check that exports are disabled while the settings are pending. Apply the settings and check that exports are still disabled until you save. Download again and confirm the changed settings in the files. Reopen the saved Pattern and repeat one download to check that the same settings persist.
5. Run the focused Chromium cases below for deterministic queued and active delivery, duplicate prevention, delayed errors and success, cancellation, retry and Pattern replacement. Review the uncommitted diff before approving a commit.

```sh
node --test --test-name-pattern='native (individual SVG|SVG|Stringing Chart retry)' tests/outline-editor.browser.mjs
```

## Issue #75 implementation checkpoint

Base SHA `aba3f81d82bc727b676c026d9d562334c0a9c183`. Started with a clean `feat/75-native-chart-zip` checkout after #74. [Native chart ZIP](https://github.com/bsul24/bead-chart-generator/issues/75) · [Approved saved ownership](prototypes/native-artwork-45.md#native-artwork-workflow-and-saved-ownership) · [Individual SVG decisions](#issue-74-implementation-checkpoint) · [MVP export workflow](first-version.md#implementation-verification)

| Event | Ownership and visible result |
| --- | --- |
| Request and queue | Use the native export readiness gate. Capture the saved record, Pattern name and complete laid-out section list. Queue one archive per saved revision through the same queue as individual native and Import files. Duplicate clicks keep the original request. |
| Generate and deliver | Render each captured section with the chart renderer and serializer used for individual SVGs. Report section progress to the owning request. Hand off the completed archive once, with one individually named SVG per section. |
| Navigate, edit, or save | Chart navigation and Import workspace navigation preserve the native owner. Pending settings, unsaved changes and stale revisions block new requests and retries. Saving a new revision clears old feedback. Older captures can still finish with their original contents. |
| Fail or retry | Only the owning request shows an error. A section failure identifies its section and leaves no partial download. Retry uses the capture while its saved revision is ready. A newer revision starts a fresh request. |
| Cancel or dispose | Retire only that request. Returning to Designer or replacing the Pattern disposes its Artwork requests. Canceled work releases the queue and ignores late progress, success or failure. An already delivered browser download remains available. |

The verification boundary is actual browser downloads and visible request feedback. Compare every ZIP entry against the corresponding individual file while only one section is mounted, then exercise overlapping work and delayed browser operations. Run the existing Import workflow regressions, including click-time delivery, correction, draft recovery, re-import and layout preferences.

### Review handoff

The working tree contains the uncommitted native Artwork download control and request lifecycle, the detached chart rendering path, the shared ZIP builder, and Chromium regressions. Native requests and the Import wrapper each use one delivery queue slot per file. The native ZIP yields between sections and can retire while a browser byte read remains pending.

Standards and spec review covered the uncommitted diff, including the new source files. Review traced native Visual Preview SVG, individual Stringing Chart SVG, and ZIP through saves and Pattern replacement, and checked Import's individual SVG and ZIP callers. The regression now counts archive entries before duplicate names could be collapsed, and verifies both workspaces' files while their requests share the queue. The control and hook each select format-specific behavior from the existing artwork key. Follow-up spec review found no open findings.

The initial full Chromium run caught a chart scroll regression after **Next**. The ZIP action now sits beside the Artwork tabs, above the chart navigation. In a same-machine development run at 1280 × 720 with an 18-row grouping, **Next** selected Section 2 and put the chart at y = 108.17 px before and after the change. The Playwright click through the verified section and bounding box took about 76 ms in each run. The existing case also verified settings reachability and stacked previews at 390 × 844.

`npm run verify` passed all 213 unit tests and 78 Chromium regressions, including Import correction, draft recovery, re-import, layout preferences and both download actions. Lint, type checking, the production build, the generated glyph check and `git diff --check` passed. The four ZIP regressions and the chart navigation layout case also passed in Chromium against the production build. Both review follow-ups found no open issues. The next checkpoint is human review of the uncommitted diff.

### Human acceptance for #75

All manual acceptance tests passed. Human review approved complete ZIP delivery, equivalent archive contents in both chart viewing modes, individual SVG equivalence, saved-revision readiness, Canva compatibility and continued Import download behavior. No outstanding findings for #75.

## Digital guide acceptance

Karli accepted both regenerated artworks for [#76](https://github.com/bsul24/bead-chart-generator/issues/76) and [#45](https://github.com/bsul24/bead-chart-generator/issues/45). She saved the Pattern, reopened it, repositioned a motif, saved again and regenerated the Stringing Charts and Visual Preview from that second save. Combined and Broken out Row 38 and configurable Stringing Section grouping passed. Karli needs no additional Terminal Bead cue.

Karli created the Pattern natively without Bead-n-String. Assignments, Stringing Quantities and both exported artworks matched the saved design. The PDFs used her actual Worksheet and intended landscape template. At her intended digital reading size, Karli could read the Bead Letters, row numbers, rulers and Indicator Bead labels, distinguish taper gaps, follow the instructions and resume a row.

Independent inspection found vector artwork in both Canva PDF Standard and PDF Print with default options. Visual Preview pages measured 11 × 8.5 inches landscape with artwork approximately 10.4 inches wide. Sample Worksheet pages measured 18 × 24 inches. The [earlier raster result](prototypes/native-artwork-45.md#early-canva-smoke-test) applied to the prototype. Karli plans digital distribution, so the pilot checks readability in the digital guide. No physical print test was required or performed.

### Human review checkpoint

Documentation base `5e86bc2e63b714fae367385afd713d6f02182c8e`. Only this record and the two Canva prototype notes have uncommitted changes. The [acceptance report](https://github.com/bsul24/bead-chart-generator/issues/45#issuecomment-7753108993) records the verdict and measurements without private files. No artwork defect was reported.

The [#73 walkthrough](#review-handoff-for-73) verified that disabling final partial merge changed five sections to six without changing quantities. [#74](#human-acceptance-for-74) covered saved artwork fidelity and [#75](#human-acceptance-for-75) covered ZIP equivalence.

All acceptance criteria for [#76](https://github.com/bsul24/bead-chart-generator/issues/76) and #45 are satisfied. Both issues remain open for human review. Review the wider [#46 walkthrough](https://github.com/bsul24/bead-chart-generator/issues/46) separately against [#38](https://github.com/bsul24/bead-chart-generator/issues/38).

## Issue #59 implementation checkpoint

[Approved autosave lifecycle and human acceptance](https://github.com/bsul24/bead-chart-generator/issues/59) supersede the workspace-wide lock during ordinary saves in the [#61 plan](#issue-61-implementation-plan). Base `93fd57380b96757ab71f335d2a9e5564db65b45c`. The workspace, navigation, Help, editing session, library, tests and this record are modified locally. The new `src/useNativeAutosave.ts` is untracked. No commits.

Manual Save and autosave capture committed edits through the same path. Reviewed first Save, clean verification, ordinary retry, conflict copy, Open, Create, Restore and Upgrade. Restore now retains the reviewed revision across external changes. A failed read preserves the session and blocks unsafe writes. If reading recovers and writing fails, guidance switches to write recovery. Late results preserve newer selections and feedback. Both individual SVG and ZIP requests still use the saved revision. The old mid-stroke Save expectation now checks that cancellation releases a queued Save without persisting preview paint.

`npm run verify` passed 215 unit tests, 87 Chromium tests, lint, production build and glyph verification. A separate production Chromium run observed a Swatch-only edit persisted during Import about 32 seconds after starting the interaction. Restore as a copy retained the color. Holding the library lock while editing verified that the second change kept its own deadline and left the original untouched.

### Interaction profile

[Standard runner and workloads](interaction-benchmark.md) on the same i7-8700K, Node 24.18.0, headless Chromium 156.0.8078.4, 1920 × 1080 at scale 1. One warmup and three measured runs per mode. Frame ranges overlapped, so both runs were repeated. The repeat includes the final recovery fixes. Each cell lists the three p95 frame gaps in milliseconds.

| Mode and gesture | Base | Working tree | Base repeat | Working tree repeat |
| --- | --- | --- | --- | --- |
| Development `dragPaint` | 16.7, 16.7, 16.8 | 16.7, 16.7, 16.7 | 16.7, 16.8, 16.8 | 16.7, 16.7, 16.7 |
| Development `dragSmallMotif` | 16.7, 16.7, 16.8 | 16.7, 16.8, 16.7 | 16.7, 16.7, 16.7 | 16.7, 16.7, 16.8 |
| Production `dragPaint` | 16.7, 16.7, 16.7 | 16.7, 16.7, 16.7 | 16.7, 16.7, 16.7 | 16.8, 16.8, 16.7 |
| Production `dragSmallMotif` | 16.7, 16.8, 16.7 | 16.7, 16.8, 16.8 | 16.7, 16.7, 16.7 | 16.7, 16.7, 16.7 |

Median p95 values stayed within 16.7–16.8 ms. The maximum interval was 33.3 ms once in baseline production painting and at most 16.8 ms in the working tree. Production paint took 758–799 ms before and 758–824 ms after, rounded. Every drag delivered 45 moves. Paint retained exactly 91 positions across a seam shift. The three-bead motif landed with one overwrite and exactly three selected positions.

Independent spec and standards reviews found no remaining issues after fixes. `git diff --check` passed.

### #59 concurrent library refresh follow-up

| Event | Expected transition |
| --- | --- |
| A refresh finds the old saved revision while Save waits for the lock | Keep the write pending. Preserve changes to unrelated Patterns. The locked comparison still decides whether writing is safe. |
| A refresh sees a different revision during an ordinary save | Hold the observed revision until the result identifies the writer. A match advances the baseline without conflict. A different revision, deletion or rejected write with a confirmed mismatch retains conflict recovery. Preserve working edits and history. |
| A library change overlaps a successful save, verification, copy, Restore or Upgrade | Publish the accepted session first and check the current library against its identity. Keep the latest library and selection. Failed reads leave the revision unverified. Obsolete results cannot clear newer conflicts. |

The original session comparison assigned a conflict the same request order as the pending write. Its success could advance the baseline while leaving conflict feedback in place. Delaying delivery of a completed Web Lock result reproduced this in two tabs and exposed a second issue. Publishing the returned library could erase a more recent selection from the list.

In Chromium 156 a two-tab probe observed 964 of 1,000 external storage events during an outstanding request and zero between the synchronous write and delivery of its result. This fits [Web Locks §2.4](https://www.w3.org/TR/web-locks/) and [Web Storage event dispatch](https://html.spec.whatwg.org/multipage/webstorage.html#the-storage-interface). In the production workspace a second tab holding the real lock changed the library while Save waited. An unrelated entry and selection survived, and replacing the active revision required recovery. The regression tests deliberately delay the request or its result to cover both boundaries.

| Selection during first Save or Save as a copy | Expected result |
| --- | --- |
| No intervening selection | Select the newly saved entry. |
| The browser reports a selection change, including switching away and back | Keep that choice when the save completes so Open targets the selected Pattern. |

The initial verification run timed out opening a Pattern in the SVG cancellation test before export started. A controlled delay reproduced the selection error. Save compared names and could replace a newer selection of the original name. It now compares selection identity. The keyboard regression changes entries and returns to the original one while Save is pending, then verifies Open. Additional production checks delayed Save as a copy, Restore, Upgrade and clean Save results while another tab added a Pattern. Each retained the new entry and the intended selection.

Follow-up review remains uncommitted on `93fd57380b96757ab71f335d2a9e5564db65b45c` with the same working tree scope as above. This supersedes the earlier verification counts. `npm run verify` passed 218 unit tests, 91 Chromium tests, lint, build and glyph checks. The strengthened keyboard test and SVG cancellation test also passed together in a separate run. Independent spec and standards reviews have no remaining findings. The concurrency changes leave gesture handling unchanged.

### Human acceptance for #59

**Passed on December 16, 2026.** All manual tests in the [#59 verification checklist](https://github.com/bsul24/bead-chart-generator/issues/59#verification-for-implementation) passed. The walkthrough covered first Save and exit warnings, Swatch-only changes through reopen and backup/restore, continuous editing and Undo/Redo across autosaves, independent Import persistence, storage failures and two-tab conflict recovery.

The implementation remains uncommitted on `93fd57380b96757ab71f335d2a9e5564db65b45c`. [Issue #59 remains open](https://github.com/bsul24/bead-chart-generator/issues/59#restart-checkpoint) pending explicit commit approval.

## Issue #99 save lifecycle refactor

Review base `ba64be5f9e72daf076fb0fd68eb8b78ca5b3e402`, clean at handoff. [Approved scope and baseline checks](https://github.com/bsul24/bead-chart-generator/issues/99) carry forward the [#59 acceptance](#human-acceptance-for-59) and [refresh follow-up](#59-concurrent-library-refresh-follow-up). Keep the editing-session transitions and locked library transactions. Move scheduling, write ownership, and publication into a browser-independent lifecycle with a subscribed snapshot and injected clock and storage. The same interface drives the workspace and controlled-time lifecycle tests. No intentional change to user-facing behavior.

| Event | Expected transition |
| --- | --- |
| First explicit Save or edit of a saved Pattern | A new Pattern waits for Save. The first committed divergence from the saved baseline or in-flight capture starts a 30-second deadline. Later edits retain it. Undo to that baseline clears it. |
| Gesture, Create, Restore, Import, or browser visibility | Gestures and replacement forms defer starts. Release and cancellation recheck committed work at the original deadline. Import leaves scheduling active. Visibility checks overdue work once. |
| Save starts or another Save is requested | Capture the session, committed design, and expected revision. A clean explicit Save verifies. During a write, coalesce repeated Save requests into one follow-up if work remains. Preserve edits and history. |
| Save settles | Accept the capture as baseline on success and preserve later work and its deadline. Ordinary failures preserve baseline and schedule an eligible dirty retry. First Save and copy failures require explicit retry. Confirmed conflicts suspend autosave until a copy or fresh session. |
| Refresh or selection overlaps a write | Verify a readable library against the active session. If a refresh overlaps completion, accept the capture or replacement before rereading the library. Preserve intervening selection by identity and retain confirmed conflicts. |
| Open, Create, Restore, or Upgrade | Block replacement while a write owns the session. Successful replacement retires the former timer, queued intent, and gesture holds. Restore writes only against the reviewed revision. Failure or cancellation leaves the current session and history available. |
| Exit or Artwork | Warning and discard checks compare committed work with both the saved baseline and any in-flight Save capture. Artwork uses the current verified saved revision. |

### Implementation review checkpoint

The approved baseline recorded 220 Vitest tests and 15 focused Chromium scenarios passing. The uncommitted diff replaces the autosave hook with the lifecycle, wires it to the workspace, and adds controlled-clock tests. `npm run verify` passed 235 Vitest tests, 102 Chromium tests, lint, type checking, the production build, and glyph verification.

The spec and standards reviews checked Save, Save as a copy, Restore, and Upgrade against the shared write path and found no open issues after follow-up. The lifecycle now validates Restore replacements against the reviewed library snapshot. Controlled tests cover that guard, a queued clean Save, Undo and retry during saves, delayed revision results, and callbacks from a replaced session. The next checkpoint is human review of the uncommitted diff.

### #99 interaction profile

Ran the [standard benchmark](interaction-benchmark.md) on the same i7-8700K under WSL2, Node 24.18.0, and headless Chromium 156.0.8078.4 at 1920 × 1080 and scale 1. Each development and production workload used one warmup and three measured runs. Repeated the comparison in reverse order after the initial ranges overlapped. The table gives each run's p95 frame interval in milliseconds.

| Build and workload | Base | Refactor | Base repeat | Refactor repeat |
| --- | --- | --- | --- | --- |
| Development paint drag | 16.8, 16.7, 16.8 | 16.7, 33.3, 16.7 | 16.7, 16.8, 16.8 | 16.7, 16.8, 16.8 |
| Development small motif drag | 16.8, 16.7, 16.7 | 16.8, 16.7, 16.7 | 16.7, 16.8, 16.8 | 16.8, 16.8, 16.8 |
| Production paint drag | 16.7, 16.8, 16.7 | 16.7, 16.8, 16.8 | 16.7, 16.7, 16.8 | 16.7, 16.8, 16.7 |
| Production small motif drag | 16.7, 16.8, 16.8 | 16.7, 16.7, 16.8 | 16.7, 16.7, 16.8 | 16.7, 16.8, 16.7 |

Median p95 stayed within 16.7–16.8 ms. Both versions had development paint gaps near 33 ms, and one refactor development motif drag had a 33.3 ms maximum gap. Production maxima were 16.8 ms. Every drag delivered all 45 moves. Paint retained exactly 91 positions after shifting the seam, and each motif landed with exactly three selected positions and one overwrite.
