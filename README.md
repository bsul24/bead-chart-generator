# Bead Chart Generator

Turn Bead-n-String instructions into Stringing Charts for a Canva Worksheet.

## Import and export

1. Copy the full Bead-n-String webpage text, paste it into the app, and select **Import Pattern**. Open **Edit Colors** on Bead-n-String before copying to import verified Original colors. You can also assign Swatches manually.
2. Set Crochet Rows per Stringing Section and adjust the Chart Layout, Swatches, Indicator Beads, and Outlines in the previews. Downloads require a valid Swatch for every Bead Letter and a compatible applied layout. If the app suggests a recovery layout, select **Apply suggested layout**. Invalid pending layout edits leave the last valid preview and downloads available.
3. Select **Download SVG** for one Stringing Section or **Download All SVGs** for a ZIP. The files use `<pattern>-section-<number>.svg` and `<pattern>-stringing-charts.zip`. Each download captures the applied artwork and Pattern name when you click.
4. Extract the ZIP if you used the batch download, then upload the SVGs to Canva. Each is transparent, uses the same 200 px intrinsic width, and includes the reading cues. Roboto labels are outlined, so the file carries its own vector artwork. If an SVG reaches 3,000,000 bytes, use fewer Crochet Rows per Stringing Section and retry.

## Native Pattern editor

In the native editor, structural Indicator Beads and all physical beads in the final Design Row share a linked color, including the Terminal Bead at Design Row 38, Slot 96. A linked edit unifies mixed colors from an earlier Pattern. Choose **Save Pattern** to keep the change. For an earlier pilot, open the saved Pattern and select **Upgrade as a copy**. The copy starts with an unassigned terminal bead. The original stays available in the Pattern library and can still be downloaded as an editable backup. [Pilot geometry and rollout](docs/pilot-pattern-geometry.md)

## Development

Use the Node.js version in [`.nvmrc`](.nvmrc) (`nvm install` if you use nvm). Run `npm ci` to install dependencies and `npm run dev` to start the app.

### Full automated verification

Install the uv version pinned in the [GitHub Actions workflow](.github/workflows/verify.yml). Run the Python and Chromium setup commands from the repository root after `npm ci`.

```sh
uv python install
npx playwright-core install chromium
```

On Linux, add `--with-deps` to the Chromium install command if system browser dependencies are missing. `uv python install` uses the version in [`.python-version`](.python-version).

Run `npm run verify` locally. GitHub Actions uses the same fail-fast command on pull requests and pushes to `main`. It runs Vitest, ESLint, the build, Chromium regressions, and the generated glyph check.

Run `npm run benchmark:interactions` for opt-in drag painting and Seam Offset measurements in development and production. [Workloads and comparison guide](docs/interaction-benchmark.md)

Regenerate the checked-in glyph data with `uv run --script scripts/generate-chart-glyphs.py`. The script pins its dependencies and reads both [bundled Roboto faces](src/assets/fonts/README.md).

Keep designer references in the ignored `docs/examples/` directory. Record human Canva acceptance in [issue #11](https://github.com/bsul24/bead-chart-generator/issues/11).
