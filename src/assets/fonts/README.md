# Chart fonts

Roboto Regular (400) and Bold (700), version 3.015, are distributed under the accompanying [SIL Open Font License 1.1](../../../public/licenses/OFL-Roboto.txt).

Source is the upright [Roboto variable font and license from Google Fonts](https://github.com/google/fonts/tree/1c627bfa375fc51cf86fabeca4f6e08a95f0aa5c/ofl/roboto). Its upstream release is [Roboto Classic v3.015](https://github.com/googlefonts/roboto-3-classic/releases/tag/v3.015). FontTools 4.69.1 pinned the width axis at 100 and the weight axis at 400 or 700 with updated instance names. The instances were subset to U+0020–U+007E and encoded as WOFF2. This range covers all text rendered in chart artwork. Metrics in `src/lib/chart-typography.ts` come from the resulting fonts' glyph advances and ink bounds.

The SVG exporter uses precomputed advances and outlines from these same WOFF2 files. Run `uv run --script scripts/generate-chart-glyphs.py` from the repository root to regenerate the data, or add `--check` to verify it without writing.
