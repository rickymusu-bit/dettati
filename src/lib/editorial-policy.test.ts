// @vitest-environment node
import { expect, it } from "vitest";
import { validateEditorialSelection } from "./editorial-policy";
import { library } from "./library";
it("keeps every published text reviewed against the permanent selection policy", () => {
  expect(() => validateEditorialSelection(library)).not.toThrow();
  expect(
    library.every((t) =>
      ["none", "brief-simple"].includes(t.selectionReview.directSpeech),
    ),
  ).toBe(true);
  expect(library.some((t) => /Sciurus|Sciurini|Sciuridae/u.test(t.text))).toBe(
    false,
  );
});
it("rejects verse even when labelled as a fable, archaic language, unusual names and extended dialogue", () => {
  const text = library[0];
  for (const changes of [
    { continuousProse: false },
    { contemporaryLanguage: false },
    { unusualProperNames: true },
    { directSpeech: "extended" },
    { notes: "" },
  ])
    expect(() =>
      validateEditorialSelection([
        {
          ...text,
          genre: "Favola",
          selectionReview: { ...text.selectionReview, ...changes },
        },
      ]),
    ).toThrow("non conforme");
  expect(() =>
    validateEditorialSelection([{ ...text, genre: "Poesia" }]),
  ).toThrow("non conforme");
  expect(() =>
    validateEditorialSelection([{ ...text, selectionReview: undefined }]),
  ).toThrow("non conforme");
});
it("allows occasional brief direct speech with simple punctuation after editorial review", () => {
  expect(() =>
    validateEditorialSelection([
      {
        ...library[0],
        selectionReview: {
          ...library[0].selectionReview,
          directSpeech: "brief-simple",
          notes: "Una breve battuta lineare, verificata nella fonte.",
        },
      },
    ]),
  ).not.toThrow();
});
