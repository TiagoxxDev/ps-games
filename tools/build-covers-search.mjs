/* Terceira passada de capas: busca na Wikipédia por título aproximado.
   Para jogos que continuaram sem capa após tools/build-covers.mjs.
   Uso: node tools/build-covers-search.mjs */

import { readFile, writeFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { "User-Agent": "PSGamesCatalog/1.0 (https://github.com/psgames; contato: tm403@users.noreply.github.com)" };

const norm = (s) =>
  String(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[™®©]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const tokens = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 1));
const sim = (a, b) => {
  const A = tokens(a), B = tokens(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  return inter / Math.max(1, Math.min(A.size, B.size));
};

const load = async (file, global) => {
  try {
    const sandbox = { window: {} };
    runInNewContext(await readFile(file, "utf8"), sandbox);
    return sandbox.window[global] || {};
  } catch {
    return {};
  }
};

const sandbox = { window: {} };
runInNewContext(await readFile("js/data.js", "utf8"), sandbox);
const games = sandbox.window.GAMES;
const curatedCovers = await load("js/covers.js", "COVERS");
const appidExtra = await load("js/appids.js", "APPID_EXTRA");
const coversAuto = await load("js/covers-auto.js", "COVERS_AUTO");

const DESC_BAD = /(film|movie|album|song|novel|book|television|series|character|comic|disambiguation|topics referred)/i;
const DESC_GAME = /(video game|game|jogo)/i;

async function wikiSearch(title) {
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=" +
    encodeURIComponent(title) +
    "&gsrlimit=6&gsrnamespace=0&prop=pageimages|description&piprop=thumbnail&pithumbsize=600&pilicense=any&redirects=1&format=json&formatversion=2";
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(45000) });
    if (r.status === 429) { await delay(9000 * (attempt + 1)); continue; }
    if (!r.ok) return null;
    const j = await r.json();
    const pages = (j.query?.pages || []).slice().sort((a, b) => (a.index || 0) - (b.index || 0));
    let best = null;
    for (const p of pages) {
      if (!p.thumbnail?.source) continue;
      const desc = p.description || "";
      if (desc && DESC_BAD.test(desc)) continue;
      if (desc && !DESC_GAME.test(desc)) continue;
      const score = sim(title, p.title);
      if (score < 0.6) continue;
      if (!best || score > best.score) best = { page: p, score };
    }
    return best?.page || null;
  }
  return null;
}

const targets = games.filter(
  (g) => !g.appid && !appidExtra[g.id] && !curatedCovers[g.id] && !coversAuto[g.id]
);
console.log(`Buscando capas por título aproximado: ${targets.length}`);

const save = () =>
  writeFile(
    "js/covers-auto.js",
    "/* capas descobertas automaticamente (Wikimedia) por tools/build-covers.mjs. */\nwindow.COVERS_AUTO = " + JSON.stringify(coversAuto) + ";\n",
    "utf8"
  );

let ok = 0;
for (let i = 0; i < targets.length; i++) {
  const g = targets[i];
  try {
    const p = await wikiSearch(g.title);
    if (p) {
      coversAuto[g.id] = { cover: p.thumbnail.source, hero: p.thumbnail.source };
      ok++;
    }
  } catch {}
  if (i % 10 === 9) {
    await save();
    console.log(`progresso ${i + 1}/${targets.length} | novas capas ${ok}`);
  }
  await delay(1200);
}

await save();
const remaining = games.filter(
  (g) => !g.appid && !appidExtra[g.id] && !curatedCovers[g.id] && !coversAuto[g.id]
).length;
console.log(`FIM | novas ${ok} | continuam sem capa ${remaining}`);
