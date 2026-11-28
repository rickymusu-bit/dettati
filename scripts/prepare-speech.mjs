import { mkdir, copyFile, writeFile } from "node:fs/promises";
const directory = new URL("../public/vendor/espeak/", import.meta.url);
await mkdir(directory, { recursive: true });
for (const file of ["espeak-ng.js", "espeak-ng.data", "COPYING"]) {
  await copyFile(
    new URL(
      `../node_modules/@echogarden/espeak-ng-emscripten/${file}`,
      import.meta.url,
    ),
    new URL(file, directory),
  );
}
await writeFile(
  new URL("SOURCE.txt", directory),
  "eSpeak NG Emscripten 0.3.5, unmodified distribution, GPL-3.0.\nhttps://github.com/echogarden-project/espeak-ng-emscripten/tree/ea36b43595facf07f1c5dc487b9f0de3340c1b5e\nhttps://github.com/echogarden-project/espeak-ng/tree/fork\nBuild instructions: https://github.com/echogarden-project/espeak-ng-emscripten#how-to-build\nThe standalone speech-worker.js adapter is also GPL-3.0.\n",
);
