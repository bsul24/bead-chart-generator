# Bead Chart Generator

Turn Bead-n-String instructions into Stringing Charts for a Canva Worksheet.

## Import and export

1. Copy the full Bead-n-String webpage text, paste it into the app, and select **Import Pattern**. Open **Edit Colors** on Bead-n-String before copying to import verified Original colors. You can also assign Swatches manually.
2. Set Crochet Rows per Stringing Section and adjust the Chart Layout, Swatches, Indicator Beads, and Outlines in the previews. Downloads require a valid Swatch for every Bead Letter and a compatible applied layout. If the app suggests a recovery layout, select **Apply suggested layout**. Invalid pending layout edits leave the last valid preview and downloads available.
3. Select **Download SVG** for one Stringing Section or **Download All SVGs** for a ZIP. The files use `<pattern>-section-<number>.svg` and `<pattern>-stringing-charts.zip`. Each download captures the applied artwork and Pattern name when you click.
4. Extract the ZIP if you used the batch download, then upload the SVGs to Canva. Each is transparent, uses the same 200 px intrinsic width, and includes the reading cues. Roboto labels are outlined, so the file carries its own vector artwork. If an SVG reaches 3,000,000 bytes, use fewer Crochet Rows per Stringing Section and retry.

## Development

- Install dependencies with `npm ci` and start the app with `npm run dev`.
- Run `npm test`, `npm run lint`, and `npm run build`.
- Install Chromium with `npx playwright-core install chromium`, then run `npm run test:browser` for Chart Preview, Outline editor, and SVG download regressions.
- Regenerate the checked-in glyph data with `uv run --script scripts/generate-chart-glyphs.py`. Add `--check` to verify it. The script pins the tooling and reads both [bundled Roboto faces](src/assets/fonts/README.md).
