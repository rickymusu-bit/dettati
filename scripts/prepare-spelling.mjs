import { mkdir, readFile, copyFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const packages = {
  "en-GB": "dictionary-en-gb",
  "fr-FR": "dictionary-fr",
  "es-ES": "dictionary-es",
  "de-DE": "dictionary-de",
};
const notices = [
  "Dizionari Hunspell non modificati. I file .aff e .dic pubblicati sono anche il sorgente dei dati.\n",
];
for (const [locale, name] of Object.entries(packages)) {
  const root = resolve("node_modules", name);
  const metadata = JSON.parse(
    await readFile(resolve(root, "package.json"), "utf8"),
  );
  const destination = resolve("public/vendor/spelling", locale);
  await mkdir(destination, { recursive: true });
  for (const file of ["index.aff", "index.dic", "license", "readme.md"])
    await copyFile(resolve(root, file), resolve(destination, file));
  notices.push(
    `${locale}: ${name}@${metadata.version}\nLicenza: ${metadata.license}\nFile e licenza: ${locale}/\nTesto integrale: ${{ "fr-FR": "../MPL-2.0.txt", "es-ES": "../MPL-1.1.txt", "de-DE": "../GPL-2.0.txt" }[locale] ?? "license"}\nSorgente della distribuzione: https://registry.npmjs.org/${name}/-/${name}-${metadata.version}.tgz\n`,
  );
}
notices.push(
  "nspell: MIT. Licenza: nspell-license.txt. Sorgente: https://registry.npmjs.org/nspell/-/nspell-2.1.5.tgz\n",
);
await writeFile(
  resolve("public/vendor/spelling/NOTICE.txt"),
  notices.join("\n"),
);

for (const file of ["GPL-2.0.txt", "MPL-1.1.txt", "MPL-2.0.txt"])
  await copyFile(
    resolve("licenses/spelling", file),
    resolve("public/vendor/spelling", file),
  );
await copyFile(
  resolve("node_modules/nspell/license"),
  resolve("public/vendor/spelling/nspell-license.txt"),
);
