export function normalizeSixDigitHex(input: string): string | undefined {
  const hex = input.trim().toLowerCase().match(/^#?([0-9a-f]{6})$/)?.[1];
  return hex && `#${hex}`;
}

export function normalizeHexColor(input: string): string | undefined {
  const fullHex = normalizeSixDigitHex(input);
  if (fullHex) return fullHex;

  const shortHex = input.trim().toLowerCase().match(/^#([0-9a-f]{3})$/)?.[1];
  if (shortHex) return `#${Array.from(shortHex, (digit) => digit.repeat(2)).join("")}`;
}
