/* Amostra: valida se o appid casado corresponde mesmo ao jogo (nome Steam vs nome do catalogo). */
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const src = await readFile("js/data.js", "utf8");
const sandbox = { window: {} };
runInNewContext(src, sandbox);
const games = sandbox.window.GAMES;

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

const withAppid = games.filter((g) => g.appid);
const step = Math.max(1, Math.floor(withAppid.length / 40));
const sample = withAppid.filter((_, i) => i % step === 0).slice(0, 40);

const bad = [];
let ok = 0;
for (const g of sample) {
  try {
    const r = await fetch(
      `https://store.steampowered.com/api/appdetails?appids=${g.appid}&filters=basic&cc=us&l=english`
    );
    const j = await r.json();
    const d = j[g.appid]?.data;
    const name = d?.name || "";
    const s = name ? sim(g.title, name) : 0;
    if (d && s >= 0.6) ok++;
    else bad.push({ title: g.title, appid: g.appid, steam: name, type: d?.type, sim: +s.toFixed(2) });
  } catch (e) {
    bad.push({ title: g.title, appid: g.appid, error: e.message });
  }
  await new Promise((r) => setTimeout(r, 200));
}
console.log(`amostra=${sample.length} ok=${ok} suspeitos=${bad.length}`);
console.table(bad);
