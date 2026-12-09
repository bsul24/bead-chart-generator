# Native authoring geometry experiment

[Open the disposable prototype](native-authoring-geometry.html). It opens directly in a browser. The private screenshots load from the local checkout when present.

## Experiment plan

Which geometry must a saved Pattern preserve so that reopening it reproduces both the editable layout and the Stringing Order? Compare explicit Skipped Stitch positions with a compact taper recipe and a layout with the same counts and different gap positions. The experiment follows the [discovery criteria](../native-authoring-discovery.md#geometry-prototype), the [structure, color, and view decision](../adr/0001-separate-crochet-structure-from-color-and-view.md), and the [native artwork decision](../adr/0002-derive-native-artwork-from-one-complete-design.md).

| Event | State and observable result |
| --- | --- |
| Select or reset a fixture | Restore its geometry, paint, First-Row Marker, and default Seam Offset. Clear the scratch snapshot and selection. |
| Shift the seam | Change projected coordinates. Keep Design Row and slot identities, paint, roles, and Stringing Order. |
| Paint, clear, or try a Skipped Stitch | Update one paintable position. A locked gap rejects the edit and allows another attempt. An Unassigned Bead Position remains editable and blocks final native artwork. |
| Toggle the First-Row Marker | Change grouping while keeping the marker's position and expanded sequence. |
| Change the geometry comparison | Compare the two spacing rules against the traced Test B or Test C gaps. Use each fixture’s observed left anchors and carry paint by Stringing Order. Keep the scratch snapshot intact. |
| Save or reopen a scratch snapshot | Save geometry and paint in memory. Reopen by rebuilding from the captured data at the default Seam Offset. Reset clears the snapshot. |

## Closure assessment

A saved Pattern needs stable paintable positions and the crochet structure that gives those positions meaning. For the pilot, preserve the dimensions, canonical row and slot identity, and enough information to recover the exact Skipped Stitch positions. Explicit gap slots are the evidence-backed representation for the pilot. The compact recipe fits both tapered fixtures when given their traced left anchors, a 48-slot separation, and the observed widening rule.

A wrong taper can pass all stringing checks. Moving the three right anchors one slot left changes 12 locked positions across the four taper rows. Assigning the same paint in canonical order then yields identical expanded colors and row totals. Dimensions, bottom depth, and even a complete instruction sequence leave those two layouts indistinguishable.

| Preserve | Derive for the tested fixtures |
| --- | --- |
| Dimensions and a stable canonical row and slot identity | Spiral Compensation row lengths using the observed phase |
| Exact Skipped Stitch slots, or a recipe that reconstructs them exactly | Paintable slots and the Indicator Beads bordering the traced gaps |
| Color assignments keyed by position, including the ability to leave a slot unassigned | Expanded instructions and Bead Groups from canonical traversal and paint |
| First-Row Marker identity or a proven rule that fixes it, and the option to show it | The isolated marker group and its highlight |
| A definition of the canonical layout if its rules evolve | Staggered coordinates and seam wrapping from the current view |

The exploratory geometry phase is complete. The fixtures and manual walkthrough establish the separation between Pattern structure, paint, and view. The pilot representation is recorded in ADR 0003. [Saved Pattern geometry](../adr/0003-preserve-explicit-native-pattern-geometry.md) A pilot can use explicit geometry while it learns which parameterized rules need support. Treat the absolute left anchors, widening at other depths and Spiral Compensation phases, and the marker placement on other geometries as assumptions until there is evidence for them. The two tapered fixtures cover one depth, height, and phase. Only Test B has a paired shifted screenshot. Any seam behavior relied on by an editing task can be checked against that task.

The prototype leaves linked bottom coloring, purchase quantities, and the extra glyph’s identity open. Model the native Visual Preview and Stringing Charts from the same canonical positions. The glyph’s presence in the reference Visual Preview warrants checking its intended crochet role if it matters to the pilot’s Worksheet.

## Test C

The settings screenshot `141054` shows width 96, height 12, bottom depth 4, and 8/0 beads. To trace the geometry independently, sample the centers of the tilted cells in the colored screenshot `141221`. The intact rows establish a horizontal pitch of approximately 16.54 pixels. Number slots from the left of each staggered row and classify blue, red, and white centers. Cross-check the white gaps against the unassigned screenshot `141139` and the taper close-ups `141301` and `141311`.

| Fixture | Row 9 left gap starts | Row 9 right gap starts | Separation |
| --- | --- | --- | --- |
| Test B, width 95 | 35, 40, 45 | 83, 88, 93 | 48 |
| Test C, width 96 | 36, 41, 46 | 84, 89, 94 | 48 |

For each Test C gap, Row 10 retains the Row 9 start and widens to two slots. Row 11 starts one slot earlier and has three slots. Row 12 starts two slots earlier and has four. This reproduces all 60 traced Skipped Stitches. Both spacing rules predict 48 at width 95. At width 96, `ceil(width / 2)` predicts the observed 48, and `floor(width / 2) + 1` predicts 49 and places the right gaps one slot too far right. The observed left anchors are inputs in both comparisons. They also moved one slot between fixtures, so the result settles this spacing comparison without explaining absolute placement or proving a universal rule.

The PDF gives the row totals `97, 96, 96, 97, 96, 96, 97, 96, 90, 85, 78, 72`. The trace independently reproduces the expanded colors in all 12 rows, including the red taper landmarks and bottom row. The PDF outlines the second group of `1A 1A 95A`, isolating the blue bead at index 2. Without asymmetric Row 1 colors, Test C does not independently locate the marker in the editor.

| Test C color | Stringing Order | Shopping List | Difference |
| --- | ---: | ---: | ---: |
| Blue (A) | 988 | 1,048 | +60 |
| Red (B) | 108 | 109 | +1 |
| Total | 1,096 | 1,157 | +61 |

The regular lattice has 1,156 slots. Removing 60 gaps leaves 1,096 beads. The colored editor shows one red glyph below those rows, and the image embedded in the PDF’s Design Preview shows it too. The Shopping List excess matches the 60 gap positions and the one extra red glyph numerically, just as in Test B. The materials do not establish what the glyph represents or how the Shopping List counts positions.

## Earlier reference checks

- **Test A.** Using the painted editor screenshot `003318` and `different-colors.pdf`, the stagger places the three upper landmarks and the single bottom landmark in the expected slots. Every third row starting at Row 1 has 32 slots. The remaining rows have 31, for a total of 376. All 12 expanded rows match. The filled export `filled.pdf` independently reports 376 beads.
- **Test B.** Compare the default `032640` screenshot with **Left taper corner** and **Right taper corner**. The gap starts in Row 9 are Slots `35, 40, 45` and `83, 88, 93`. Row 10 shares those starts with two slots per gap. Row 11 starts one slot earlier with three per gap. Row 12 starts two slots earlier with four per gap. The two side-by-side corner crops include intact Row 8 for alignment. The supplied right close-up shows the seam-side taper and terminal glyph. The supplied left close-up shows the far-left editor edge and bottom boundary. The left taper cluster itself is in the full screenshot.
- **Stringing and seam.** Extracted and compared the ordered Bead Groups from `Bead-n-String(3).pdf` and `Bead-n-String-shifted-left.pdf`. Both contain `96, 95, 95, 96, 95, 95, 96, 95, 89, 84, 77, 71` beads by row, totaling 1,084. All expanded colors match the prototype, including the yellow marker at bead 2 of Row 1. The shifted screenshot `033228` shows the purple bead immediately before the vertical step and red, yellow, and green immediately after it. The prototype’s reference Seam Offset reproduces that placement while preserving all rows and the marker.
- **Unresolved right edge.** Test B has an additional red glyph below the right edge in the default editor view. The 95 Row 12 slots already account for 71 beads after excluding the 24 Skipped Stitches. The dashed glyph is shown separately in the comparison and is excluded from the editable slots and Stringing Order. The reference does not establish whether it is a duplicate projection or a distinct position.
- **Edit and reopen.** A Skipped Stitch rejects painting. Clearing an Indicator Bead keeps its structural role and leaves an editable Unassigned Bead Position. An unfinished Pattern can be captured in memory and its missing colors remain visible after reopening. Snapshot reopen restores canonical geometry, paint, and marker state and resets the Seam Offset. The red boundary is fixture paint.

## Review handoff

Base commit `85aa7542a5fa5125f1169d7a7513d1b09725a69f`. The review covered the disposable HTML prototype and its experiment notes. The production build compiles without the prototype.

The project maintainer’s manual walkthrough confirmed the Test A and Test B spatial and interaction checks. An independent review reproduced the three fixture totals, expanded stringing sequences, marker indices, competing spacing rules, and locked-gap counterexample and reported no blocking findings. Karli’s acceptance of native authoring remains pending. A local Firefox run exercised all three fixtures, both Test C geometry candidates, the reference crops, and reopening a candidate recipe. The existing seam, marker, locked-gap, counterexample, and unfinished snapshot checks also passed. All 144 production unit tests, lint, and the production build passed.
