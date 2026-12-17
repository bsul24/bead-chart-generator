# Native artwork discovery for #45

## Confirmed workflow

Karli accepted the single **Artwork** view and confirmed that the broken-out Row 38 format correctly represents the Indicator Beads. Within a Stringing Section, the Stringing Chart displays rows in reverse Pattern order. For Karli’s four-row taper batch, she starts stringing at the beginning of Row 38 and strings through the end of Row 35. She starts crocheting at the end of Row 35 because the first bead crocheted is the last bead strung. The Terminal Bead `38:96` is the last bead strung within Row 38 and the first bead crocheted when she reaches that row. Karli confirmed that this batch needs no dedicated Stringing Section. The normal rows-per-section setting and final partial merge apply throughout. [Confirmation in #45](https://github.com/bsul24/bead-chart-generator/issues/45#issuecomment-7664046837) · [Chart section ordering](../../src/lib/stringing-sections.ts) · [Canonical traversal](../pilot-pattern-geometry.md#canonical-representation)

## Round four · rotated rectangles

Karli approved **round-four variant C** as the default Visual Preview with no further visual changes. Use tightly packed, subtly rounded true rectangles rotated 31.2° clockwise, with upright Bead Letters. In the 996 × 620 landscape frame, faces measure 8.43364 × 12.74252 with radius 0.75, column pitch 10, row pitch 11 and a repeating one-third-column stagger without drift. Keep this presentation lattice independent of Seam Offset and preserve canonical identities, row membership, order, motif and gaps. Retain independent bead width and height controls and optional sparse rulers. Add no other styling controls without demonstrated need.

Karli also approved this default lattice and rotation for the native Designer in [#60](https://github.com/bsul24/bead-chart-generator/issues/60). The [Designer handoff](../pilot-pattern-geometry.md#round-five--visual-preview-placement) covers wrapped placement and face targeting. Printed artwork keeps its own settings, upright lettering and independence from Seam Offset.

The approved sample is `docs/examples/canva-artwork/issue-45/round-4/c-rounded.svg`. It uses a nominal gap of 0.12 and no outline. Keep the prototype’s upright bold lettering, optical offsets and bilateral numbering. This supersedes horizontal elongation and round three’s softened proposals. The other samples remain comparison material. [#45](https://github.com/bsul24/bead-chart-generator/issues/45) · [Parent specification #38](https://github.com/bsul24/bead-chart-generator/issues/38)

Run `node docs/prototypes/generate-canva-artwork.ts --issue-45 --round=4` from the repository root. To reproduce the Canva smoke test, open `docs/examples/canva-artwork/issue-45/round-4/compare.html?variant=c` and select **Open this SVG**. Verify the file is `c-rounded.svg`. The plain comparison starts at A. Use the private Star-centric fixture for this check. If it is absent, the generator labels the result as synthetic. Switch with the arrow keys or append `?variant=a`, `?variant=b` or `?variant=c`. Each SVG opens separately for Canva. The proposed trial width for the 996 × 620 frame is 10.4 inches on US Letter landscape. Production placement later measured approximately 10.4 inches. The denser rows leave more vertical margin. The rulers follow the artwork.

| Variant | SVG | Face width × height | Height / width | Rotation | Row pitch | Radius | Nominal gap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A · Designer | `a-designer.svg` | 8.17 × 13.39 | 1.64 | 33° | 11.9 | 0 | 0.22 |
| B · Compact | `b-compact.svg` | 8.16 × 12.03 | 1.47 | 32.9° | 10.3 | 0 | 0.24 |
| C · Soft corners | `c-rounded.svg` | 8.43 × 12.74 | 1.51 | 31.2° | 11 | 0.75 | 0.12 |

The private designer reference has approximately 16.5 pixels between columns and 19.7 between rows, with about 33° of tilt. A follows that ratio and adds a 0.2-unit dark outline, leaving about 0.02 units between strokes at the closest edges. B shortens the face and draws rows closer. C uses slightly wider faces, narrow gaps and small rounded corners informed by the finished bags. All three rotate only the rectangle. The letters retain their original size and baseline. Small horizontal offsets keep the foot of A and the stems of B and D inside the sloped edges.

At the old 15.1 row pitch, shortening faces leaves visible bands. The old 2.805 step also alternates between a 2.805 shift and an effective 4.39 shift at the reset. A presentation step of 10/3 repeats uniformly modulo the 10-unit column pitch and keeps the same three-row cycle without drift. This shifts a center horizontally by at most 1.06 units. Rows retain all slots, including transparent skips. The ordinary Terminal Bead remains 38:96 at lattice row 39, slot 95.

For tilt θ and row pitch P, the same-row neighbor allows width 10 cos θ. The lower-left neighbor allows length P cos θ + (20/3) sin θ. Subtract the nominal gap from both. B and C align the long axis almost exactly with that neighbor. A keeps the reference angle, giving slightly more space at the other diagonal. The generator also checks the lower-right neighbor and accounts for A’s outline. Custom sizes change the clearances, so the comparison omits the default gap for overrides. Independent overrides such as `--bead-width=8.1 --bead-height=12` and `--no-column-rulers` regenerate only the selected round.

## Round three · softened comparison (superseded)

Karli preferred round-two B and C, with a slight preference for B. She wants subtly rounded corners and the close packing of those samples. D’s larger row gaps ruled it out as a baseline. [Karli’s decisions in #45](https://github.com/bsul24/bead-chart-generator/issues/45#issuecomment-7665295782)

Run `node docs/prototypes/generate-canva-artwork.ts --issue-45 --round=3` and open `docs/examples/canva-artwork/issue-45/round-3/compare.html`. Each full-size SVG uses a corner radius of 0.8 SVG units, applied before the slant. Rounding removes less than half a percent of the corresponding rectangular face area and keeps the flat spans of the sides and ends.

| Sample | Width × height before slant | Lean from vertical | Nominal side and row gaps |
| --- | --- | --- | --- |
| B with softened corners | 9.35 × 14.2 | 20° | 0.65 and 0.90 |
| C with softened corners | 9.65 × 14.65 | 24° | 0.35 and 0.45 |

Both samples use the same corrected 3,564-bead Pattern, normalized centers, upright Bead Letters, Swatches, rulers and 10.4-inch landscape trial placement from round two. Neither softened variant was accepted.

## Round two Visual Preview comparison

Run `node docs/prototypes/generate-canva-artwork.ts --issue-45 --round=2` and open `docs/examples/canva-artwork/issue-45/round-2/compare.html`. Use the arrow buttons or keys to switch among four full-size SVGs. Download the active SVG for Canva. The Row 38 comparison is linked from the same page. Run the command without `--round=2` to reproduce the first round.

Karli asked for taller beads, some slant, angular ends, tighter spacing, and more colored bead surface. The three private finished-bag photos show short upright bodies leaning up and right, with very little thread visible between adjacent beads. The samples carry that lean and density into flat, angular silhouettes. The angles are comparison settings. Every sample uses the same normalized centers, corrected 3,564-bead Star-centric Pattern, 60 transparent Skipped Stitches, upright Bead Letters, bilateral row numbering, and optional sparse column rulers. The comparison copy adds the Terminal Bead and applies one Swatch to the Linked Color Group. A synthetic pilot Pattern substitutes when the local Star-centric file is absent.

| Sample | Bead face | Width × height before slant | Lean from vertical |
| --- | --- | --- | --- |
| A | Sheared rectangle with flat ends and visible separation | 8.8 × 13 | 12° |
| B | Sheared rectangle with flat ends and narrow gaps | 9.35 × 14.2 | 20° |
| C | Sheared polygon with clipped corners and the narrowest gaps | 9.65 × 14.65 | 24° |
| D | Rotated rectangle with angled ends | 8.9 × 12.8 | 22° |

Use `--bead-width=8.6` and `--bead-height=12.7` to override the axes independently for a new comparison. Add `--no-column-rulers` to hide the rulers. Regenerating replaces the files for that round.

Use the same **10.4-inch trial width** on US Letter landscape as the first round (about 6.47 inches high). The width comes from the 3,119 px artwork at 300 PPI reported in #41. Use the same placement box for every SVG in Karli’s Canva template. At actual reading size, check that Karli can read letters, resume a row, and distinguish the taper gaps. Export the selected style from Canva and record the preset and PDF options, then check readability and vector retention. [#41 evidence](canva-artwork.md) · [#45 requirements](https://github.com/bsul24/bead-chart-generator/issues/45) · [#60 designer silhouette](https://github.com/bsul24/bead-chart-generator/issues/60)

## Row 38 presentation

Open `docs/examples/canva-artwork/issue-45/round-2/compare-row-38.html` for both formats side by side. They use the same physical bead sequence and Swatches, and both isolate Rows 35–38 for comparison. Production charts use the configured section boundaries.

| Format | Row 38 in Stringing Order | Worksheet cue |
| --- | --- | --- |
| Combined (default) | One 72-bead box of the shared Bead Letter in this Pattern | The Worksheet directions guide the reader through the corners. The chart box includes all eight Indicator Beads and the Terminal Bead. |
| Broken out (optional) | 31 ordinary → (4)IB → 32 ordinary → (4)IB → 1 ordinary | Shows both corner groups and the ordinary Terminal Bead in its own box. |

The right corner is worked 95 → 90 → 85 → 80 and the left 47 → 42 → 37 → 32. In each corner, the two inner beads border two gaps each and count once. Both formats retain the separate `(2)IB` boxes in Rows 35–37. Combined presentation merges adjacent runs of the same Bead Letter and preserves saved color boundaries. [Pilot geometry](../pilot-pattern-geometry.md#canonical-representation)

## Native artwork workflow and saved ownership

Karli accepted the single-view workflow. The model and export rules come from #38, #45, and the ADRs.

| Scenario | Proposed visible behavior |
| --- | --- |
| Review after editing a saved Pattern, or review a new unfinished Pattern | Open **Artwork** from the native designer. Show Visual Preview, Stringing Charts and quantities. Identify the working copy and any missing assignments. Label displayed unfinished quantities **Partial**. |
| Customize | Let Karli preview width, height and the sparse ruler toggle alongside the established Chart Layout Settings and section grouping. Apply valid settings to the preview. Keep the last valid preview and explain invalid values until corrected. Save the applied preferences with the Pattern for reopen, copy and backup. Use approved defaults for every new Pattern and keep Import preferences independent. |
| Export with unsaved work or settings | Show **Save to export**. After a successful save, offer Visual Preview SVG, individual Stringing Chart SVGs, and the Stringing Chart ZIP. Use the same saved revision shown in the export-ready previews for both artworks and exact quantities. A failed save keeps the working preview and offers retry. |
| Open a known incomplete version 1 pilot | Show its authored layout and offer **Upgrade as a copy**. Keep the original and backup recoverable. The copy adds unassigned `38:96` and becomes export-ready once its paintable positions are colored and the copy is saved. Geometry eligibility is the exact legacy pilot check. |
| Export starts, then an edit, save, setting change or Pattern switch occurs | Capture the saved revision and applied settings when the request starts. Its output remains consistent with that capture. Scope progress, errors, success, retry and cleanup to the owning request and view. Newer views retain their own status. Retrying an older export requires showing which revision it targets. On cancellation or view disposal, retire that request’s status and ignore its late updates without clearing a newer request. |

### Architecture and implementation boundaries

- The same saved revision owns exact assignments, quantities and both final artworks. Geometry and Swatch assignments are canonical. A Skipped Stitch is transparent and contributes zero to quantities. The ordinary Terminal Bead contributes one. Linked coloring covers 108 physical beads, including 44 structural IBs. Saved mixed ordinary bottom-row assignments remain valid and are read as authored. A linked paint action can deliberately normalize them. [ADR 0001](../adr/0001-separate-crochet-structure-from-color-and-view.md) · [ADR 0002](../adr/0002-derive-native-artwork-from-one-complete-design.md) · [ADR 0003](../adr/0003-preserve-explicit-native-pattern-geometry.md) · [#57](https://github.com/bsul24/bead-chart-generator/issues/57)
- At discovery, the native session exposed both the working Pattern and a saved revision token. Native persistence validated and round-tripped geometry, paint and marker display. [#70](../native-authoring-discovery.md#issue-70-implementation-checkpoint) extends that record with artwork settings. [#69](../native-authoring-discovery.md#issue-69-implementation-checkpoint) supplies canonical traversal, completeness, structural grouping and exact quantities. Consistent native labels for size validation and rendering are part of #72. Imported IB labels use the existing letter and count rule. [Session](../../src/lib/native-editing-session.ts) · [Persistence](../../src/lib/native-pattern-library.ts) · [Native traversal](../../src/lib/native-pattern.ts) · [Imported labels](../../src/lib/bead-group-label.ts)
- Reuse normal Stringing Section grouping and the SVG snapshot and ZIP delivery primitives. The import caller uses shared pending-download keys and updates some progress and cleanup without an ownership check. Treat that caller as prior art for interactions. Verify native ownership independently for individual SVGs and ZIP, including duplicate requests, save while queued, Pattern switch, old completion or failure, and subsequent retry. [SVG and ZIP delivery](../../src/lib/chart-downloads.ts) · [Import caller](../../src/App.tsx) · [Approved architecture](https://github.com/bsul24/bead-chart-generator/issues/45)

## Round three checkpoint (superseded)

Base SHA `2e884232f61f54fbb8c375332380d239d20b7e92`. Discovery changes are uncommitted in the #41 prototype generator and linked docs. The corrected #51 geometry and linked #57 coloring carry forward. Both softened SVGs match their round-two counterparts on all 3,564 centers and fills and all 3,680 outlined labels. Round two regenerated byte-for-byte. Chromium verified the SVG links, style switch and one US Letter landscape print page per variant. Karli subsequently approved round-four C. [Issue checkpoint](https://github.com/bsul24/bead-chart-generator/issues/45#issuecomment-7665295782)

## Approved settings and grouping

- [#70](https://github.com/bsul24/bead-chart-generator/issues/70) starts each new Pattern with round-four C, sparse rulers enabled, Combined Row 38, established Chart Layout Settings and normal section defaults. Preserve a Pattern’s customized settings on reopen, copy and restore. Keep Import preferences independent.
- [#72](https://github.com/bsul24/bead-chart-generator/issues/72) applies configurable grouping to all rows. With seven rows per section and final partial merge enabled, the final section displays Rows 38 through 29. With merge disabled it displays Rows 38 through 36 and the preceding section starts at Row 35. Neither the taper nor the Row 38 format forces a boundary.

Karli accepted both formats and configurable grouping without an additional Terminal Bead cue.

## Approved implementation slices

See the [tracked restart checkpoint](../native-authoring-discovery.md#issue-45-restart-checkpoint) for dependencies. The [early Canva smoke test](#early-canva-smoke-test) is complete.

1. [#69](https://github.com/bsul24/bead-chart-generator/issues/69) **Shared derivation.** From one captured Pattern, expose ordered positions, missing assignments, structural groups, Swatches and quantities. Expand groups back to canonical positions. Verify 3,564 beads, 60 skips, 44 structural IBs, 108 linked beads, mixed saved colors, the terminal once and partial totals. Check that a seam change leaves results identical.
2. [#70](https://github.com/bsul24/bead-chart-generator/issues/70) **Saved artwork settings.** Round-trip independent dimensions, rulers, Row 38 format, Chart Layout Settings and section preferences through save, restart, copy and portable restore. Exercise absent settings, invalid restore without data loss and legacy upgrade as a copy. Keep the original recoverable and require a saved, assigned terminal for final export.
3. [#71](https://github.com/bsul24/bead-chart-generator/issues/71) **Visual Preview SVG.** Render the shared positions using C. Compare the approved fixture, transparent taper, terminal at lattice row 39 slot 95, bilateral numbering and rulers on/off. Exercise each dimension independently, reject overlaps or clipping, and check upright A–Z glyphs at supported limits. Verify identical placement across Seam Offsets.
4. [#72](https://github.com/bsul24/bead-chart-generator/issues/72) **Native Stringing Charts.** Use structural labels for both sizing and rendering. Expand both Row 38 formats and compare order and colors. Test repeated IB pairs, shared corners, marker on/off, reverse row order within each section, partial merges and label fit. Preserve Import’s existing labeling.
5. [#73](https://github.com/bsul24/bead-chart-generator/issues/73) **Artwork view.** Show both previews and quantities from one working copy. In a browser, leave a position unassigned, locate it, complete it, change settings, fail a save and retry. Verify partial status, blocked exports and agreement after saving and reopening a motif revision.
6. [#74](https://github.com/bsul24/bead-chart-generator/issues/74) **Individual SVG delivery.** Capture one complete saved revision and applied settings for the Visual Preview and each chart. Compare downloads with saved previews. Delay a request across edit, save, switch and view disposal. Check duplicate requests, late progress, failure, retry and cleanup against the owning request.
7. [#75](https://github.com/bsul24/bead-chart-generator/issues/75) **Chart ZIP and regression.** Compare every archive entry with the corresponding individual SVG from the same capture. Repeat ownership checks with overlapping ZIP and individual downloads. Exercise production import, draft recovery, re-import and both existing download paths.
8. [#76](https://github.com/bsul24/bead-chart-generator/issues/76) **Canva acceptance.** Karli accepted the regenerated artwork for digital guides. See the [production results and review checklist](../native-authoring-discovery.md#digital-guide-acceptance).

## Round four verification

Base `2e884232f61f54fbb8c375332380d239d20b7e92` on main. Discovery remains uncommitted in the prototype generator and documentation. [Confirmed format and prior comparison](https://github.com/bsul24/bead-chart-generator/issues/45#issuecomment-7665295782) · [Round four](#round-four--rotated-rectangles)

Compared with round three, all 3,564 Star-centric faces retained order, mapped positions and fills. All 3,680 labels retained outlines, sizes and colors. Earlier outputs matched their checksums. Chromium verified switching, SVG links, positive sampled edge clearance for the four upright letters and one landscape Letter page per variant. Prototype lint and whitespace checks passed. Karli accepted C without further changes. Both issue bodies now record the decision. New Pattern defaults and normal taper grouping are confirmed. The prototype results below establish that Canva can retain the vectors.

## Early Canva smoke test

Independent PDF inspection of the approved round-four C prototype confirmed Canva compatibility and showed that vector export is feasible. Both US Letter landscape PDFs visually preserved the artwork, rulers, upright Bead Letters and taper gaps.

| Private export | Canva preset | File size | Inspection result |
| --- | --- | ---: | --- |
| `Untitled design (5).pdf` | PDF Standard | 177,803 bytes | 7,339 vector drawing operations, no embedded raster images, outlined lettering retained |
| `Untitled design (6).pdf` | PDF Print | 3,429,387 bytes | Embedded 3,084 × 1,919 raster artwork at 300 PPI with its transparency mask retained |

The additional prototype options remain unconfirmed. In [production](../native-authoring-discovery.md#digital-guide-acceptance), both presets retained vector artwork at default settings. PDF Print names an export preset. No physical print test was performed.

Keep both PDFs private. Karli confirmed readability and row resumption at her intended digital reading size in the actual Worksheet and landscape template. The [production acceptance record](../native-authoring-discovery.md#digital-guide-acceptance) includes placement measurements and export settings.
