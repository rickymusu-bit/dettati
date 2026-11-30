// @vitest-environment node
import { expect, it } from "vitest";
import { cefrRange, topicCefr } from "./cefr";
import { wizardLanguages, wizardTopics } from "./word-wizard";
import { themes } from "./collections";
it("provides ranges for every subtopic and aggregates a mix", () => {
  for (const language of wizardLanguages) {
    const topics = wizardTopics(
      language.id,
      themes.map((t) => t.id),
    );
    for (const topic of topics) {
      const range = topicCefr(language.id, topic.id);
      expect(range).toHaveLength(2);
      expect(range.every((l) => /^[ABC][12]$/.test(l))).toBe(true);
    }
    expect(
      cefrRange(
        language.id,
        topics.filter((t) => t.id === "calendar.days"),
      ),
    ).toBe("A1");
    expect(
      cefrRange(
        language.id,
        topics.filter((t) => ["calendar.days", "colors.shades"].includes(t.id)),
      ),
    ).toBe("A1–C1");
  }
  expect(cefrRange("en-GB", [])).toBe("Da definire");
});
