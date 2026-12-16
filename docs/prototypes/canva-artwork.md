# Canva artwork experiment

The exploratory phase of [issue #41](https://github.com/bsul24/bead-chart-generator/issues/41) is complete. Karli reviewed the real-design preview and approved the direction. The remaining checks belong to the production artwork work in #45.

## Findings from the Worksheet trials

- All three original SVGs uploaded and placed successfully, including transparent gaps. Independent inspection confirmed the tapered Stringing Charts remained vector in both PDF Standard and PDF Print. In both presets the original full Visual Preview became a 6,988 × 3,425 raster image. Upload success alone left vector retention open.
- Karli found the normalized stagger substantially easier to follow. Removing the accumulated drift changes the projection while preserving all verified slot identities and Skipped Stitches. The two detail panels worked technically, but interrupted the continuous design overview and row tracking she uses while crocheting.
- Karli approved a dedicated, upright landscape reference page after reviewing Star-centric. The sparse column rulers are readable and useful at five-position intervals. Retain them alongside individual row numbers on both sides. The later #45 approval of round-four C supersedes the original horizontal preference. #45 will make bead width and height independently adjustable.
- Karli rejected the extra colored outlines because outlines already have a purpose in the Stringing Charts. The pilot can use a single Indicator Bead color and familiar embedded IB labels. Mixed-color presentation is deferred. [Issue #41](https://github.com/bsul24/bead-chart-generator/issues/41)

### Final Canva PDFs from #41

Both PDFs used US Letter landscape. The independent PDF inspection reported the following results.

| PDF | Visual Preview | Stringing Chart |
| --- | --- | --- |
| `Untitled design (3).pdf` | Vector artwork | Vector artwork. Neither page contained embedded raster images. |
| `Untitled design (4).pdf` | Raster image at 3,119 × 1,941 pixels and 300 PPI | Vector artwork |

The exact Canva export settings behind the two filenames remain unverified. The results establish that one Canva output preserved both artworks as vectors and that Canva can rasterize the Visual Preview in another output. SVG remains the preferred export format. Record the Canva preset and settings when verifying the production output so the result can be reproduced.

## Final samples

Run `node docs/prototypes/generate-canva-artwork.ts` from the repo root after installing the repo dependencies. The generator writes its output to the ignored `docs/examples/canva-artwork/` directory. Both Star-centric samples use the local `docs/examples/star-with-colors.txt` export. The source design and generated artwork stay under `docs/examples/`.

| File | Use in the final trial |
| --- | --- |
| `star-centric-landscape-sparse-columns.svg` | Star-centric with larger, sparse column labels at both edges. The labels show the end slots and roughly every fifth slot. |
| `star-centric-landscape-row-numbers.svg` | The same Star-centric artwork, at identical dimensions, with row numbers as the only rulers. |
| `tapered-stringing-chart-ib-embedded.svg` | Synthetic single-color taper with embedded `(2)IB` and broken-out final-row `(4)IB` labels. Mint marks the Indicator Bead swatch for this sample. |
| `pilot-visual-preview-elongated.svg` | Synthetic comparison using the elongated bead shape and sparse rulers. Use it if the private export is unavailable. |

The historical Star-centric samples use the regular pilot lattice and the existing parser’s verified Original swatches. Each section’s Bead Groups expand into the paintable slots of the corresponding Design Row in canonical order. The generator checks the dimensions and every row’s count. Both layouts contain the 3,563 beads emitted by the source export, with their Bead Letters and 60 transparent Skipped Stitches. The corrected pilot includes a terminal bead omitted from these historical samples. Only the column rulers differ between the two samples. [Verified pilot geometry](../pilot-pattern-geometry.md)

The tested sample used a vertically elongated bead with a height-to-width ratio of about 1.67 and rounded ends. The accepted #45 default is round-four C. The sample retains normalized staggering, bold Bead Letters, and individual row numbers on both sides. The sparse ruler uses larger type and skips Slot 95 at the top to leave space for endpoint 96. The bottom ruler ends at 95.

### Embedded IB labels and the final row

Rows 35–37 keep a separate `(2)IB` box for each gap with its own pair, even when multiple pairs are adjacent and have the same fill. Row 38 shows two `(4)IB` boxes, one for each corner. Each box accounts for four unique physical Indicator Beads bordering three gaps. The exported run of 71 beads omits the terminal bead Karli strings at the end. The corrected Row 38 has 72 physical beads and retains eight unique Indicator Beads. The terminal retains its ordinary role, explicit placement, and saved assignment. Painting it applies the selected Swatch to all linked beads. [Corrected pilot geometry](../pilot-pattern-geometry.md#canonical-representation) · [Linked coloring](../pilot-pattern-geometry.md#linked-coloring)

Karli confirmed in #45 that the two `(4)IB` boxes correctly represent Row 38. She strings the taper batch from the beginning of Row 38 and starts crocheting at the end of Row 35. Karli selected Combined as the default and retained Broken out as an option. [Confirmed workflow and presentation options](native-artwork-45.md#confirmed-workflow)

## Handoff to #45

The [#45 discovery comparison](native-artwork-45.md) uses the corrected pilot and includes full-size silhouette alternatives and two Row 38 Worksheet formats. The later [round-four C smoke test](native-artwork-45.md#early-canva-smoke-test) confirmed Canva compatibility and vector export feasibility. One PDF retained vectors and one rasterized the artwork. The additional prototype options are unconfirmed. Karli later [accepted the production artwork for digital guides](../native-authoring-discovery.md#digital-guide-acceptance). Both default Canva PDF presets retained vectors in production.

- Require an upgraded copy before final native artwork export for known incomplete version 1 pilot Patterns. The legacy originals remain readable, editable and recoverable. Assign a Swatch to `38:96` on the upgraded copy before final export. Include that same saved position once in the normalized Visual Preview, Stringing Chart, and exact Stringing Quantities. [Persistence and rollout](../pilot-pattern-geometry.md#persistence-and-rollout)
- Carry forward a single continuous, upright Visual Preview for a reusable landscape Canva template. Keep the normalized stagger, canonical positions, verified taper gaps, source Bead Letters and swatches, and individual row numbers on both sides. Include optional sparse column rulers at the top and bottom with labels every five positions and room for the endpoints.
- Give the designer independent bead width and height controls. Start with [approved round-four C](native-artwork-45.md#round-four--rotated-rectangles) for each new Pattern and preserve customized settings on reopen, copy and restore. Keep Import preferences independent. Actual placement width remains to be verified. Check that customers can read Bead Letters and resume a row at the intended viewing or print size.
- Use the established Stringing Chart SVG workflow and embedded IB text for the pilot’s single Indicator Bead swatch. Follow normal section grouping and final partial merge, including across the taper. Keep distinct pairs separate in Rows 35–37 and count shared beads once. Use Combined for Row 38 by default and offer Broken out. Preserve saved letter boundaries in both formats. Defer mixed-color Indicator Bead presentation.
- Use SVG as the preferred artwork export. Canva handles template placement and PDF export. Verify the production output in the template with the export settings recorded, including whether the Visual Preview remains vector and whether the PDF is readable at the intended size. [Issue #45](https://github.com/bsul24/bead-chart-generator/issues/45)
