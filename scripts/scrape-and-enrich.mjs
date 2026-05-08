// 公式サイトから選手の顔写真URL+紹介文を一括取得して Supabase に反映するワンショットスクリプト
// 使い方: node scripts/scrape-and-enrich.mjs

import * as fs from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);

// .env.local から SUPABASE_URL/ANON_KEY を読む
const envText = await fs.readFile(path.join(root, ".env.local"), "utf8");
function envOf(name) {
  const m = envText.match(new RegExp(`^${name}=(.*)$`, "m"));
  return m ? m[1].trim() : null;
}
const SUPABASE_URL = envOf("NEXT_PUBLIC_SUPABASE_URL");
const ANON_KEY = envOf("NEXT_PUBLIC_SUPABASE_ANON_KEY");
if (!SUPABASE_URL || !ANON_KEY) {
  console.error("Missing SUPABASE env vars");
  process.exit(1);
}

const BASE = "https://ts-league.com";
const UA = "Mozilla/5.0 (compatible; SattaNixons/1.0)";

// 1. 名簿ページ取得
console.log("Fetching roster...");
const rosterHtml = await fetch(BASE + "/team/satta/playerdeta.php", {
  headers: { "User-Agent": UA },
}).then((r) => r.text());

// 各選手レコード抽出 (img の src は写真とプレースホルダの両方を許容)
//   capture: 1=profile_url, 2=img src, 3=name, 4=experience, 5=tail(投手制限タグ含む可能性), 6=number
const re =
  /<a href="(\/team\/satta\/member\/id[^"]+)"><img src="([^"]+)"[^>]*><\/a><\/p><\/td><\/tr>\s*<\/table><div class="memberBxInr"><p class="date"><span class="ft_16 ft_bld">([^<]+)<\/span><br \/>\s*<span class="[^"]+">([^<]+)<\/span>([\s\S]*?)<\/p><p class="num">([^<]+)<\/p>/g;

const players = [];
let m;
while ((m = re.exec(rosterHtml)) !== null) {
  const src = m[2];
  const isPlaceholder = src.includes("pin_no");
  const tail = m[5] ?? "";
  players.push({
    profile_url: BASE + m[1],
    photo_url: isPlaceholder ? null : BASE + src,
    name: m[3].trim(),
    experience: m[4].trim(),
    number: m[6].trim(),
    is_pitcher_limited: tail.includes("投手制限"),
  });
}
console.log(
  `Found ${players.length} players in roster (with photo: ${players.filter((p) => p.photo_url).length})`
);

// 守備エリア表記 → 9ポジションコード
const FIELD_MAP = {
  投: "P",
  捕: "C",
  一: "1B",
  二: "2B",
  三: "3B",
  遊: "SS",
  左: "LF",
  中: "CF",
  右: "RF",
};

function parseBatting(html) {
  const m =
    html.match(/<div class="pro_scr"><h4>[^<]*打撃成績<\/h4><p>([\s\S]*?)<\/p>/) ||
    html.match(/<div class="pro_scr2"><h4>[^<]*打撃成績<\/h4><p>([\s\S]*?)<\/p>/);
  if (!m) return {};
  const text = m[1].replace(/<[^>]+>/g, " ");
  const num = (re) => {
    const x = text.match(re);
    return x ? Number(x[1]) : null;
  };
  const avgMatch = text.match(/打率\.?(\d+(?:\.\d+)?)/);
  return {
    avg: avgMatch ? Number(avgMatch[1]) / 1000 || null : null,
    hr: num(/本塁打\s*(\d+)/),
    rbi: num(/打点\s*(\d+)/),
    ab: num(/(\d+)\s*打数/),
    hits: num(/(\d+)\s*安打/),
    bb: num(/(\d+)\s*四死球/),
    sb: num(/(\d+)\s*盗塁/),
  };
}

async function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

// 2. 各個別ページから 紹介文 + 守備エリア(positions) を取得 (リトライ付き)
async function getProfileData(url, attempt = 0) {
  const r = await fetch(url, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(15000),
  }).catch((e) => ({ ok: false, status: 0, error: e }));

  if (!r.ok) {
    if (attempt < 2) {
      const wait = 1000 * (attempt + 1);
      console.warn(
        `  retry ${attempt + 1} for ${url} after ${wait}ms (status=${r.status ?? "ERR"})`
      );
      await sleep(wait);
      return getProfileData(url, attempt + 1);
    }
    return { profile_text: null, positions: [] };
  }
  const html = await r.text();

  // 紹介文
  const pm = html.match(/<p class="plfTet">([\s\S]*?)<\/p>/);
  const profile_text = pm
    ? pm[1]
        .replace(/<br\s*\/?>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .trim()
    : null;

  // 守備エリア
  const am = html.match(/<span>守備エリア：([\s\S]*?)<\/span>/);
  const positions = [];
  if (am) {
    // <br>, タグ等を除去
    const text = am[1].replace(/<[^>]+>/g, " ");
    const seen = new Set();
    for (const ch of text) {
      const code = FIELD_MAP[ch];
      if (code && !seen.has(code)) {
        seen.add(code);
        positions.push(code);
      }
    }
  }

  return { profile_text, positions };
}

async function poolMap(items, fn, concurrency = 5, delayMs = 0) {
  const results = new Array(items.length);
  let idx = 0;
  await Promise.all(
    Array(concurrency)
      .fill(0)
      .map(async () => {
        while (idx < items.length) {
          const i = idx++;
          try {
            results[i] = await fn(items[i]);
          } catch (e) {
            console.error(`Error #${i} (${items[i].name}):`, e.message);
            results[i] = null;
          }
          if (delayMs > 0) await sleep(delayMs);
        }
      })
  );
  return results;
}

console.log("Fetching individual profile pages... (concurrency=2, delay=300ms)");
const profileData = await poolMap(
  players,
  (p) => getProfileData(p.profile_url),
  2,
  300
);
const enriched = players.map((p, i) => ({
  ...p,
  profile_text: profileData[i]?.profile_text ?? null,
  positions: profileData[i]?.positions ?? [],
  batting: profileData[i]?.batting ?? {},
}));
const withText = enriched.filter((p) => p.profile_text);
const withPos = enriched.filter((p) => p.positions.length > 0);
console.log(
  `Got ${withText.length}/${enriched.length} profile texts, ${withPos.length}/${enriched.length} positions`
);

// 3. Supabase update (name で一致させて photo_url + stats_json をPATCH)
function buildStatsJson(p) {
  const b = p.batting || {};
  const ab = b.ab ?? 0;
  const hits = b.hits ?? 0;
  const bb = b.bb ?? 0;
  const hr = b.hr ?? 0;
  const obp = ab + bb > 0 ? (hits + bb) / (ab + bb) : null;
  const slg = ab > 0 ? (hits + 3 * hr) / ab : null;
  const ops = obp !== null && slg !== null ? obp + slg : null;
  return {
    number: p.number,
    experience: p.experience,
    profile_text: p.profile_text ?? null,
    profile_url: p.profile_url,
    avg: b.avg ?? null,
    hr: b.hr ?? null,
    rbi: b.rbi ?? null,
    sb: b.sb ?? null,
    hits: b.hits ?? null,
    ab: b.ab ?? null,
    bb: b.bb ?? null,
    obp,
    slg,
    ops,
    qualified: ab >= 5,
  };
}

async function updatePlayer(p) {
  const url = `${SUPABASE_URL}/rest/v1/players?name=eq.${encodeURIComponent(p.name)}`;
  const body = {
    photo_url: p.photo_url,
    is_pitcher_limited: !!p.is_pitcher_limited,
    ...(p.positions && p.positions.length > 0 ? { positions: p.positions } : {}),
    stats_json: buildStatsJson(p),
  };
  const r = await fetch(url, {
    method: "PATCH",
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${ANON_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(body),
  });
  const txt = await r.text();
  let found = 0;
  try {
    const arr = JSON.parse(txt);
    if (Array.isArray(arr)) found = arr.length;
  } catch {}
  return { name: p.name, status: r.status, found, ok: r.ok };
}

console.log("Updating Supabase...");
const updates = await poolMap(enriched, updatePlayer, 5);
const updated = updates.filter((u) => u.ok && u.found > 0).length;
const missing = updates.filter((u) => u.ok && u.found === 0);
console.log(`Updated ${updated}/${updates.length} players`);
if (missing.length > 0) {
  console.log("Names not found in DB:");
  for (const m of missing) console.log(`  - ${m.name}`);
}

// 4. 結果保存
await fs.writeFile(
  path.join(root, "scripts/_enriched-output.json"),
  JSON.stringify(enriched, null, 2)
);
console.log("Wrote scripts/_enriched-output.json");
