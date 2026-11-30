import {
  readFile,
  writeFile,
  mkdir,
  stat,
  mkdtemp,
  rm,
} from "node:fs/promises";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
export async function validateBundle(bundle, root = resolve("."), expectedSlots) {
  assert(
    bundle.version === 1 &&
      Array.isArray(bundle.art) &&
      bundle.thumbnails &&
      bundle.assets,
    "Pacchetto non valido.",
  );
  const previous = JSON.parse(
    await readFile(resolve(root, "src/content/thumbnails.json"), "utf8"),
  );
  assert.deepEqual(
    Object.keys(bundle.thumbnails).sort(),
    (expectedSlots ?? Object.keys(previous)).sort(),
    "Le card devono corrispondere al catalogo.",
  );
  const ids = new Set(),
    files = new Map();
  for (const [file, base64] of Object.entries(bundle.assets)) {
    assert(
      /^art\/(?:[a-z0-9-]+|thumbs\/[a-f0-9]{64})\.webp$/u.test(file),
      "Percorso immagine non valido.",
    );
    assert(
      typeof base64 === "string" &&
        base64.length < 14000000 &&
        /^[a-zA-Z0-9+/]*={0,2}$/u.test(base64),
      "File non valido o troppo grande.",
    );
    const bytes = Buffer.from(base64, "base64");
    assert(
      bytes.subarray(0, 4).toString() === "RIFF" &&
        bytes.subarray(8, 12).toString() === "WEBP",
      "Il file deve essere WebP.",
    );
    // Read-only decoder: validate actual pixels, not the filename or declared dimensions.
    const temporary = await mkdtemp(join(tmpdir(), "dettati-image-"));
    let probe;
    try {
      const input = join(temporary, "image.webp");
      await writeFile(input, bytes);
      probe = spawnSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "stream=width,height",
          "-of",
          "json",
          "-i",
          input,
        ],
        {
          stdio: ["ignore", "pipe", "pipe"],
          timeout: 10000,
          maxBuffer: 1000000,
        },
      );
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
    const streams = JSON.parse(probe.stdout?.toString() || "{}").streams;
    assert(
      probe.status === 0 && streams?.length === 1,
      "Immagine non decodificabile.",
    );
    const { width, height } = streams[0];
    assert(
      width > 0 && height > 0 && width <= 4000 && height <= 4000,
      "Dimensioni non valide.",
    );
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (file.includes("/thumbs/"))
      assert(
        file === `art/thumbs/${sha256}.webp` && width === 960 && height === 600,
        "Miniatura non valida.",
      );
    files.set(file, { bytes, width, height, sha256 });
  }
  for (const a of bundle.art) {
    assert(
      /^[a-z0-9-]+$/u.test(a.id) && !ids.has(a.id),
      "Identificativo opera non valido o duplicato.",
    );
    ids.add(a.id);
    assert(
      /^art\/[a-z0-9-]+\.webp$/u.test(a.file),
      "Percorso opera non valido.",
    );
    for (const field of [
      "title",
      "artist",
      "year",
      "collection",
      "photographer",
      "license",
      "changes",
    ])
      assert(
        typeof a[field] === "string" && a[field].trim(),
        `Attribuzione mancante: ${field}`,
      );
    for (const field of ["source", "original", "licenseUrl"])
      assert(
        new URL(a[field]).protocol === "https:",
        "Fonte o licenza non valida.",
      );
    if (["Statua", "Monumento", "Architettura"].includes(a.type))
      assert(
        typeof a.workRights === "string" && a.workRights.trim(),
        "Indicare i diritti dell’opera e la licenza della fotografia separatamente.",
      );
    if (files.has(a.file)) {
      const f = files.get(a.file);
      assert(
        a.sha256 === f.sha256 && a.width === f.width && a.height === f.height,
        "Metadati immagine incoerenti.",
      );
    } else {
      const bytes = await readFile(resolve(root, "public", a.file));
      assert(
        createHash("sha256").update(bytes).digest("hex") === a.sha256,
        "Hash opera non valido.",
      );
    }
  }
  for (const entry of Object.values(bundle.thumbnails)) {
    const a = bundle.art.find((a) => a.id === entry.artId),
      c = entry.crop;
    assert(
      a &&
        c &&
        ["x", "y", "width", "height"].every((k) => Number.isFinite(c[k])),
      "Ritaglio non valido.",
    );
    assert(
      c.x >= 0 &&
        c.y >= 0 &&
        c.width > 0 &&
        c.height > 0 &&
        c.x + c.width <= 1.000001 &&
        c.y + c.height <= 1.000001,
      "Ritaglio fuori immagine.",
    );
    assert(
      Math.abs((c.width * a.width) / (c.height * a.height) - 1.6) < 0.001,
      "Il ritaglio deve essere 16:10.",
    );
    if (entry.file) {
      assert(
        /^art\/thumbs\/[a-f0-9]{64}\.webp$/u.test(entry.file),
        "Percorso miniatura non valido.",
      );
      if (!files.has(entry.file))
        assert(
          (await stat(resolve(root, "public", entry.file))).isFile(),
          "Miniatura mancante.",
        );
    } else {
      const centered =
        Math.abs(c.x - (1 - c.width) / 2) < 0.000001 &&
        Math.abs(c.y - (1 - c.height) / 2) < 0.000001 &&
        Math.abs(c.width - Math.min(1, (1.6 * a.height) / a.width)) < 0.000001;
      assert(centered, "Esporta il file del ritaglio modificato.");
    }
  }
  return files;
}
if (
  process.argv[1] &&
  import.meta.url === new URL(`file://${resolve(process.argv[1])}`).href
) {
  assert(
    process.argv[2],
    "Uso: npm run media:import -- /percorso/dettati-miniature.json",
  );
  const bundle = JSON.parse(await readFile(process.argv[2], "utf8"));
  const files = await validateBundle(bundle);
  // Mutate only after every file and binding has passed validation.
  for (const [file, { bytes }] of files) {
    await mkdir(dirname(resolve("public", file)), { recursive: true });
    await writeFile(resolve("public", file), bytes);
  }
  await writeFile(
    "src/content/art.json",
    JSON.stringify(bundle.art, null, 2) + "\n",
  );
  await writeFile(
    "src/content/thumbnails.json",
    JSON.stringify(bundle.thumbnails, null, 2) + "\n",
  );
  console.log(
    `Importate ${files.size} immagini. Esegui test e build prima di pubblicare.`,
  );
}
