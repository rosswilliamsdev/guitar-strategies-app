import { expect, it } from "vitest";
import { getPreview } from "@/lib/html-preview";

it("keeps words in separate blocks apart", () => {
  expect(
    getPreview("<h3>Scales</h3><ul><li>C at 80 bpm</li><li>G <strong>slowly</strong>.</li></ul>"),
  ).toBe("Scales: C at 80 bpm. G slowly.");
});

it("adds punctuation only between blocks that need it", () => {
  expect(
    getPreview("<p></p><h2>Ready?</h2><ul><li><p>Yes</p></li></ul><p>Good work</p>"),
  ).toBe("Ready? Yes. Good work");
});

it("decodes each entity once", () => {
  expect(getPreview("<p>Rock &amp; roll &lt;loud&gt; &amp;lt;</p>")).toBe(
    "Rock & roll <loud> &lt;",
  );
});

it("shortens long notes and handles missing ones", () => {
  expect(getPreview("<p>one two three</p>", 7)).toBe("one two…");
  expect(getPreview(null)).toBe("");
});
