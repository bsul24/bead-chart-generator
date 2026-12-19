# Native Designer line painting discovery

[Issue #97](https://github.com/bsul24/bead-chart-generator/issues/97)

Karli approved Paint Row and Paint Column in the standalone prototype. Both tools show the affected beads in their existing colors before applying the active Swatch in one undoable edit. Paint Row follows a Display Band at the current Seam Offset. Paint Column follows a Display Column, grouping projected bead centers into fixed strips one bead pitch wide across the three stagger phases. In projection coordinates measured in bead pitches, the strip with index `k` spans `k − 1/6` inclusive to `k + 5/6` exclusive, matching the approved prototype.

The Designer currently resolves individual paint against the displayed bead, locks Skipped Stitches, and expands individual paint on any Linked Color Group member to the whole group. Line paint intentionally applies to ordinary positions, including Unassigned Bead Positions, and passes over both Skipped Stitches and the Linked Color Group. [Current paint behavior](../../src/NativeHelp.tsx#L43-L48) · [Approved Designer projection](../pilot-pattern-geometry.md#round-five--visual-preview-placement)

Use the Designer's fitted display coordinates for every supported native Pattern. For example, a valid three-stitch backup with row lengths 3, 4, and 3 at Seam Offset 1 displays `1:1` one pitch to the right of `2:4` in the same Display Band. Paint Column must assign them to adjacent strips. This exercises the legacy seam fit, where the pilot formula alone would place their centers in the same strip. [Backup geometry validation](../../src/lib/native-pattern-library.ts#L34-L76) · [Fitted display runs](../../src/lib/native-spatial-map.ts#L55-L76)

In the Designer, show a per-bead outline and the total eligible count for the entire line, including eligible beads outside the viewport. The outline keeps each bead's existing color visible and follows the bead face. Show **No eligible beads in this line** when the target is empty. With an empty palette, prompt the designer to add a Swatch before showing a paint preview. The **Show column boundaries** control belongs to the prototype walkthrough.

| Event | Expected result |
| --- | --- |
| Hover a position or move keyboard focus onto a bead | Preview eligible beads in its projected line, with existing colors visible. Mouse and touch can aim from a Skipped Stitch or a linked bead. Arrow keys keep the Designer's existing navigation, which passes over Skipped Stitches. |
| Move the mouse into a gap, leave the canvas, or leave keyboard focus | Clear the preview from that input. |
| Click or activate with Enter or Space | Paint the previewed line with the active Swatch. Record one edit when assignments change. Undo restores the exact previous assignments, including unassigned positions, and Redo reapplies the edit. An empty line and an already-matching line leave history and saved status intact. |
| Complete a touch tap on a position | Preview that line. A completed tap on a different line replaces the preview. A completed tap on the same line applies paint and clears confirmation. Apply the same no-op rule as mouse and keyboard paint. |
| Pan or cancel a touch contact | Preserve any pending line preview and discard the current contact. A fresh completed tap is required to confirm. |
| Tap a gap, press Escape, leave the Designer, or operate Undo or Redo | Clear pending touch confirmation. Undo and Redo operate on committed Pattern edits. |
| Change tool, active Swatch, Seam Offset, or Cell size | Clear pending touch confirmation. The next preview uses the current settings. |
| Save or autosave while a line is previewed | Save the committed Pattern. Keep the preview in the Designer and allow the existing save schedule to continue. |
| Reset the demo | Restore the synthetic colors, initial view, and empty history. |

## Prototype walkthrough

The standalone file is archived locally at `docs/examples/issue-97/native-line-painting.html`. Open the HTML file directly in a browser.

1. Open **Try a shifted row**. At Seam Offset 2, the second Display Band includes `2:95`, `1:1`, and `1:2` near the right edge. Hover at both ends and check that the same horizontal line lights up. Paint it and Undo.
2. Open **Try a taper column**. The example aims from a Skipped Stitch at Seam Offset 0. Compare the beads across the stagger in the upper rows, then check which positions have outlines where the taper begins. Toggle **Show column boundaries** to see the strip. Repeat near the seam after shifting it.
3. On a touch device, tap one line, tap a different line, then tap that second line again. Confirm only the second line was painted. Try changing the Swatch between taps and confirm the next tap previews again.

## Production acceptance scenarios

- At Seam Offset 2, preview the second Display Band from both ends in a canvas narrow enough to scroll. Check the matching total and a single contiguous horizontal target across Design Rows 1 and 2. Apply the Swatch once and verify that all eligible positions change, including any offscreen or unassigned beads. Undo once to restore the exact prior assignments, then Redo.
- At Seam Offset 0, aim a column from Skipped Stitch `35:35`. Check the three stagger phases and taper, including the 34 eligible beads in the pilot. Verify that the skipped and linked positions stay outside the preview and keep their assignments. Repeat the column comparison on the restored three-stitch fixture above.
- Tap to preview, then pan starting on that same line. Verify the pending preview survives and the assignments and history stay intact. Tap a different line, then complete a second tap on it to paint. Repeat with an intervening Swatch or Seam Offset change to confirm that the next tap starts a fresh preview.
- After painting a line, paint it again with the same Swatch. The next Undo reverses the original change in one step. Check the empty-line message and verify that activation there preserves history. With an empty palette, verify the add-Swatch cue and resume painting after adding one.
- Use arrow keys to reach beads on either side of a Skipped Stitch and to enter the same column on a different stagger phase. Verify that keyboard focus previews the same eligible set as mouse targeting and that Enter and Space each apply one edit.

## Restart checkpoint

- Local branch `feat/97-row-column-paint` starts at `ba2fcb53db036d2da40635de471f6479c065eeb2`, matching the local `origin/main` ref. The uncommitted work consists of these approved discovery notes, their discovery index entry, and the Display Band and Display Column glossary entries.
- Karli approved both tools. The [#97 implementation ticket](https://github.com/bsul24/bead-chart-generator/issues/97) and the [production acceptance scenarios](#production-acceptance-scenarios) carry that approval forward. The byte-identical prototype is in the existing Git-ignored `docs/examples/` directory. The [prototype walkthrough](#prototype-walkthrough) records its location and review cases.
- Baseline verification passed 235 unit tests, lint, and the production build. Prior prototype checks matched projected centers at all 95 pilot Seam Offsets and passed Chromium mouse, keyboard, touch emulation, shifted-band targeting, taper eligibility, paint, and Undo checks.
- Next, implement the tools against the fitted Designer projection and shared edit history. Verify the restored `3/4/3` geometry, touch pan and confirmation, and no-op history using the acceptance scenarios. Profile line preview and paint before requesting review. [Engineering workflow](../agents/workflow.md#profile-interaction-changes)

### Implementation plan for #97

The browser acceptance tests exercise the Designer through its canvas, toolbar, and edit history. Line targeting reuses the fitted projection and face hit testing. The outline uses the same face geometry as the bead. Unlike a bead stroke, a line preview displays the current assignments and a completed activation sends the eligible IDs to the existing bulk paint operation once.

Mouse hover, keyboard focus, and touch confirmation each own their preview. Changing the tool, active Swatch, Seam Offset, Cell size, or Designer visibility invalidates the current targets and any touch contact. Undo, Redo, and Escape also discard confirmation. Touch movement or cancellation discards only the contact, so a new tap can confirm the pending line. When the mouse hovers a different line from the focused bead, Enter or Space makes the focus target current before activation. Canvas scrolling rechecks the mouse target at the same screen point. A changed fill on the active Bead Letter starts a fresh preview. Save and autosave read the committed Pattern and leave pending touch confirmation available. A save failure, retry, or late save result uses the existing save lifecycle and has no line preview to restore or retire.

### Implementation and review checkpoint

The working tree on `feat/97-row-column-paint` contains the approved discovery notes, both tools, browser regressions, and interaction benchmark workloads. The base is `ba2fcb53db036d2da40635de471f6479c065eeb2`. The [issue and production acceptance scenarios](https://github.com/bsul24/bead-chart-generator/issues/97) define the reviewed scope.

The five initial browser regressions passed. Independent standards and spec reviews found that mixed mouse and keyboard input could show the wrong line before activation and that changing the active Swatch's fill could retain touch confirmation. The follow-up covers both transitions. The review also traced Paint Row and Paint Column through shared touch completion and cancellation, Paint bead and motif through their existing handlers, Undo and Redo through shared history, Designer exit through Artwork, Import, Create and Restore, and manual save, save-copy and autosave through the existing save lifecycle.

`npm run verify` passed with 235 unit tests and 107 browser tests. After the final Space-release adjustment, the five focused browser regressions, lint, TypeScript, and `git diff --check` passed. The refreshed standards and spec reviews found no open issues. The [final interaction benchmark](../interaction-benchmark.md#issue-97-line-painting) passed in development and production. Both tools matched the expected preview and committed sets and restored them in one Undo. The working tree is ready for human review, with changes uncommitted.

### Post-merge CI follow-up

Base `f3352df72b5318700edd9912976ac74e22c85e25` includes the approved tools from [PR #101](https://github.com/bsul24/bead-chart-generator/pull/101). The [main Verify run](https://github.com/bsul24/bead-chart-generator/actions/runs/50347993689) failed while finding the next touch target after Save. Positioning the bead behind the sticky row label reproduced the same hit-test failure. The uncommitted test change centers the bead before measuring its tap coordinates and retains the hit-test assertion.

The targeted reproduction and all nine focused touch tests passed after the change. Review confirmed that the test still exercises pan, cancellation, manual save, autosave, confirmation reset, and Undo. Local `npm run verify` passed with 235 unit tests and 107 browser tests. The diff is ready for human review before GitHub Actions verifies the patch.
