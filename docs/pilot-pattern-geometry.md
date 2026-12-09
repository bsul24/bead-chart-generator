# Verified pilot Pattern geometry

The [pilot geometry fixture](../src/lib/pilot-pattern-geometry.ts) covers 95 stitches around, 38 Design Rows, 8/0 beads, and a four-row tapered bottom. The fixture gives each slot a stable one-based `row:slot` identity and stores the First-Row Marker as `1:2`. The editor and both native artworks can use the same geometry under [ADR 0003](adr/0003-preserve-explicit-native-pattern-geometry.md).

## Positional evidence

The embedded Design Previews provide the positional check. Fit a staggered lattice to the occupied upper rows and keep that alignment through the taper. In the 400 × 201 previews, the pitch is about 3.886 pixels between slot centers and 4.619 pixels between rows. Number slots left to right within each Design Row in the default view. Two previews independently expose all 60 gaps as light, partially transparent cells between opaque beads. One other preview colors some gap centers like the bordering beads, so it serves as a sequence cross-check using the independently traced gaps.

At that scale the default view steps the row origin about 1.09 pixels to the right for the second Design Row of each three-row block and 2.18 pixels to the right for the third, relative to the first row of the block. Each successive three-row block starts about 0.49 pixels to the left of the previous block. These measurements define the relative stagger and drift for the handoff.

| Design Row | Slots | Left Skipped Stitch slots | Right Skipped Stitch slots | Beads |
| --- | ---: | --- | --- | ---: |
| 35 | 95 | 35, 40, 45 | 83, 88, 93 | 89 |
| 36 | 95 | 34–35, 39–40, 44–45 | 82–83, 87–88, 92–93 | 83 |
| 37 | 96 | 34–36, 39–41, 44–46 | 82–84, 87–89, 92–94 | 78 |
| 38 | 95 | 33–36, 38–41, 43–46 | 81–84, 86–89, 91–94 | 71 |

Spiral Compensation adds Slot 96 in Rows 1, 4, 7, and every third row through Row 37. The 12-row prototype adds its extra taper slot in the second taper row. The 38-row pilot adds it in the third. In the pilot, the first gap moves one slot left between Rows 35 and 36 and keeps that start in Row 37. The fixture lists the observed slots directly.

Each gap has two structural Indicator Beads, one immediately before it and one immediately after it in the same Design Row. This matches the designer’s description of the paired decrease cues and the colored boundaries in Rows 35–37. In Row 38, neighboring gaps within a corner share their bordering bead. There are 12 distinct Indicator Beads in each of Rows 35–37 and eight in Row 38. The uniform paint across Row 38 leaves the roles indistinguishable by color there. The traced gaps and the paired-decrease rule determine those positions.

## Traversal and First-Row Marker

After tracing the gaps, read the remaining bead centers from left to right within each Design Row. Compare the rows from top to bottom with the numbered Crochet Rows in the instruction export. Classify the colors using each reference’s Original swatches, then compare the trace with the expanded Bead Groups. All 38 expanded rows matched in both complete instruction references. They independently give 3,563 beads and the four taper totals in the table. The lattice contains 3,623 slots, including the 60 Skipped Stitches.

Both exports draw the First-Row Marker outline around the second singleton group in Crochet Row 1. With the verified traversal, that is Slot 2 of Design Row 1. The initial two beads share a color in those exports. The asymmetric 95-stitch prototype at the same Row 1 compensation phase independently shows that the second visible slot is the second strung bead. [Prototype marker check](prototypes/native-authoring-geometry.md#earlier-reference-checks)

The [fixture tests](../src/lib/pilot-pattern-geometry.test.ts) check the exact Skipped Stitch slots and Indicator Beads independently of the sequence. The synthetic paint distinguishes both ends of Row 1, both taper corners, and the shared border beads in Row 38. The assertions check the marker identity, the ordered landmarks, each Crochet Row’s bead count, and the full count.

## Native creation handoff

Use the fixture’s ordered slots for a blank Pattern and save its geometry with the Pattern. Keep color assignments and marker visibility independent of the saved roles and marker identity. Seam Offset changes the view. In the default view, slot numbers run left to right within each staggered row.

The previews contain an extra glyph below the final row. The complete instruction sequences account for every paintable slot and include no extra bead. Its purpose in the reference preview and any link to Shopping List quantities remain unresolved. The native fixture has 38 Design Rows and the Visual Preview can use the same slots as the editor. Linked bottom coloring and the exact projection for a shifted 38-row view remain unverified. The canonical geometry requires no additional reference capture.
