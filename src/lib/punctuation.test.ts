// @vitest-environment node
import { expect, it } from "vitest";
import { dictationParts } from "./punctuation";
it("keeps contractions, word hyphens, abbreviations and decimal points natural", () => {
  expect(
    dictationParts("Mr. Brown’s mother-in-law paid 3.5 pounds.", "en-GB"),
  ).toEqual([
    { kind: "speech", text: "Mr. Brown’s mother-in-law paid 3.5 pounds" },
    { kind: "punctuation", text: "full stop" },
  ]);
  expect(dictationParts("La mère-grand !", "fr-FR")[0].text).toBe(
    "La mère-grand",
  );
});
it("recognizes dialogue and ellipses in each retained language", () => {
  expect(
    dictationParts("“Hello…!”", "en-GB")
      .filter((p) => p.kind === "punctuation")
      .map((p) => p.text),
  ).toEqual([
    "open quotation marks",
    "ellipsis",
    "exclamation mark",
    "close quotation marks",
  ]);
  expect(dictationParts("« Bonjour. »", "fr-FR").map((p) => p.kind)).toEqual([
    "punctuation",
    "speech",
    "punctuation",
    "punctuation",
  ]);
  expect(
    dictationParts("„Hallo!“", "de-DE").filter((p) => p.kind === "punctuation"),
  ).toHaveLength(3);
});

it('preserves German poetic elisions as word text, including at word endings',()=>{
  for(const text of ['Im Schatten sah’ ich','Ich wollt’ es brechen','Da sagt’ es fein','Und pflanzt’ es'])expect(dictationParts(text,'de-DE')).toEqual([{kind:'speech',text}]);
});
