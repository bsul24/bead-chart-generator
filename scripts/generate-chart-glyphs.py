# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Generate the chart's glyph advances and SVG outlines from its bundled Roboto."""

import argparse
import json
from pathlib import Path
import string

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parents[1]
FONTS = ROOT / "src/assets/fonts"
OUTPUT = ROOT / "src/lib/chart-glyphs.generated.json"
DIGITS = string.digits
FACES = (
    (400, "Roboto-Regular.woff2", "Start hereEnd hereRow " + DIGITS),
    (700, "Roboto-Bold.woff2", "()" + DIGITS + string.ascii_uppercase),
)


def read_face(filename, characters):
    with TTFont(FONTS / filename) as font:
        glyph_set = font.getGlyphSet()
        cmap = font.getBestCmap()
        glyphs = {}
        for char in sorted(set(characters)):
            glyph_name = cmap.get(ord(char))
            if glyph_name is None:
                raise ValueError(f"{filename} is missing {char!r}")
            glyph = glyph_set[glyph_name]
            pen = SVGPathPen(glyph_set)
            glyph.draw(pen)
            glyphs[char] = {"advance": glyph.width, "path": pen.getCommands()}
        return {"unitsPerEm": font["head"].unitsPerEm, "glyphs": glyphs}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the generated file without writing it.")
    args = parser.parse_args()

    faces = {weight: read_face(filename, chars) for weight, filename, chars in FACES}
    output = json.dumps(faces, indent=2) + "\n"
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != output:
            parser.exit(1, "Chart glyph data is stale. Run the generator without --check.\n")
    else:
        OUTPUT.write_bytes(output.encode("utf-8"))


if __name__ == "__main__":
    main()
