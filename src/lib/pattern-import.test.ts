import { expect, test } from "vitest";
import { parsePattern } from "./parser";

function webpage(instructions: string, designInfo = "Height: 2 rows") {
  return `Home
    Download PDF
    Sample Pattern
    Design Info
    ${designInfo}
    Preview
    pattern preview
    Instructions
    ${instructions}`;
}

test("imports Crochet Rows in source order with independently identified groups", () => {
  const result = parsePattern(webpage(`Section 1
    2A 2 A
    3B

    Section   2
    4C`.replaceAll("\n", "\r\n")));

  expect(result).toEqual({
    ok: true,
    pattern: {
      name: "Sample Pattern",
      metadata: { height: 2 },
      rows: [
        { number: 1, groups: [
          { id: "r1-g1", count: 2, color: "A" },
          { id: "r1-g2", count: 2, color: "A" },
          { id: "r1-g3", count: 3, color: "B" },
        ] },
        { number: 2, groups: [{ id: "r2-g1", count: 4, color: "C" }] },
      ],
      colors: {},
    },
  });
});

const completeRows = "Section 1\n2A\nSection 2\n3B";

test.each(["", " \t\r\n "])("rejects blank webpage text %# with paste guidance", (source) => {
  expect(parsePattern(source)).toEqual({
    ok: false,
    error: expect.stringMatching(/paste the full Bead-n-String page/i),
  });
});

test("explains how to retry when the Design Info heading is missing", () => {
  const source = webpage(completeRows).replace("Design Info", "");
  expect(parsePattern(source)).toEqual({
    ok: false,
    error: expect.stringMatching(/Design Info.*heading is missing.*paste the full Bead-n-String page/i),
  });
});

test("reports a missing Instructions heading", () => {
  const source = webpage(completeRows).replace("Instructions", "");
  expect(parsePattern(source)).toEqual({
    ok: false,
    error: expect.stringMatching(/Instructions.*heading is missing/i),
  });
});

test("reports the first missing Section when Instructions has no Crochet Rows", () => {
  expect(parsePattern(webpage(""))).toEqual({
    ok: false,
    error: expect.stringMatching(/missing Section 1\b/i),
  });
});

test.each([
  ["Width: 5 stitches around", ""],
  ["Height:", ""],
  ["Height: 0 rows", "0 rows"],
  ["Height: -2 rows", "-2 rows"],
  ["Height: 2.5 rows", "2.5 rows"],
  ["Height: 9007199254740992 rows", "9007199254740992 rows"],
])("rejects missing or invalid declared height with %s", (metadata, value) => {
  expect(parsePattern(webpage(completeRows, metadata))).toEqual({
    ok: false,
    error: value ? expect.stringContaining(`“${value}”`) : expect.stringMatching(/height/i),
  });
});

test("requires a name above Design Info", () => {
  expect(parsePattern(webpage(completeRows).replace("Sample Pattern", " "))).toEqual({
    ok: false,
    error: expect.stringMatching(/name is missing/i),
  });
});

test("does not use page navigation as a missing Pattern name", () => {
  const source = webpage(completeRows).replace(/Download PDF\s+Sample Pattern/, "About\nFAQ");
  expect(parsePattern(source)).toEqual({
    ok: false,
    error: expect.stringMatching(/name is missing/i),
  });
});

test("tolerates page navigation after the last Crochet Row", () => {
  expect(parsePattern(`${webpage(completeRows)}\nAbout\nFAQ`).ok).toBe(true);
});

test("tolerates a cookie notice after the trailing page navigation", () => {
  const source = `${webpage(completeRows)}\nAbout\nFAQ\nCookie Notice\nThis site uses essential cookies.\nAccept`;
  expect(parsePattern(source).ok).toBe(true);
});

test("does not use the cookie notice text as the Pattern name", () => {
  const source = webpage(completeRows).replace(/Download PDF\s+Sample Pattern/, "Cookie Notice\nThis site uses essential cookies.");
  expect(parsePattern(source)).toEqual({
    ok: false,
    error: expect.stringMatching(/name is missing/i),
  });
});

test("rejects unexpected Bead Group text before trailing page navigation", () => {
  expect(parsePattern(`${webpage(completeRows)}\nFAQ\nAbout\nFAQ`)).toEqual({
    ok: false,
    error: expect.stringContaining('group 2 in row 2 (“FAQ”)'),
  });
});

test("treats optional Design Info fields with blank values as absent", () => {
  const source = webpage(completeRows, "Height: 2 rows\nWidth:\nBead Size:\nInclude Bottom:\nBottom Height:");
  expect(parsePattern(source)).toEqual({
    ok: true,
    pattern: expect.objectContaining({ metadata: { height: 2 } }),
  });
});

test("preserves optional design metadata and supplied shopping-list totals", () => {
  const result = parsePattern(webpage(completeRows, `
    Width : 7 stitches around
    Height : 2 rows
    Bead   Size: 8/0
    Include Bottom: No
    Bottom Height: 0
    Shopping List
    Edit Colors
    A
    5 beads
    B 3 beads`));

  expect(result).toMatchObject({
    ok: true,
    pattern: {
      metadata: { width: 7, height: 2, beadSize: "8/0", bottomIncluded: false, bottomHeight: 0 },
      shoppingList: { A: 5, B: 3 },
    },
  });
});

test.each([
  ["Height: 2 rows\nHEIGHT : 3 rows", "HEIGHT"],
  ["Height: 2 rows\nBead Size: 8/0\nBead   Size: 11/0", "Bead   Size"],
])("reports duplicated Design Info field %#", (metadata, field) => {
  expect(parsePattern(webpage(completeRows, metadata))).toEqual({
    ok: false,
    error: expect.stringContaining(`more than one “${field}” value`),
  });
});

test("reports the Bead Letter with duplicate Shopping List entries", () => {
  const source = webpage(completeRows, "Height: 2 rows\nShopping List\nA\n5 beads\nA 6 beads");
  expect(parsePattern(source)).toEqual({
    ok: false,
    error: expect.stringContaining("more than one total for A"),
  });
});

test.each([
  ["Width: -7 stitches around", "-7 stitches around"],
  ["Bottom Height: 1.5", "1.5"],
  ["Include Bottom: Maybe", "Maybe"],
  ["Shopping List\nA\n-1 beads", "-1 beads"],
])("identifies malformed supplied metadata %s", (metadata, value) => {
  expect(parsePattern(webpage(completeRows, `Height: 2 rows\n${metadata}`))).toEqual({
    ok: false,
    error: expect.stringContaining(`“${value}”`),
  });
});

test.each([
  ["Section 1\n2A", /missing section 2/i],
  ["Section 2\n2A", /missing section 1/i],
  ["Section 1\n2A\nSection 1\n3B", /duplicate section 1/i],
  ["Section 2\n2A\nSection 1\n3B", /Section 2 is out of order.*Section 1/i],
  [`${completeRows}\nSection 3\n8C`, /extra section 3.*height of 2/i],
  ["Section 1\n2A\nSection 0\n3B", /invalid section number.*“0”/i],
  ["Section 1\n2A\nSection 2.5\n3B", /invalid section number.*“2.5”/i],
])("rejects invalid Crochet Row sequences %#", (instructions, error) => {
  expect(parsePattern(webpage(instructions))).toEqual({
    ok: false,
    error: expect.stringMatching(error),
  });
});

test.each(["0B", "2BB", "?", "9007199254740992C"])("reports the Crochet Row and Bead Group position for %s", (group) => {
  expect(parsePattern(webpage(`Section 1\n2A\nSection 2\n3C ${group}`))).toEqual({
    ok: false,
    error: expect.stringContaining(`group 2 in row 2 (“${group}”)`),
  });
});

test("rejects a numbered Crochet Row with no Bead Groups", () => {
  expect(parsePattern(webpage("Section 1\nSection 2\n3B"))).toEqual({
    ok: false,
    error: expect.stringMatching(/row 1.*at least one bead group/i),
  });
});
