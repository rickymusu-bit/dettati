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
  it("combines overlapping themes once without allowing manual repeats", () => {
    const topics = wizardTopics("en-GB", ["weather", "calendar"]);
    const draft = createReview(topics);
    expect(
      draft.entries.filter((entry) => entry.text === "autumn"),
    ).toHaveLength(1);
    expect(addReviewWords(draft, "autumn, autumn")).toBe(draft);
    expect(changeReviewTopics(draft, topics, []).entries).toEqual([]);
  });
});

describe("thematic removals and custom editing", () => {
  it("preserves thematic removals when a topic is disabled then enabled", () => {
    const topics = wizardTopics("fr", ["calendar"]);
    const original = createReview(topics);
    let draft = removeReviewEntry(original, 0);
    draft = changeReviewTopics(
      draft,
      topics,
      draft.topicIds.filter((id) => id !== "calendar.days"),
    );
    expect(draft.entries.some((entry) => entry.text === "mardi")).toBe(false);
    draft = changeReviewTopics(draft, topics, original.topicIds);
    expect(draft.entries.some((entry) => entry.text === "lundi")).toBe(false);
    expect(draft.entries.some((entry) => entry.text === "mardi")).toBe(true);
    expect(original.entries[0].text).toBe("lundi");
  });
  it("rejects additions and bulk edits even when every thematic topic is disabled", () => {
    const topics = wizardTopics("en-GB", ["colors"]);
    const original = createReview(topics);
    for (const draft of [original, changeReviewTopics(original, topics, [])]) {
      expect(addReviewWords(draft, "my word")).toBe(draft);
      expect(editReview(draft, topics, "blue, NEWWORD")).toBe(draft);
      expect(editReview(draft, [], "NEWWORD")).toBe(draft);
    }
  });
  it("keeps only thematic entries when revisiting a legacy composition", () => {
    const topics = wizardTopics("en-GB", ["colors", "home"]);
    const draft = createReview(topics);
    const legacy = {
      ...draft,
      entries: [
        ...draft.entries,
        { text: "old custom word", origin: "manual" as const },
      ],
    };
    const next = changeReviewTopics(legacy, topics, draft.topicIds);
    expect(next.entries).toEqual(draft.entries);
    expect(next.text).not.toContain("old custom word");
  });
  it("keeps accents, order and intentional duplicates in custom lists", () => {
    let draft = editReview(createReview([]), [], "blue, RED, blue, École");
    draft = addReviewWords(draft, "New York, École");
    draft = removeReviewEntry(draft, 0);
    expect(draft.entries.map((entry) => entry.text)).toEqual([
      "RED",
      "blue",
      "École",
      "New York",
      "École",
    ]);
    expect(draft.entries.every((entry) => entry.origin === "manual")).toBe(
      true,
    );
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
