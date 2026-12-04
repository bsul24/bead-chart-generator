import { expect, test } from "vitest";
import { parseBeadGroup } from "./parser";

test("parses a valid bead group", () => {
  const result = parseBeadGroup("12C", "g1");

  expect(result).toEqual({
    ok: true,
    group: {
      id: "g1",
      count: 12,
      color: "C",
    },
  });
});

test("parses a single bead group correctly", () => {
  const result = parseBeadGroup("1A", "g1");

  expect(result).toEqual({
    ok: true,
    group: {
      id: "g1",
      count: 1,
      color: "A",
    },
  });
});

test("parses a bead group containing whitespace", () => {
  const result = parseBeadGroup("12 C", "g1");

  expect(result).toEqual({
    ok: true,
    group: {
      id: "g1",
      count: 12,
      color: "C",
    },
  });
});

test("rejects an invalid bead group format", () => {
  const result = parseBeadGroup("ABC", "g1");

  expect(result).toEqual({ ok: false, error: "Invalid bead group input" });
});

test("rejects a bead group with a count of zero", () => {
  const result = parseBeadGroup("0A", "g1");

  expect(result).toEqual({
    ok: false,
    error: "Must be a safe positive number of beads in the group",
  });
});

test("rejects a Bead Group with a negative count", () => {
  expect(parseBeadGroup("-2A", "g1")).toMatchObject({ ok: false });
});

test("rejects a lowercase Bead Letter", () => {
  expect(parseBeadGroup("2a", "g1")).toMatchObject({ ok: false });
});

test("rejects multiple color letters", () => {
  const result = parseBeadGroup("12CC", "g1");

  expect(result).toEqual({
    ok: false,
    error: "Invalid bead group input",
  });
});

test("rejects empty input", () => {
  const result = parseBeadGroup("", "g1");

  expect(result).toEqual({
    ok: false,
    error: "Invalid bead group input",
  });
});

test("rejects an unsafe bead count", () => {
  const result = parseBeadGroup("9007199254740992A", "g1");

  expect(result).toEqual({
    ok: false,
    error: "Must be a safe positive number of beads in the group",
  });
});
