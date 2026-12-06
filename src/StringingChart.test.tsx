import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import StringingChart from "./StringingChart";

const section = {
  number: 1,
  rows: [{
    number: 1,
    groups: [
      { id: "r1-g1", count: 2, color: "A" },
      { id: "r1-g2", count: 2, color: "A" },
    ],
  }],
};

test("only the outlined member of adjacent identical Indicator Bead Groups has a stroke", () => {
  const markup = renderToStaticMarkup(
    <StringingChart section={section} colors={{ A: "#abcdef" }} indicatorBeadLetter="A"
      outlines={{ "r1-g2": "#ae2012" }} />,
  );
  const groups = markup.match(/<g>.*?<\/g>/g) ?? [];
  expect(groups).toHaveLength(2);
  expect(groups[0]).not.toContain("#ae2012");
  expect(groups[1]).toContain('<rect x="128" y="30" width="47" height="31" rx="4" fill="none" stroke="#ae2012" stroke-width="2"');
  for (const group of groups) {
    expect(group).toContain('fill="#abcdef"');
    expect(group).toContain(">(2)IB</text>");
  }
});
