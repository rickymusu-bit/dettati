import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { glob, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyRecordings } from "./audio-catalog.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const execute = promisify(execFile);
const recording = /^[a-f0-9]{64}\.(?:mp3|wav)$/u;

/** Data changes keep per-file results; validator, dependency or tool changes invalidate them. */
export async function audioValidationFingerprint() {
  const hash = createHash("sha256");
  hash.update(JSON.stringify([1, process.versions.node, process.platform, process.arch]));
  const inputs = new Set([
    "scripts/audio-catalog.mjs", "scripts/audio-validation-cache.mjs",
    "scripts/check-audio.mjs", "scripts/check-rhythm-review.mjs", "scripts/catalog-entry.ts",
    "package.json", "package-lock.json", "vite.config.ts",
    ".github/workflows/pages.yml", ".github/workflows/generate-audio.yml",
  ]);
  for await (const path of glob(["src/lib/**/*.ts", "shared/**/*.ts", "tsconfig*.json"], { cwd: root }))
    if (!path.endsWith(".test.ts")) inputs.add(path);
  for (const path of [...inputs].sort()) {
    hash.update(path + "\0");
    hash.update(await readFile(resolve(root, path)));
  }
  for (const command of ["ffmpeg", "ffprobe"]) {
    const { stdout } = await execute(command, ["-version"], { timeout: 10000, maxBuffer: 1000000 });
    hash.update(command + "\0" + stdout.split("\n")[0]);
  }
  return hash.digest("hex");
}

export async function verifyCatalogRecordings(directory, files, decodeWav, {
  cacheFile = process.env.AUDIO_VALIDATION_CACHE,
  fingerprint,
  progress,
  report = console.log,
} = {}) {
  if (!cacheFile) return verifyRecordings(directory, files, decodeWav, { progress });
  fingerprint ??= await audioValidationFingerprint();
  let knownValid = new Set();
  try {
    const cache = JSON.parse(await readFile(cacheFile, "utf8"));
    if (cache.version === 1 && cache.fingerprint === fingerprint &&
        Array.isArray(cache.files) && cache.files.every(file => typeof file === "string" && recording.test(file)))
      knownValid = new Set(cache.files);
  } catch { /* Missing or damaged cache is a full check, never an exemption. */ }
  let reused = 0, decoded = 0;
  const verified = await verifyRecordings(directory, files, decodeWav, {
    knownValid, progress, onReuse: () => reused++, onDecode: () => decoded++,
  });
  const passed = [...verified].filter(([, valid]) => valid).map(([file]) => file).sort();
  await mkdir(dirname(cacheFile), { recursive: true });
  const temporary = cacheFile + ".tmp";
  await writeFile(temporary, JSON.stringify({ version: 1, fingerprint, files: passed }));
  await rename(temporary, cacheFile);
  report(`Controllo audio incrementale: ${reused} decodifiche riutilizzate, ${decoded} eseguite; presenza e hash verificati per tutti i ${verified.size} file.`);
  return verified;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  console.log(await audioValidationFingerprint());
