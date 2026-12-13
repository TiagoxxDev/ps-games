/* Gera js/data.js a partir das listas oficiais da Wikipedia (PS4/PS5)
   + casamento de nomes com a lista de apps da Steam (para capas).
   Uso:  node tools/build-games.mjs   (dentro da pasta playstation-site) */

import { readFile, writeFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import path from "node:path";

const ROOT = process.cwd();
const UA = { "User-Agent": "PSGamesSite/1.0 (projeto de estudo)" };

const PAGES = [
  ["PS5", "List of PlayStation 5 games"],
  ["PS4", "List of PlayStation 4 games (A–L)"],
  ["PS4", "List of PlayStation 4 games (M–Z)"],
];

const GENRE_MAP = [
  [/action.?adventure/i, "Ação e Aventura"],
  [/action/i, "Ação"],
  [/adventure/i, "Aventura"],
  [/role.?playing|\brpg\b/i, "RPG"],
  [/platform/i, "Plataforma"],
  [/racing/i, "Corrida"],
  [/fighting/i, "Luta"],
  [/shooter/i, "Tiro"],
  [/survival horror|horror/i, "Terror"],
  [/sports/i, "Esporte"],
  [/simulation/i, "Simulação"],
  [/strategy/i, "Estratégia"],
  [/puzzle/i, "Puzzle"],
  [/music|rhythm/i, "Música"],
];

const PALETTES = [
  ["#7c2d12", "#1e3a8a"], ["#b91c1c", "#1d4ed8"], ["#0284c7", "#7c3aed"], ["#c2410c", "#0f766e"],
  ["#3f3f46", "#1e40af"], ["#0e7490", "#4c1d95"], ["#ca8a04", "#7c3aed"], ["#166534", "#3f3f46"],
  ["#991b1b", "#1f2937"], ["#1e3a8a", "#0f172a"], ["#be123c", "#0369a1"], ["#4338ca", "#0f766e"],
  ["#7e22ce", "#be123c"], ["#a16207", "#1f2937"], ["#4b5563", "#7f1d1d"], ["#9a3412", "#1e293b"],
  ["#365314", "#44403c"], ["#b91c1c", "#111827"], ["#92400e", "#1f2937"], ["#7f1d1d", "#1e3a8a"],
  ["#0e7490", "#334155"], ["#0369a1", "#be123c"], ["#475569", "#7c3aed"], ["#166534", "#1c1917"],
  ["#f59e0b", "#1d4ed8"], ["#7f1d1d", "#0f172a"], ["#0f766e", "#7c3aed"], ["#b45309", "#0f766e"],
  ["#4c1d95", "#0e7490"], ["#7f1d1d", "#1f2937"],
];

const decode = (s) =>
  s
    .replace(/<sup[\s\S]*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/\s+/g, " ")
    .trim();

const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "and")
    .replace(/[™®©]/g, "")
    .replace(/\((video game|game|\d{4})\)/gi, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const hash = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const slug = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);

async function fetchText(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.text();
}

/* 1) Wikipedia: títulos, gênero, dev, ano, plataforma */
const rows = [];
for (const [platform, page] of PAGES) {
  process.stdout.write(`Baixando ${page}... `);
  const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2`;
  const j = JSON.parse(await fetchText(url));
  const html = j.parse.text;
  const chunks = html.split(/<tr\b/).slice(1);
  let added = 0;
  for (const row of chunks) {
    let tag = null;
    let titleRaw = null;

    const linkM = row.match(/<t([hd])[^>]*>\s*<i>\s*<a[^>]*title="([^"]+)"/);
    if (linkM) {
      tag = linkM[1];
      titleRaw = decode(linkM[2]);
    } else {
      // títulos sem link (ex.: PS5) ficam em <th scope="row"><i>...</i></th>
      const cellM = row.match(/<t([hd])[^>]*scope="row"[^>]*>([\s\S]*?)<\/t\1>/);
      if (cellM) {
        tag = cellM[1];
        const italM = cellM[2].match(/<i>([\s\S]*?)<\/i>/);
        titleRaw = italM ? decode(italM[1]) : decode(cellM[2]);
      }
    }
    if (!titleRaw) continue;

    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => decode(x[1]));
    const off = tag === "d" ? 1 : 0;
    const genreRaw = cells[off] ? cells[off].split(/[,/;]/)[0].trim() : "";
    const dev = cells[off + 1] ? cells[off + 1].split(/\[/)[0].trim() : "";
    const ym = row.match(/data-sort-value="(\d{4})-\d{2}-\d{2}/);
    const title = titleRaw.replace(/\s*\((?:video game|game|\d{4})\)\s*$/i, "").trim();
    if (!title) continue;
    if (/^\.mw-|mw-parser-output|data-mw|background-color/i.test(title)) continue;
    rows.push({ title, genreRaw, dev, year: ym ? +ym[1] : null, platform });
    added++;
  }
  console.log(`${added} linhas`);
}

/* 2) Funde duplicados e junta plataformas */
const byNorm = new Map();
for (const r of rows) {
  const k = norm(r.title);
  if (!k) continue;
  let e = byNorm.get(k);
  if (!e) {
    e = { title: r.title, genres: new Set(), platforms: new Set(), dev: r.dev || "", year: r.year };
    byNorm.set(k, e);
  }
  e.platforms.add(r.platform);
  if (r.year && (!e.year || r.year < e.year)) e.year = r.year;
  for (const [re, pt] of GENRE_MAP) {
    if (re.test(r.genreRaw)) { e.genres.add(pt); break; }
  }
  if (!e.dev && r.dev) e.dev = r.dev;
}
console.log(`Títulos únicos: ${byNorm.size}`);

/* 3) Lista de apps da Steam (nome -> appid) para capas */
const steamMap = new Map();
try {
  process.stdout.write("Baixando lista de apps da Steam... ");
  const j = JSON.parse(
    await fetchText("https://raw.githubusercontent.com/dgibbs64/SteamCMD-AppID-List/main/steamcmd_appid.json")
  );
  const apps = j.applist.apps;
  for (const a of apps) {
    if (!a.name) continue;
    const k = norm(a.name);
    if (k && !steamMap.has(k)) steamMap.set(k, a.appid);
  }
  console.log(`${apps.length} apps`);
} catch (e) {
  console.warn("falhou:", e.message, "(seguindo sem capas automáticas)");
}

/* 4) Curados (fonte preservada em js/curated.js) */
const curatedSrc = await readFile(path.join(ROOT, "js", "curated.js"), "utf8");
const sandbox = { window: {} };
runInNewContext(curatedSrc, sandbox);
const curated = sandbox.window.CURATED;
if (!Array.isArray(curated)) throw new Error("curated.js inválido");
const curatedKeys = new Set(curated.map((g) => norm(g.title)));

/* 5) Monta os jogos em massa */
const bulk = [];
let matched = 0;
for (const [k, e] of byNorm) {
  if (curatedKeys.has(k)) continue;
  const appid = steamMap.get(k) || null;
  if (appid) matched++;
  bulk.push({
    id: "b-" + (appid ? "a" + appid : slug(e.title) + "-" + (hash(e.title) % 9999)),
    title: e.title,
    year: e.year || null,
    dev: e.dev || "",
    genres: [...e.genres].slice(0, 2),
    platforms: [...e.platforms].sort(),
    rating: null,
    appid,
    colors: PALETTES[hash(e.title) % PALETTES.length],
    featured: false,
    plus: false,
    desc: "",
  });
}

bulk.sort(
  (a, b) => (!!b.appid) - (!!a.appid) || (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title)
);

/* Retrocompatibilidade: todo jogo de PS4 roda no PS5 (esmagadora maioria). */
const all = [...curated, ...bulk].map((g) => {
  const p = new Set(g.platforms || []);
  const nativePS5 = p.has("PS5");
  if (p.has("PS4")) p.add("PS5");
  const platforms = ["PS5", "PS4"].filter((x) => p.has(x));
  return { ...g, platforms, bc: !nativePS5 && p.has("PS4") };
});
const totalPS5 = all.filter((g) => g.platforms.includes("PS5")).length;
console.log(
  `Curados: ${curated.length} | Massa: ${bulk.length} | Com capa: ${matched} | TOTAL: ${all.length} | PS5: ${totalPS5}`
);

await writeFile(
  path.join(ROOT, "js", "data.js"),
  "/* Gerado por tools/build-games.mjs — não editar à mão. */\nwindow.GAMES = " + JSON.stringify(all) + ";\n",
  "utf8"
);
console.log("js/data.js gerado.");
