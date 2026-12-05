import type { BeadGroup, Pattern, PatternMetadata, PatternRow } from "../types/pattern";
import { editColorsHeading, extractOriginalPalette, submitColors, verifyOriginalSwatches } from "./original-swatches";
import { getBeadLetters } from "./swatches";

type ParseBeadResult =
  | { ok: true; group: BeadGroup }
  | { ok: false; error: string };

type ParseRowResult =
  | { ok: true; row: PatternRow }
  | { ok: false; error: string };

type ParsePatternResult =
  | { ok: true; pattern: Pattern; swatchWarning?: string }
  | { ok: false; error: string };

const rowCount = /^(\d+)(?:\s*rows?)?$/i;
const pageNavigation = /^(?:Home|Designer|Stringer|Messages|Profile|Logout|About|FAQ|Cookie\s+Notice|Accept)$/i;
const downloadPdf = /^Download\s+PDF$/i;
const designInfo = /^Design\s+Info$/i;
const cookieNoticeText = /^This\s+site\s+uses\s+essential\s+cookies\b/i;

export function parseBeadGroup(
  groupStr: string,
  groupId: string,
): ParseBeadResult {
  const strippedStr = groupStr.replace(/\s+/g, "");
  const regex = /^(\d+)([A-Z])$/;
  const match = strippedStr.match(regex);
  if (!match) {
    return { ok: false, error: "Invalid bead group input" };
  }

  const beadNumber = Number(match[1]);
  if (!Number.isSafeInteger(beadNumber) || beadNumber <= 0) {
    return {
      ok: false,
      error: "Must be a safe positive number of beads in the group",
    };
  }
  const beadColor = match[2];
  return {
    ok: true,
    group: { id: groupId, count: beadNumber, color: beadColor },
  };
}

export function parsePatternRow(
  groupStrings: string[],
  rowNumber: number,
): ParseRowResult {
  if (!groupStrings?.length) {
    return {
      ok: false,
      error: `Row ${rowNumber} must contain at least one Bead Group.`,
    };
  }
  const parsedGroups: BeadGroup[] = [];
  for (let i = 0; i < groupStrings.length; i++) {
    const id = `r${rowNumber}-g${i + 1}`;
    const parsedGroup = parseBeadGroup(groupStrings[i], id);

    if (!parsedGroup.ok) {
      return {
        ok: false,
        error: `Failed to parse group ${i + 1} in row ${rowNumber} (“${groupStrings[i]}”): ${parsedGroup.error}.`,
      };
    }

    parsedGroups.push(parsedGroup.group);
  }

  const row = { number: rowNumber, groups: parsedGroups };
  return { ok: true, row };
}

function parseDesignInfo(lines: string[]):
  | { ok: true; metadata: PatternMetadata; shoppingList?: Pattern["shoppingList"] }
  | { ok: false; error: string } {
  const previewStart = lines.findIndex((line) => /^Preview$/i.test(line));
  const beforePreview = previewStart === -1 ? lines : lines.slice(0, previewStart);
  const shoppingStart = beforePreview.findIndex((line) => /^Shopping\s+List$/i.test(line));
  const fields = shoppingStart === -1 ? beforePreview : beforePreview.slice(0, shoppingStart);
  const values = new Map<string, string>();
  const labels = ["height", "width", "bead size", "include bottom", "bottom height"];

  for (const field of fields) {
    const match = field.match(/^([^:]+):\s*(.*)$/);
    if (!match) continue;
    const label = match[1].trim().toLowerCase().replace(/\s+/g, " ");
    if (!labels.includes(label)) continue;
    if (values.has(label)) {
      return { ok: false, error: `Design Info contains more than one “${match[1].trim()}” value.` };
    }
    values.set(label, match[2]);
  }

  const heightValue = values.get("height");
  if (!heightValue) {
    return { ok: false, error: "Declared height is missing from Design Info." };
  }
  const height = Number(heightValue.match(rowCount)?.[1]);
  if (!Number.isSafeInteger(height) || height < 1) {
    return { ok: false, error: `Declared height must be a positive integer. Found “${heightValue}”.` };
  }

  const metadata: PatternMetadata = { height };
  const widthValue = values.get("width");
  if (widthValue) {
    const width = Number(widthValue.match(/^(\d+)(?:\s*stitches\s+around)?$/i)?.[1]);
    if (!Number.isSafeInteger(width) || width < 1) {
      return { ok: false, error: `Width must be a positive integer. Found “${widthValue}”.` };
    }
    metadata.width = width;
  }

  const beadSize = values.get("bead size");
  if (beadSize) metadata.beadSize = beadSize;

  const bottomValue = values.get("include bottom");
  if (bottomValue) {
    if (!/^(yes|no)$/i.test(bottomValue)) {
      return { ok: false, error: `Include Bottom must be Yes or No. Found “${bottomValue}”.` };
    }
    metadata.bottomIncluded = /^yes$/i.test(bottomValue);
  }

  const bottomHeightValue = values.get("bottom height");
  if (bottomHeightValue) {
    const bottomHeight = Number(bottomHeightValue.match(rowCount)?.[1]);
    if (!Number.isSafeInteger(bottomHeight)) {
      return { ok: false, error: `Bottom Height must be a non-negative integer. Found “${bottomHeightValue}”.` };
    }
    metadata.bottomHeight = bottomHeight;
  }

  const shoppingList: NonNullable<Pattern["shoppingList"]> = {};
  if (shoppingStart !== -1) {
    const shoppingLines = beforePreview.slice(shoppingStart + 1);
    for (let index = 0; index < shoppingLines.length; index++) {
      const entry = shoppingLines[index].match(/^([A-Z])(?:\s+(.+))?$/);
      if (!entry) continue;
      const [, letter, inlineTotal] = entry;
      const total = inlineTotal ?? shoppingLines[++index] ?? "";
      const count = Number(total.match(/^(\d+)\s*beads?$/i)?.[1]);
      if (!Number.isSafeInteger(count)) {
        return { ok: false, error: `Shopping List total for ${letter} must be a non-negative integer. Found “${total}”.` };
      }
      if (Object.hasOwn(shoppingList, letter)) {
        return { ok: false, error: `Shopping List contains more than one total for ${letter}.` };
      }
      shoppingList[letter] = count;
    }
  }

  return Object.keys(shoppingList).length > 0
    ? { ok: true, metadata, shoppingList }
    : { ok: true, metadata };
}

export function parsePattern(source: string): ParsePatternResult {
  const lines = source.split(/\r\n?|\n/).map((line) => line.trim()).filter(Boolean);
  const firstDesignStart = lines.findIndex((line) => designInfo.test(line));
  const modalStart = lines.findIndex((line) => editColorsHeading.test(line));
  const downloadBeforeDesign = (line: string, index: number) =>
    downloadPdf.test(line) && designInfo.test(lines[index + 2] ?? "");

  // In modal-open copies the Submit and Download PDF controls mark the boundary
  // even if a malformed Original column contains text resembling page headings.
  const downloadAfterModal = modalStart >= 0 && modalStart < firstDesignStart
    ? lines.findIndex((line, index) =>
      index > modalStart && submitColors.test(lines[index - 1]) && downloadBeforeDesign(line, index),
    )
    : -1;
  const downloadStart = downloadAfterModal === -1
    ? lines.findIndex(downloadBeforeDesign)
    : downloadAfterModal;
  const designStart = downloadStart === -1 ? firstDesignStart : downloadStart + 2;
  if (designStart === -1) {
    return {
      ok: false,
      error: 'The “Design Info” heading is missing. Paste the full Bead-n-String page, including that heading.',
    };
  }

  const name = lines[designStart - 1];
  const followsDownload = downloadStart !== -1;
  const isPageText = name && (pageNavigation.test(name) || cookieNoticeText.test(name));
  if (!name || downloadPdf.test(name) || (!followsDownload && isPageText)) {
    return { ok: false, error: 'Pattern name is missing. Paste the full Bead-n-String page, including the name above “Design Info”.' };
  }

  const instructionsStart = lines.findIndex((line, index) => index > designStart && /^Instructions$/i.test(line));
  if (instructionsStart === -1) {
    return { ok: false, error: 'The “Instructions” heading is missing. Paste the full Bead-n-String page.' };
  }

  const design = parseDesignInfo(lines.slice(designStart + 1, instructionsStart));
  if (!design.ok) return design;
  const { metadata, shoppingList } = design;
  const { height } = metadata;

  const instructions = lines.slice(instructionsStart + 1);
  // Only skip complete page controls at the end of the paste.
  if (
    /^Cookie\s+Notice$/i.test(instructions.at(-3) ?? "") &&
    cookieNoticeText.test(instructions.at(-2) ?? "") &&
    /^Accept$/i.test(instructions.at(-1) ?? "")
  ) {
    instructions.length -= 3;
  }
  if (/^About$/i.test(instructions.at(-2) ?? "") && /^FAQ$/i.test(instructions.at(-1) ?? "")) {
    instructions.length -= 2;
  }

  const sections = new Map<number, string[]>();
  let groups: string[] | undefined;
  for (const line of instructions) {
    const section = line.match(/^Section(?:\s+(.*))?$/i);
    if (section) {
      const value = section[1] ?? "";
      const number = Number(value);
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1) {
        return { ok: false, error: `Invalid section number “${value}”. Use a positive integer.` };
      }
      if (number > height) {
        return { ok: false, error: `Extra Section ${number} exceeds the declared height of ${height}.` };
      }
      if (sections.has(number)) {
        return { ok: false, error: `Duplicate Section ${number}. Keep each section exactly once.` };
      }
      groups = [];
      sections.set(number, groups);
      continue;
    }
    if (!groups) {
      return { ok: false, error: `Expected “Section 1” below “Instructions”. Found “${line}”.` };
    }
    for (const [group] of line.matchAll(/\d+\s+[A-Za-z]+(?=\s|$)|\S+/g)) {
      groups.push(group);
    }
  }

  const rows: PatternRow[] = [];
  for (const [number, groups] of sections) {
    const expected = rows.length + 1;
    if (number !== expected) {
      const error = sections.has(expected)
        ? `Section ${number} is out of order. Expected Section ${expected} here.`
        : `Missing Section ${expected}. Found Section ${number} in its place.`;
      return { ok: false, error };
    }
    const parsed = parsePatternRow(groups, number);
    if (!parsed.ok) return parsed;
    rows.push(parsed.row);
  }
  if (rows.length !== height) {
    return { ok: false, error: `Missing Section ${rows.length + 1}. The declared height is ${height}.` };
  }

  const palette = extractOriginalPalette(lines.slice(0, followsDownload ? downloadStart : designStart - 1));
  const colors = palette.status === "extracted"
    ? verifyOriginalSwatches(palette.colors, Object.keys(shoppingList ?? {}), getBeadLetters(rows))
    : undefined;
  const pattern = { name, metadata, rows, colors: colors ?? {}, ...(shoppingList && { shoppingList }) };
  if (palette.status !== "absent" && !colors) {
    return {
      ok: true,
      pattern,
      swatchWarning: "The Original colors could not be matched to the Bead Letters. Assign any unfilled Swatches manually.",
    };
  }
  return { ok: true, pattern };
}
