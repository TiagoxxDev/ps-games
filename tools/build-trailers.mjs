/* Baixa trailers oficiais (Steam) para todos os jogos com appid.
   Uso: node tools/build-trailers.mjs
   Salva progressivamente em js/trailers.js e pode ser interrompido/retomado. */

import { readFile, writeFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const norm = (s) =>
  String(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[™®©]/g, "")
    .replace(/\b(definitive|deluxe|ultimate|complete|enhanced|remastered|remake|edition|gold|standard|digital|bundle|pack)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const tokens = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 1));
const sim = (a, b) => {
  const A = tokens(a), B = tokens(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  return inter / Math.max(1, Math.min(A.size, B.size));
};

const sandbox = { window: {} };
runInNewContext(await readFile("js/data.js", "utf8"), sandbox);
const games = sandbox.window.GAMES;

let trailers = {};
try {
  const s2 = { window: {} };
  runInNewContext(await readFile("js/trailers.js", "utf8"), s2);
  trailers = s2.window.TRAILERS || {};
} catch {
  trailers = {};
}

const save = async () => {
  const json = JSON.stringify(trailers);
  await writeFile(
    "js/trailers.js",
    "/* Trailers oficiais (Steam). Gerado automaticamente por tools/build-trailers.mjs. */\n" +
      "window.TRAILERS = " + json + ";\n",
    "utf8"
  );
};

const targets = games.filter((g) => g.appid && !trailers[g.id]);
console.log(`Total com appid: ${games.filter((g) => g.appid).length} | ja com trailer: ${Object.keys(trailers).length} | baixar: ${targets.length}`);

const mismatches = [];
let ok = 0, fail = 0, done = 0;

for (const g of targets) {
  let saved = false;
  for (let attempt = 0; attempt < 4 && !saved; attempt++) {
    try {
      const res = await fetch(
        `https://store.steampowered.com/api/appdetails?appids=${g.appid}&filters=basic,movies&cc=us&l=english`,
        { signal: AbortSignal.timeout(30000) }
      );
      if (res.status === 429 || res.status >= 500) {
        await delay(4000 * (attempt + 1));
        continue;
      }
      if (!res.ok) break;
      const j = await res.json();
      const d = j[g.appid]?.data;
      if (!d) break;

      if (sim(g.title, d.name || "") < 0.6) {
        mismatches.push({ id: g.id, title: g.title, appid: g.appid, steam: d.name });
        break;
      }
      const movies = d.movies || [];
      if (!movies.length) { fail++; break; }

      const m = movies.find((x) => /trailer/i.test(x.name || "")) || movies[0];
      trailers[g.id] = {
        src: `https://cdn.akamai.steamstatic.com/steam/apps/${m.id}/movie480.mp4`,
        poster: m.thumbnail || null,
        name: m.name || "Trailer",
      };
      ok++;
      saved = true;
    } catch {
      await delay(2500 * (attempt + 1));
    }
  }
  if (!saved && !mismatches.some((x) => x.id === g.id)) fail++;

  done++;
  if (done % 25 === 0) {
    await save();
    console.log(`progresso ${done}/${targets.length} | trailers ${Object.keys(trailers).length} | ok ${ok} | sem trailer ${fail}`);
  }
  await delay(220);
}

await save();
await writeFile("tools/trailers-mismatch.json", JSON.stringify(mismatches, null, 2), "utf8");
console.log(`FIM | trailers ${Object.keys(trailers).length} | novos ok ${ok} | sem trailer ${fail} | nomes divergentes ${mismatches.length}`);
