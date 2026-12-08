# Native authoring discovery

The pilot succeeds when Karli creates a representative Pattern, saves and reopens it, makes a meaningful revision, and uses its exported Stringing Charts and Visual Preview in a real Canva Worksheet. The representative Pattern and revision determine which editing operations the pilot needs. Karli needs to keep multiple Patterns and recover editable copies independently of Bead-n-String. Production import, re-import, and chart export remain available during development. The Cat Moon transfer trial informs subscription cancellation and can run on its own schedule without gating the native pilot. Cancellation also depends on covering recurring workflows the pilot may miss.

The questionnaire answers, Designer Guide and interface screenshots, and controlled experiment exports are kept locally in `docs/examples/native-authoring-research/`. The [first-version requirements](first-version.md) describe the production workflow.

## Confirmed behavior in the reference workflow

- Read displayed stringing instructions left to right. Crochet Order reverses Stringing Order for a pre-strung batch because the last bead strung is the first bead crocheted. Karli confirmed that the First-Row Marker identifies the last stitch of the first crochet round. The marked bead is second in the exported sequence in the tested examples and can split a run of one color.
- Beginning with Design Row 1, every third row contains one extra bead for spiral compensation. Test A, 31 stitches around by 12 rows with no bottom, has 32 beads on rows 1, 4, 7, and 10 and 31 on the other rows, totaling 376 beads.
- In Test B, 95 stitches around by 12 rows with a bottom depth of four, the instruction row counts are `96, 95, 95, 96, 95, 95, 96, 95, 89, 84, 77, 71`, totaling 1,084 beads. The Shopping List reports 1,145. The 61-bead difference remains unexplained.
- Unassigned Bead Positions are editable and omitted from Bead-n-String instructions. Skipped Stitches are locked. Indicator Beads start unassigned and can be recolored independently of the decrease structure.
- Seam Offsets changed the editor view while preserving the exported instructions in the tested cases. The asymmetric fixture also shows vertical displacement where the editor view wraps. Existing Pattern dimensions can be changed. How edits are preserved through a resize needs evidence if required in the pilot.

## Karli's preferences and working needs

- Karli wants the First-Row Marker to be optional. With it enabled, isolate the exact bead and highlight it. With it disabled, same-color beads can appear in a combined group such as `96A`.
- She regularly uses individual painting, fill, and undo. Her top desired additions are copying and pasting selected motif beads, moving selected motif beads, and using center or corner guides. She reported wanting moves to fail when they hit other design elements, an edge, or a locked position. Seam viewing, bead quantities, and estimated finished dimensions are recurring needs.
- She often duplicates Patterns and wants dimensions, colors, and both artwork settings copied. Her usual computer is sufficient. She expects to keep roughly 10 of 23 existing designs editable and named her Cat Moon draft for a transfer trial.
- The Canva Visual Preview should include Bead Letters and row and column numbers. She wants control over bead proportions, spacing, outlines, labels, and stagger, with preferred formatting carried forward.

## Working hypotheses and open decisions

- The observed row counts fit a model that removes 6, 12, 18, and 24 beads in successive bottom rows after spiral compensation. The last four rows in Test B and the older 38-row references fit this calculation despite different spiral phases. Karli describes three pairs of Indicator Beads at each of two corners per bottom row, with a Skipped Stitch between each pair. Counts alone cannot identify the corner anchors, exact positions, or how the row turns at the seam.
- The asymmetric tapered fixture supplies reference geometry for one configuration. It leaves the generalized Skipped Stitch placement rule open. The vertical wrap is observed editor behavior. Whether the pilot needs to reproduce it depends on Karli's seam-editing task.
- Bead-n-String links the paint color of the observed bottom boundary. Its purpose is unknown. Before treating linked coloring as a native design rule, ask whether Karli uses it for a crochet step or to save editing time.
- Native artwork comes from one saved design with complete coloring for final export. An unfinished design can be saved and previewed. See the [structure, color, and view decision](adr/0001-separate-crochet-structure-from-color-and-view.md) and the [native artwork decision](adr/0002-derive-native-artwork-from-one-complete-design.md). The saved representation is open.
- Imported instructions can support Stringing Charts without establishing a complete editable layout. Unassigned positions are omitted, and exact Skipped Stitch positions need verification. Use Cat Moon to test one editable transfer.
- The source library contains paired Stringer entries labeled “Pattern” and “For Generator.” Whether Karli needs distinct repeatable outputs or uses the pair as a workaround is open. The Shopping List discrepancy matters if Karli uses those totals to buy beads or document materials.

## Asymmetric tapered fixture results

The default `Bead-n-String(3).pdf`, the `Bead-n-String-shifted-left.pdf` export, and the editor screenshots and corner close-ups are in the local `geometry/TestB/` reference folder.

- All 12 rows match Test B's predicted counts, totaling 1,084 beads. Section 1 reads `1D 1E 1A 92B 1C`, corresponding to red, yellow, green, blue, and purple. The First-Row Marker is on the yellow bead, second in this exported sequence.
- The default and shifted exports have identical ordered Bead Groups and expanded sequences for all 12 rows. The First-Row Marker, Shopping List, and exported Visual Preview are also identical. In the shifted editor, the wrapped portion is vertically displaced.
- Painting one of the bottommost beads recolors the linked boundary, including beads bordering the corner gaps. The fixture kept this boundary red and placed individually editable landmarks nearby. The linked region contributes 12 beads in each of Rows 9–11 and all 71 beads in Row 12.
- The Shopping List contains 60 more blue beads and one more red bead than the instructions. The blue difference equals the cumulative skipped-position count across the four taper rows. This numerical match leaves the cause open.

## Geometry prototype

Use a disposable prototype to establish spatial correctness and stringing correctness before choosing the saved Pattern representation. Use Test A to check Spiral Compensation and asymmetric Test B to check the tapered geometry. Keep the prototype separate from the production import workflow.

- Compare the staggered bead positions and locked gaps with the reference screenshots, including both corner close-ups. Matching row counts alone is insufficient evidence of placement.
- Compare ordered bead sequences, row totals, and the First-Row Marker with the reference exports. The marked bead is yellow and second in the asymmetric Test B sequence. A Seam Offset must preserve the sequence and marker even when the editor view wraps.
- Leave linked bottom coloring out of the prototype's geometry rules while Karli clarifies its purpose. The required editor behavior at the seam can wait for a concrete editing task.
- Treat a fit to the reference fixtures as evidence for those configurations. Run another manual experiment only when the prototype exposes a specific ambiguity that matters to the pilot. Pick a case where the candidate rules predict different results.

Cat Moon migration, purchasing quantities, the scope of the upcoming Pattern revision, and the purpose of the paired Stringer entries remain separate discovery questions.

## Asymmetric tapered fixture procedure

1. **Duplicate Test B or recreate it.** Use 95 stitches around, 12 Design Rows, 8/0 beads, bottom depth 4, and the default Seam Offset. Fill all paintable positions blue. Capture setup and a full editor view. This holds dimensions and spiral phase fixed and gives the bottom rows a uniform background.
2. **Mark Row 1.** In the default view, paint the first, second, and third paintable positions from the left red, yellow, and green, respectively. Paint the rightmost position purple. If the First-Row Marker is separately visible elsewhere, record its position and give that bead a distinct color too. Capture a Row 1 close-up with both ends in view, or two crops with clear left/right labels. Match the colors to the expanded instructions and identify the outlined bead. In the tested reference the outline is on bead 2 of the exported sequence.
3. **Mark both corners.** In Design Row 9, the first taper row, pick the middle visible gap in each corner. Paint the closest paintable position immediately to either side in the same Design Row. In the left corner use red on the left and yellow on the right. In the right corner use green on the left and purple on the right. If a gap is at the seam, follow the row across the seam and annotate the wrap. Try painting one gap and capture that it stays blank while its neighbors accept color. Take zoomed crops of both corners covering Rows 8–12. Mark the target gaps on copies of the screenshots and use Row 8 as an intact alignment reference when tracing the stagger into the bottom. If a wedge spans several positions, record what is visible and identify the two bordering beads.
4. **Export at the default offset.** Save the marked Stringer PDF or full copyable page text, plus the Original color-to-letter key and a screenshot of the Row 1 outline. Keep the Shopping List with the reference. Use the same grouping for both exports, preferably one row per section if available, with the final merge disabled. Expand the groups and trace the marked colors. Test B predicts `89, 84, 77, 71` beads on Rows 9–12 and 1,084 overall. Record any mismatch alongside the evidence.
5. **Shift the view and export again.** Move the Seam Offset far enough for one colored landmark to cross the visible seam, without painting or changing settings. Capture the full shifted view and the Row 1 outline, and export in the same format with the same settings. Compare all expanded instruction rows by color, using the keys if letters changed. Compare the marked bead's index separately. This checks whether the view moved while the instructions and First-Row Marker stayed tied to the design.

Keep the artifacts under `docs/examples/native-authoring-research/geometry/`. The fixture tests one geometry and spiral phase. Try a second width or bottom depth only if the upcoming Pattern needs it or competing placement rules still fit this evidence.
