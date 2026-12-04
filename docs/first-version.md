# First usable version

## Confirmed requirements

- Reduce the manual work of converting bead-n-string patterns into formatted customer worksheets.
- The first version serves one designer as an internal tool.
- For a typical pattern, the designer can provide the Bead-n-String material she already uses and generate Canva-ready stringing charts she can review and incorporate into her guide.
- The designer is preparing patterns for future sale and assembles the larger guide in Canva.
- The designer confirmed that she would use the stringing chart generator on its own. Both the charts and the full-pattern visual preview take significant time to make manually. The visual preview is planned for a later version.
- The designer can optionally designate one imported bead letter as the indicator bead letter. A group qualifies only when its letter matches and its count is exactly 2 or 6. The designer confirmed that groups meeting both conditions always serve as indicator bead groups.
- Qualifying groups display `IB` in place of their letter, for example `2D` displays as `2IB` and `6D` as `6IB`. They keep their original count and fill color. All other groups keep their original chart labels, including groups with the designated letter and a different count. With no designation, all groups keep their original labels.
- The designer can select any bead group in the chart preview and assign, change, or remove its outline color. Identical adjacent groups remain independently selectable. The designer places the first-row marker manually in the first version.
- The designer can set the number of crochet rows per stringing section to a positive integer. The default is seven. Sections group consecutive crochet rows. A setting greater than the total number of rows produces a single section.
- Display stringing sections in ascending order and crochet rows within each section in descending numerical order. Within each row, preserve every imported bead group in its original left-to-right order, including across continuation lines. Adjacent groups with identical letters remain separate. Row reversal affects chart presentation only. Keep the imported pattern data in its original order.
- **Merge final partial section** defaults to enabled. When enabled, a final partial section merges into the immediately preceding section if one exists. When disabled, the final partial section stands alone. An evenly divisible pattern or a pattern with only one section needs no merge.
- For 38 rows at seven per section, the default sizes are `7, 7, 7, 7, 10`. With merging disabled, the sizes are `7, 7, 7, 7, 7, 3`. Arbitrary section boundaries and automatic minimum section-size thresholds are outside first-version scope.
- If import fails, keep the pasted text available for correction or replacement and allow the designer to retry. Give an actionable error with the affected row, group, and invalid value whenever possible.
- A failed import blocks chart generation from that input. Preserve malformed groups in the editable source and require the designer to resolve ambiguous values. A dedicated bead-group editor is outside first-version scope.
- A failed re-import keeps the previous valid pattern and all its customizations, including the applied Chart Layout Settings, while retaining the attempted text for correction. Clearly label any retained charts as representing the last successfully imported pattern and tell the designer that the current text has yet to be imported successfully. Replace the previous pattern only after the new input passes validation.
- After a successful re-import, preserve outlines only on rows with the same row number and identical ordered sequences of parsed group counts and letters. Whitespace and formatting differences alone leave outlines intact. Clear outlines on changed or removed rows and identify the remaining rows whose outlines were cleared. Treat each modified row as a whole when deciding whether its outlines carry forward.
- Preserve swatches for letters still present, require colors for new letters, and clear the indicator designation if its letter is absent. Preserve the section settings and applied Chart Layout Settings. Recalculate the stringing sections and chart wrapping from the new rows.
- Use the validated, ordered bead instructions as the source of truth for charts. Calculate totals from the original imported letters and counts, independently of indicator bead display labels.
- Require source sections 1 through the declared pattern height exactly once and in ascending order. Missing, duplicate, out-of-order, or additional sections block import. Report affected section numbers whenever possible and preserve the pasted order and contents for correction.
- Require a non-empty pattern name and a positive integer declared height that matches the complete set of imported rows. Extract and preserve width, bead size, bottom settings, and shopping-list totals when available. Missing optional metadata does not block import or export. Full webpage text remains the expected input.
- The declared height includes the bottom rows, which follow the same completeness rules as other rows. Differences in bead counts or bead-group counts between rows are valid on their own, including intentional spiral extras and shorter bottom rows. Both reference patterns support this interpretation.
- If the source supplies shopping-list totals, compare them with the calculated totals. For each discrepancy, show the affected bead letter and both totals in a warning. Valid instructions remain eligible for chart generation and export. Preserve the imported counts and defer investigating the cause unless another feature needs it.
- Each stringing section has its own downloadable high-resolution transparent PNG. The export faithfully matches the customized chart preview, including the applied Chart Layout Settings, fill colors, outlines, indicator bead labels, row labels, and bead group ordering.
- Use a fixed chart width and a consistent export scale so every PNG has the same pixel width. Size the height to the chart content and include the full bounds of the reading cues and outlines. Filenames identify the pattern and section number.
- Choose the exact export scale and resolution during implementation by testing generated images in the designer’s Canva template. Batch download, configurable export resolutions, and additional formats are deferred.
- Share one set of Chart Layout Settings across all Stringing Sections. Let the designer adjust Bead Group width, height, and label font size, the horizontal gap between groups, the vertical gap between continuation lines, the vertical gap between Crochet Rows, and one uniform outer margin. Choose exact dimensions, sensible defaults, and safe input ranges during implementation and verify them with the designer in Canva.
- Keep the overall chart width fixed for Canva, independently of the browser viewport. Recalculate how many whole groups fit per line when group width, horizontal gap, or margin changes. Preserve group order and show each row label once. Require the Crochet Row gap to be greater than the continuation gap unless another clear visual distinction is provided.
- Keep the row-label styling, label gutter, “Start here” and “End here” styling, and arrow styling fixed. Calculate their positions relative to the chart content. Refine exact styling with designer feedback.
- Validate layout settings together so previews and exports remain legible and free of overlap and clipping. For invalid input, explain what needs correcting and clearly state that the current previews and any available exports still use the last valid applied settings.
- Reset layout restores only the Chart Layout Settings defaults. Imported data, section grouping, Swatches, the Indicator Bead designation, and Outlines are preserved.
- Every exported stringing section includes “Start here,” a left-to-right arrow, and “End here.” The designer continues to add section headings, explanatory text, and page-level instructions in Canva.
- Automatically save and restore one current draft across refreshes and closing and reopening the app in the same browser. Preserve the original pasted pattern text, swatch colors, individual bead-group outlines, optional indicator bead letter, rows per section, final partial section merge setting, and last valid applied Chart Layout Settings. Use layout defaults for drafts saved without layout settings.
- Let the designer start a new pattern with default Chart Layout Settings and require confirmation before discarding the current draft.

## Existing implementation

- The TypeScript model represents a pattern with metadata, numbered rows, a color map, and a shopping list.
- **Type alignment for implementation.** `PatternMetadata` currently requires `width`, `beadSize`, and `bottomIncluded`. `Pattern.shoppingList` is also required. Represent their absence explicitly so a missing bottom setting remains distinct from a stated “No,” and a missing shopping list remains distinct from supplied totals. `bottomHeight` is already optional. `name` and `height` are already required by the types. The full importer must enforce their value constraints and validate the row sequence at runtime.
- The parser accepts bead groups such as `12C` and combines a supplied list of groups into a row. It assigns each group an ID based on its row and position, distinguishing identical adjacent groups. The current tests exercise bead-group parsing.
- The group and row parsers return explicit success or error results. The row parser includes row and group positions in bead-group errors.
- The React entry point still shows the starter screen.
- The parser expects text tokens, reflecting the initial choice to use webpage text. The original outline specified PDF uploads, including image-only exports.

## Confirmed design decisions

- The first import workflow requires full Bead-n-String webpage text. Both reference pairs preserve the ordered bead groups and provide a pattern name, declared row count, and shopping-list totals. Tolerate irrelevant webpage content and insignificant whitespace differences. Instructions-only paste is deferred because it would need a separate way to verify that the final rows are present.
- The designer supplies missing visual information separately, including swatch colors and outlines. PDF import and other automated import methods can be revisited after the first version.
- The designer manually assigns one hex fill color to each unique imported bead letter. The fill applies to every group with that letter in the pattern. Automatic color extraction is a future improvement.
- An unfinished chart preview may display placeholder colors. Require a valid fill color for every imported bead letter before allowing export.
- Outline customization is chart presentation state separate from the underlying pattern data, pattern-wide fills, and automatic indicator bead identification.
- Indicator bead identification runs after parsing because it depends on the designer’s selected letter. It changes the display label and preserves the imported letter and count in the pattern data. Manual outlining is independent of identification. Manual detection overrides are outside the first-version scope.
- Store the current draft locally in the browser. User accounts, a backend database, multiple saved patterns, and cross-device synchronization are outside first-version scope.
- The draft needs to retain both the last validated pattern and the editable paste when they differ after a failed re-import, so restoring the draft can recover the valid chart and the text that still needs correction.

## Reference context and deferred options

- **Source terminology.** Treat each Bead-n-String “Section” as one crochet row. The generated stringing section is a batch of those rows.
- **Canva handoff.** The template embeds individual charts alongside authored directions, supplies, and finishing steps.
- **Deferred options.** The original outline also describes per-block styling beyond outlines, palette suggestions, and reusable presets. These are outside the agreed first-version scope.

## Evidence and unresolved interpretation

- The two PDF/text pairs contain the same ordered quantity-and-letter groups for all 38 source sections in each pair. Both report 95 stitches around, but sections 1, 4, 7 and so on through 34 have 96 beads. Sections 35–38 have 89, 83, 78, and 71. A fixed-width validation rule would reject valid sample data.
- Raw webpage text carries metadata, group boundaries, and shopping-list counts. It omits swatch colors, the first-row outline, and exact preview blank positions. The color sample PDF provides visible swatches.
- In the star source, the red outline marks the second `1C` group. The output mockup calls the outline the “last bead” of row one, but its marked block is second from the right. The designer can use the visible source marker to select the intended group manually.
- The chart mockups repeat or alter sample instructions and show a final section through row 49. The star source ends at row 38, and the separate visual preview depicts a different motif. Use the mockups as layout references. The two PDF/text pairs provide the sequence checks.
- Shopping-list quantities exceed instruction totals by A +2, B +2, and D +17 for the star and A +1 for the cat. The cause remains unknown.

## Planned visual preview

- The original design calls for a full-pattern view from the same verified rows, in crochet-row order. It expands groups into individual labeled beads and shows skipped-stitch positions as blank cells. The blanks affect preview layout only.
- The designer confirmed that skipped stitches near the end of the pattern let the bag bottom taper. An indicator bead precedes a skipped stitch and is usually a different color. Placement generally follows a pattern, but the exact rules are unresolved.
- Inferring skipped-stitch positions algorithmically is an unverified hypothesis. Investigation is deferred until work on the visual preview begins.

## Implementation verification

- Use both PDF/text reference pairs to verify import fidelity. Use the chart mockups as layout references.
- Verify rendering with wrapped rows and adjacent identical groups. Check the start and end cues against the Canva instructions, which refer to the last bead of the highest-numbered row and the first bead of the lowest-numbered row. The confirmed chart reading order governs the render.
- Place default and customized PNGs from short and wrapped Stringing Sections in the Canva template. Verify equal width, content-driven height, legibility, consistent scale, reading cue placement, and complete outlines.
- Verify that invalid layout input keeps the last valid applied layout and clearly explains which settings the preview and any available exports use. Verify that reset changes only the layout settings.
- Verify that successful re-imports retain the applied layout and reflow the new rows. After a failed re-import, verify that restoring the draft recovers the previous valid chart and its layout alongside the pending correction.
