import { expect, test } from "vitest";
import webpage from "./fixtures/reordered-original-swatches.txt?raw";
import { extractOriginalPalette, verifyOriginalSwatches } from "./original-swatches";

const modal = webpage.split("Download PDF")[0].split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

test("extracts normalized Original colors from the Edit Colors modal with a populated New column", () => {
  expect(extractOriginalPalette(modal)).toEqual({
    status: "extracted",
    colors: ["#bee123", "#0000ab", "#654321"],
  });
});

test.each([
  ["an invalid hex digit", modal.map((line) => line === "#BEE123" ? "#bee12z" : line)],
  ["a shorthand hex", modal.map((line) => line === "#BEE123" ? "#bee" : line)],
  ["a duplicate normalized hex", modal.map((line) => line === "#BEE123" ? "#0000ab" : line)],
  ["an absent New column", modal.filter((line) => line !== "New")],
  ["an empty Original column", modal.filter((line) => !["#BEE123", "#0000AB", "#654321"].includes(line))],
  ["a missing modal heading", modal.filter((line) => line !== "Edit Colors")],
  ["a missing Submit control", modal.filter((line) => line !== "Submit")],
  ["a second pair of columns", modal.flatMap((line) =>
    line === "Submit" ? ["Original", "#123456", "New", "Submit"] : [line],
  )],
  ["a second modal", [...modal, ...modal]],
])("cannot extract an Original palette with %s", (_description, preamble) => {
  expect(extractOriginalPalette(preamble)).toEqual({ status: "invalid" });
});

test("does not extract a palette when the modal is closed", () => {
  expect(extractOriginalPalette(["Home", "About", "FAQ"])).toEqual({ status: "absent" });
});

const originalColors = ["#bee123", "#0000ab", "#654321"];

test("maps Original hex rank to Bead Letters independently of Shopping List and Crochet Row order", () => {
  expect(verifyOriginalSwatches(originalColors, ["C", "A", "B"], ["B", "A", "C"])).toEqual({
    A: "#0000ab",
    B: "#654321",
    C: "#bee123",
  });
});

test.each([
  ["a missing Shopping List", [], ["A", "B", "C"]],
  ["a duplicate Shopping List letter", ["A", "B", "B"], ["A", "B", "C"]],
  ["a different Shopping List letter range", ["A", "B", "D"], ["A", "B", "C"]],
  ["a different Crochet Row letter range", ["A", "B", "C"], ["A", "B", "D"]],
  ["more Bead Letters than Original colors", ["A", "B", "C", "D"], ["A", "B", "C", "D"]],
  ["more Original colors than Bead Letters", ["A", "B"], ["A", "B"]],
])("does not assign Swatches with %s", (_description, shoppingListLetters, beadLetters) => {
  expect(verifyOriginalSwatches(originalColors, shoppingListLetters, beadLetters)).toBeUndefined();
});
