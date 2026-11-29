import { describe, expect, it } from "vitest";
import { themes } from "./collections";
import {
  addReviewWords,
  changeReviewTopics,
  createReview,
  editReview,
  removeReviewEntry,
  wizardKey,
  wizardTopics,
  createWizardState,
} from "./word-wizard";

describe("word wizard topics", () => {
  it("groups furniture and everyday objects by their meaning in each language", () => {
    const french = wizardTopics("fr", ["home"]);
    expect(
      french.find((topic) => topic.id === "home.furniture")!.words,
    ).toContain("miroir");
    expect(
      french.find((topic) => topic.id === "home.furniture")!.words,
    ).not.toContain("cuillère");
    expect(
      french.find((topic) => topic.id === "home.objects")!.words,
    ).toContain("cuillère");
    expect(
      wizardTopics("en-GB", ["home"]).find(
        (topic) => topic.id === "home.objects",
      )!.words,
    ).toContain("pillow");
  });
  it.each([
    { language: "es-ES" as const, furniture: "estantería", object: "cuchara" },
    { language: "de-DE" as const, furniture: "Bücherregal", object: "Löffel" },
  ])(
    "groups household vocabulary correctly in $language",
    ({ language, furniture, object }) => {
      const topics = wizardTopics(language, ["home"]);
      expect(
        topics.find((topic) => topic.id === "home.furniture")!.words,
      ).toContain(furniture);
      expect(
        topics.find((topic) => topic.id === "home.furniture")!.words,
      ).not.toContain(object);
      expect(
        topics.find((topic) => topic.id === "home.objects")!.words,
      ).toContain(object);
    },
  );
  it("starts with all topics selected and includes the complete calendar taxonomy", () => {
    const topics = wizardTopics("en-GB", ["calendar"]);
    expect(topics.map((topic) => topic.name)).toEqual([
      "Giorni della settimana",
      "Mesi dell’anno",
      "Ieri, oggi e domani",
      "Momenti della giornata",
      "Stagioni",
    ]);
    const draft = createReview(topics);
    expect(draft.topicIds).toEqual(topics.map((topic) => topic.id));
    expect(draft.entries).toHaveLength(34);
    expect(draft.text).toContain("Monday");
    expect(draft.text).toContain("yesterday");
    expect(draft.text).toContain("midnight");
    expect(draft.text).toContain("December");
    expect(draft.text).toContain("autumn");
  });
  it.each([
    {
      language: "en-GB" as const,
      days: "Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday",
      months:
        "January,February,March,April,May,June,July,August,September,October,November,December",
      relative: ["yesterday", "today", "tomorrow"],
    },
    {
      language: "fr" as const,
      days: "lundi,mardi,mercredi,jeudi,vendredi,samedi,dimanche",
      months:
        "janvier,février,mars,avril,mai,juin,juillet,août,septembre,octobre,novembre,décembre",
      relative: ["hier", "aujourd'hui", "demain"],
    },
    {
      language: "es-ES" as const,
      days: "lunes,martes,miércoles,jueves,viernes,sábado,domingo",
      months:
        "enero,febrero,marzo,abril,mayo,junio,julio,agosto,septiembre,octubre,noviembre,diciembre",
      relative: ["ayer", "hoy", "mañana"],
    },
    {
      language: "de-DE" as const,
      days: "Montag,Dienstag,Mittwoch,Donnerstag,Freitag,Samstag,Sonntag",
      months:
        "Januar,Februar,März,April,Mai,Juni,Juli,August,September,Oktober,November,Dezember",
      relative: ["gestern", "heute", "morgen"],
    },
  ])(
    "allows selecting the 22 calendar words in $language independently of times and seasons",
    ({ language, days, months, relative }) => {
      const topics = wizardTopics(language, ["calendar"]);
      expect(
        topics.find((topic) => topic.id === "calendar.days")!.words,
      ).toEqual(days.split(","));
      expect(
        topics.find((topic) => topic.id === "calendar.months")!.words,
      ).toEqual(months.split(","));
      expect(
        topics.find((topic) => topic.id === "calendar.relative")!.words,
      ).toEqual(relative);
      const draft = changeReviewTopics(createReview(topics), topics, [
        "calendar.days",
        "calendar.months",
        "calendar.relative",
      ]);
      expect(draft.entries.map((entry) => entry.text)).toEqual([
        ...days.split(","),
        ...months.split(","),
        ...relative,
      ]);
    },
  );
  it.each(["en-GB", "fr", "es-ES", "de-DE"] as const)(
    "keeps existing vocabulary available across all themes in %s",
    (language) => {
      for (const theme of themes) {
        const topics = wizardTopics(language, [theme.id]);
        const draft = createReview(topics);
        expect(topics.length).toBeGreaterThan(1);
        expect(draft.entries.length).toBe(theme.id === "calendar" ? 34 : 30);
        expect(
          draft.entries.every((entry) => entry.text.trim().length > 0),
        ).toBe(true);
      }
    },
  );
  it("combines overlapping themes once, while allowing intentional manual repeats", () => {
    const topics = wizardTopics("en-GB", ["weather", "calendar"]);
    let draft = createReview(topics);
    expect(
      draft.entries.filter((entry) => entry.text === "autumn"),
    ).toHaveLength(1);
    draft = addReviewWords(draft, "autumn, autumn");
    expect(
      draft.entries.filter((entry) => entry.text === "autumn"),
    ).toHaveLength(3);
    draft = changeReviewTopics(draft, topics, []);
    expect(draft.entries.map((entry) => entry.text)).toEqual([
      "autumn",
      "autumn",
    ]);
  });
});

describe("manual changes across topic changes", () => {
  it("keeps removals and additions when a topic is disabled then enabled", () => {
    const topics = wizardTopics("fr", ["calendar"]);
    const original = createReview(topics);
    let draft = removeReviewEntry(original, 0);
    draft = addReviewWords(draft, "École, New York, École");
    const withoutDays = draft.topicIds.filter((id) => id !== "calendar.days");
    draft = changeReviewTopics(draft, topics, withoutDays);
    expect(draft.entries.some((entry) => entry.text === "mardi")).toBe(false);
    draft = changeReviewTopics(draft, topics, original.topicIds);
    expect(draft.entries.some((entry) => entry.text === "lundi")).toBe(false);
    expect(draft.entries.some((entry) => entry.text === "mardi")).toBe(true);
    expect(
      draft.entries
        .filter((entry) => entry.origin === "manual")
        .map((entry) => entry.text),
    ).toEqual(["École", "New York", "École"]);
    expect(original.entries[0].text).toBe("lundi");
  });
  it("preserves edited spelling, bulk removals, accents and order", () => {
    const topics = wizardTopics("en-GB", ["colors"]);
    const original = createReview(topics);
    let draft = editReview(original, topics, "blue, RED, blue, École");
    expect(draft.entries.map((entry) => entry.text)).toEqual([
      "blue",
      "RED",
      "blue",
      "École",
    ]);
    draft = changeReviewTopics(draft, topics, []);
    expect(draft.entries.map((entry) => entry.text)).toEqual([
      "RED",
      "blue",
      "École",
    ]);
    draft = changeReviewTopics(draft, topics, original.topicIds);
    expect(draft.entries.some((entry) => entry.text === "red")).toBe(false);
    expect(draft.entries.filter((entry) => entry.text === "blue")).toHaveLength(
      1,
    );
    expect(draft.entries.some((entry) => entry.text === "green")).toBe(false);
  });
  it("does not erase manual entries that happen to match a newly enabled topic", () => {
    const topics = wizardTopics("en-GB", ["colors"]);
    let draft = changeReviewTopics(createReview(topics), topics, []);
    draft = addReviewWords(draft, "red");
    draft = changeReviewTopics(draft, topics, ["colors.colors"]);
    expect(draft.entries.filter((entry) => entry.text === "red")).toHaveLength(
      1,
    );
    draft = editReview(draft, topics, draft.text + "\nmy word");
    draft = changeReviewTopics(draft, topics, []);
    expect(draft.entries.map((entry) => entry.text)).toEqual([
      "red",
      "my word",
    ]);
  });
  it("removes one occurrence without changing the provenance of a manual duplicate", () => {
    const topics = wizardTopics("en-GB", ["colors"]);
    let draft = addReviewWords(createReview(topics), "red");
    draft = removeReviewEntry(draft, 0);
    draft = changeReviewTopics(draft, topics, []);
    expect(draft.entries).toEqual([{ text: "red", origin: "manual" }]);
    expect(removeReviewEntry(draft, 99)).toBe(draft);
  });
  it("supports an empty custom draft and independent keys for language and composition", () => {
    expect(createReview([]).entries).toEqual([]);
    expect(editReview(createReview([]), [], " ,\n ").entries).toEqual([]);
    const state = createWizardState();
    expect(
      wizardKey({ ...state, kind: "combine", themeIds: ["home", "colors"] }),
    ).toBe(
      wizardKey({ ...state, kind: "combine", themeIds: ["colors", "home"] }),
    );
    expect(wizardKey(state)).not.toBe(wizardKey({ ...state, language: "fr" }));
  });
});
