// Copia o site estatico (pasta pai) para desktop/site antes do build.
import { cp, rm, mkdir, access } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "..");
const dest = path.join(here, "site");

const entries = ["index.html", "css", "js", "assets"];

await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });

for (const entry of entries) {
  const from = path.join(src, entry);
  try {
    await access(from, constants.R_OK);
  } catch {
    console.error(`faltando: ${from}`);
    process.exit(1);
  }
  await cp(from, path.join(dest, entry), {
    recursive: true,
    filter: (p) => !p.endsWith("logo-preview.html"),
  });
}

console.log(`site copiado para ${dest}`);
