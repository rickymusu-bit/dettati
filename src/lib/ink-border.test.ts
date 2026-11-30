// @vitest-environment node
import { expect, it, vi } from "vitest";
import { inkBorder, inkStyle } from "./ink-border";
it("keeps card identity across renders, reloads and reordering without global randomness", () => {
  const random = vi.spyOn(Math, "random").mockImplementation(() => {
    throw Error("unseeded randomness");
  });
  const ids = [
    "collection:en-GB:home",
    "collection:en-GB:weather",
    "library:fr-arc-en-ciel",
  ];
  const before = new Map(ids.map((id) => [id, inkBorder(id, 240, 300)]));
  for (const id of [...ids].reverse())
    expect(inkBorder(id, 240, 300)).toEqual(before.get(id));
  expect(before.get(ids[0])).not.toEqual(before.get(ids[1]));
  expect(inkBorder(ids[0], 240, 300).primary).not.toEqual(
    inkBorder(ids[0], 240, 300).retrace,
  );
  random.mockRestore();
});
it("draws four sharp independent strokes with pixel-sized imperfections on small and large cards", () => {
  for (const [width, height] of [
    [80, 44],
    [240, 320],
    [1000, 8000],
  ]) {
    const shape = inkBorder("same-card", width, height);
    for (const layer of [shape.primary, shape.retrace]) {
      expect(layer).toHaveLength(4);
      layer.forEach((stroke, edge) => {
        expect(stroke.path).toMatch(/^M .* C /);
        expect(stroke.path).not.toMatch(/[QAZ]/);
        expect(stroke.width).toBeGreaterThanOrEqual(
          inkStyle.stroke - inkStyle.pressure,
        );
        expect(stroke.width).toBeLessThanOrEqual(
          inkStyle.stroke + inkStyle.pressure,
        );
        const values = stroke.path.match(/-?\d+\.\d+/g)!.map(Number);
        for (let i = 0; i < values.length; i += 2) {
          expect(values[i]).toBeGreaterThan(0);
          expect(values[i]).toBeLessThan(width);
          expect(values[i + 1]).toBeGreaterThan(0);
          expect(values[i + 1]).toBeLessThan(height);
        }
        const cross = [1, 3, 5, 7].map(
          (i) => values[edge % 2 === 0 ? i : i - 1],
        );
        expect(Math.max(...cross) - Math.min(...cross)).toBeLessThan(3);
      });
    }
  }
  expect(inkBorder("card", 240, 300).primary.map((p) => p.width)).toEqual(
    inkBorder("card", 1000, 8000).primary.map((p) => p.width),
  );
});
it("does not generate invalid geometry before measurement", () => {
  for (const [w, h] of [
    [0, 0],
    [NaN, 12],
    [12, Infinity],
  ])
    expect(inkBorder("card", w, h).primary).toEqual([]);
});
