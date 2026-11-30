// @vitest-environment node
import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { validateBundle } from "./import-thumbnails.mjs";
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const bundle = async () => ({
  version: 1,
  art: await json("src/content/art.json"),
  thumbnails: await json("src/content/thumbnails.json"),
  assets: {},
});
it("validates every current artwork and default center crop", async () => {
  expect((await validateBundle(await bundle())).size).toBe(0);
});
it("rejects paths, incomplete rights and invalid crop geometry before writing anything", async () => {
  const a = await bundle();
  a.assets["../outside.webp"] = "AAAA";
  await expect(validateBundle(a)).rejects.toThrow("Percorso");
  const b = await bundle();
  b.thumbnails["en-GB"].crop.x = 2;
  await expect(validateBundle(b)).rejects.toThrow("fuori");
  const c = await bundle();
  c.art[0].type = "Statua";
  await expect(validateBundle(c)).rejects.toThrow("diritti");
  const d = await bundle();
  d.thumbnails["en-GB"].crop.width = 0.1;
  await expect(validateBundle(d)).rejects.toThrow("16:10");
});

it("decodes a real exported WebP and validates its metadata hash", async () => {
  const a = await bundle(),
    image = a.art[0];
  a.assets[image.file] = (await readFile(`public/${image.file}`)).toString(
    "base64",
  );
  expect((await validateBundle(a)).get(image.file).sha256).toBe(image.sha256);
});
