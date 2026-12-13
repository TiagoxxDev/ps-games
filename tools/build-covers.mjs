/* Completa capas de jogos sem imagem.
   Fase 1: Wikipédia em lote (capa do infobox, inclui fair use)
   Fase 2: Steam storesearch (match exato) -> appid + trailer
   Salva em js/covers-auto.js, js/appids.js e js/trailers-extra.js.
   Uso: node tools/build-covers.mjs [limite] */

import { readFile, writeFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const LIMIT = Number(process.argv[2]) || Infinity;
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

const EDITION = /\b(definitive|deluxe|ultimate|complete|enhanced|remastered|remake|edition|gold|standard|digital|bundle|pack|collection)\b/g;
const key = (s) => norm(s).replace(EDITION, " ").replace(/\s+/g, " ").trim();

const tokens = (s) => new Set(key(s).split(" ").filter((w) => w.length > 1));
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
const trailersExtra = await load("js/trailers-extra.js", "TRAILERS_EXTRA");

const save = async () => {
  await writeFile("js/appids.js", "/* appids descobertos automaticamente por tools/build-covers.mjs. */\nwindow.APPID_EXTRA = " + JSON.stringify(appidExtra) + ";\n", "utf8");
  await writeFile("js/covers-auto.js", "/* capas descobertas automaticamente (Wikimedia) por tools/build-covers.mjs. */\nwindow.COVERS_AUTO = " + JSON.stringify(coversAuto) + ";\n", "utf8");
  await writeFile("js/trailers-extra.js", "/* trailers descobertos automaticamente por tools/build-covers.mjs. */\nwindow.TRAILERS_EXTRA = " + JSON.stringify(trailersExtra) + ";\n", "utf8");
};

const BAD = /soundtrack|\bost\b|dlc|season pass|costume|skin|demo|beta|artbook|wallpaper|avatar|theme\b|expansion pass|starter pack|currency|points pack/i;
const DESC_BAD = /(film|movie|album|song|novel|book|television|series|character|comic|disambiguation|topics referred)/i;
const DESC_GAME = /(video game|game|jogo)/i;

/* ---------- Fase 1: Wikipédia em lote ---------- */
function mapRequested(j, requested) {
  const pages = j.query?.pages || [];
  const byTitle = new Map(pages.map((p) => [p.title, p]));
  const normMap = new Map((j.query?.normalized || []).map((n) => [n.from, n.to]));
  const redirMap = new Map((j.query?.redirects || []).map((r) => [r.from, r.to]));
  const out = new Map();
  for (const t of requested) {
    let cur = t;
    cur = normMap.get(cur) || cur;
    cur = redirMap.get(cur) || cur;
    const p = byTitle.get(cur);
    if (p) out.set(t, p);
  }
  return out;
}

async function wikiBatch(titles) {
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&titles=" +
    encodeURIComponent(titles.join("|")) +
    "&prop=pageimages|description&piprop=thumbnail&pithumbsize=600&pilicense=any&redirects=1&format=json&formatversion=2";
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(45000) });
    if (r.status === 429) { await delay(8000 * (attempt + 1)); continue; }
    if (!r.ok) return new Map();
    const j = await r.json();
    return mapRequested(j, titles);
  }
  return new Map();
}

function acceptWikiPage(g, p) {
  if (!p || p.missing || !p.thumbnail?.source) return false;
  const desc = p.description || "";
  if (desc && DESC_BAD.test(desc)) return false;
  if (desc && !DESC_GAME.test(desc)) return false;
  if (!desc && norm(p.title) !== norm(g.title) && !/\(video game\)/i.test(p.title)) return false;
  return true;
}

const allMissing = games.filter(
  (g) => !g.appid && !appidExtra[g.id] && !curatedCovers[g.id] && !coversAuto[g.id]
);
const targets = allMissing.slice(0, LIMIT === Infinity ? allMissing.length : LIMIT);
console.log(`Sem capa: ${allMissing.length} | processando: ${targets.length}`);

let wikiOk = 0;
let round = 0;
let pending = targets.slice();

while (pending.length && round < 2) {
  const chunks = [];
  for (let i = 0; i < pending.length; i += 20) chunks.push(pending.slice(i, i + 20));
  let batchNo = 0;
  for (const chunk of chunks) {
    const titles = chunk.map((g) => (round === 0 ? g.title : `${g.title} (video game)`)).filter((t) => !t.includes("|"));
    const found = await wikiBatch(titles);
    for (const g of chunk) {
      const query = round === 0 ? g.title : `${g.title} (video game)`;
      const p = found.get(query);
      if (acceptWikiPage(g, p)) {
        coversAuto[g.id] = { cover: p.thumbnail.source, hero: p.thumbnail.source };
        wikiOk++;
      }
    }
    batchNo++;
    if (batchNo % 5 === 0) {
      await save();
      console.log(`wiki lote ${batchNo}/${chunks.length} (rodada ${round + 1}) | capas ${wikiOk}`);
    }
    await delay(1100);
  }
  await save();
  pending = targets.filter((g) => !coversAuto[g.id]);
  console.log(`fim da rodada ${round + 1}: ${pending.length} ainda sem capa`);
  round++;
}

/* ---------- Fase 2: Steam (busca exata) ---------- */
async function steamSearch(title) {
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=US`;
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) return null;
  const j = await r.json();
  for (const item of (j.items || []).slice(0, 10)) {
    if (item.type !== "app") continue;
    if (BAD.test(item.name) && !BAD.test(title)) continue;
    if (key(item.name) !== key(title)) continue;
    return { appid: item.id, name: item.name };
  }
  return null;
}

async function steamDetails(appid, title) {
  const r = await fetch(
    `https://store.steampowered.com/api/appdetails?appids=${appid}&filters=basic,movies&cc=us&l=english`,
    { headers: UA, signal: AbortSignal.timeout(30000) }
  );
  if (!r.ok) return null;
  const j = await r.json();
  const d = j[appid]?.data;
  if (!d) return null;
  if (key(d.name || "") !== key(title) && sim(title, d.name || "") < 0.85) return null;
  return d;
}

let steamOk = 0;
const stillMissing = targets.filter((g) => !coversAuto[g.id] && !appidExtra[g.id]);
console.log(`Steam: tentando ${stillMissing.length} restantes`);

let sDone = 0;
for (const g of stillMissing) {
  try {
    const s = await steamSearch(g.title);
    if (s) {
      const d = await steamDetails(s.appid, g.title);
      if (d) {
        appidExtra[g.id] = s.appid;
        const movies = d.movies || [];
        if (movies.length) {
          const m = movies.find((x) => /trailer/i.test(x.name || "")) || movies[0];
          trailersExtra[g.id] = {
            src: `https://cdn.akamai.steamstatic.com/steam/apps/${m.id}/movie480.mp4`,
            poster: m.thumbnail || null,
            name: m.name || "Trailer",
          };
        }
        steamOk++;
      }
      await delay(200);
    }
  } catch {}
  sDone++;
  if (sDone % 25 === 0) {
    await save();
    console.log(`steam ${sDone}/${stillMissing.length} | novos ${steamOk}`);
  }
  await delay(350);
}

await save();
const remaining = games.filter(
  (g) => !g.appid && !appidExtra[g.id] && !curatedCovers[g.id] && !coversAuto[g.id]
).length;
console.log(`FIM | capas wiki ${wikiOk} | steam ${steamOk} | restantes sem capa ${remaining}`);
