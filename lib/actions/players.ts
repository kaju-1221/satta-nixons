"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { fetchScoreof } from "@/lib/scraper/scoreof";
import { fetchStandings } from "@/lib/scraper/standings";

export async function createPlayer(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  const positions = formData.getAll("position").map((v) => String(v));
  const isPitcherLimited = formData.get("is_pitcher_limited") === "on";
  const isManager = formData.get("is_manager") === "on";

  const supabase = getSupabaseServerClient();
  await supabase.from("players").upsert(
    {
      name,
      positions,
      is_pitcher_limited: isPitcherLimited,
      stats_json: isManager ? { is_manager: true } : {},
    },
    { onConflict: "name" }
  );
  revalidatePath("/players");
  revalidatePath("/schedule", "layout");
}

export async function updatePlayer(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) return;

  const positions = formData.getAll("position").map((v) => String(v));
  const isPitcherLimited = formData.get("is_pitcher_limited") === "on";
  const number = String(formData.get("number") ?? "").trim();
  const experience = String(formData.get("experience") ?? "").trim();
  const profile_text = String(formData.get("profile_text") ?? "").trim();
  const is_manager = formData.get("is_manager") === "on";

  const supabase = getSupabaseServerClient();
  const { data: existing } = await supabase
    .from("players")
    .select("stats_json")
    .eq("id", id)
    .maybeSingle();
  const existingStats =
    (existing?.stats_json as Record<string, unknown> | null) ?? {};

  await supabase
    .from("players")
    .update({
      name,
      positions,
      is_pitcher_limited: isPitcherLimited,
      stats_json: {
        ...existingStats,
        number,
        experience,
        profile_text: profile_text === "" ? null : profile_text,
        is_manager,
      },
    })
    .eq("id", id);

  revalidatePath("/players");
  redirect("/players");
}

export async function deletePlayer(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = getSupabaseServerClient();
  await supabase.from("players").delete().eq("id", id);
  revalidatePath("/players");
}

export async function togglePitcherLimited(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const next = formData.get("next") === "1";
  if (!id) return;
  const supabase = getSupabaseServerClient();
  await supabase.from("players").update({ is_pitcher_limited: next }).eq("id", id);
  revalidatePath("/players");
}

/**
 * https://ts-league.com/team/satta/playerdeta.php からスクレイピングして、
 * 顔写真・背番号・経歴・紹介文・守備エリア・投手制限フラグ をDBに反映する。
 */
const TS_BASE = "https://ts-league.com";
const TS_UA = "Mozilla/5.0 (compatible; SattaNixons/1.0)";
const FIELD_MAP: Record<string, string> = {
  投: "P", 捕: "C", 一: "1B", 二: "2B", 三: "3B",
  遊: "SS", 左: "LF", 中: "CF", 右: "RF",
};
const ROSTER_RE =
  /<a href="(\/team\/satta\/member\/id[^"]+)"><img src="([^"]+)"[^>]*><\/a><\/p><\/td><\/tr>\s*<\/table><div class="memberBxInr"><p class="date"><span class="ft_16 ft_bld">([^<]+)<\/span><br \/>\s*<span class="[^"]+">([^<]+)<\/span>([\s\S]*?)<\/p><p class="num">([^<]+)<\/p>/g;

type ScrapedPlayer = {
  profile_url: string;
  photo_url: string | null;
  name: string;
  experience: string;
  number: string;
  is_pitcher_limited: boolean;
  positions: string[];
  profile_text: string | null;
  batting: BattingStats;
};

type BattingStats = {
  avg: number | null;
  hr: number | null;
  rbi: number | null;
  ab: number | null;
  hits: number | null;
  bb: number | null;
  sb: number | null;
};

function parseBattingStats(html: string): BattingStats {
  // 「2026年シーズン打撃成績」または「昨シーズン打撃成績」優先
  const m =
    html.match(
      /<div class="pro_scr"><h4>[^<]*打撃成績<\/h4><p>([\s\S]*?)<\/p>/
    ) ||
    html.match(
      /<div class="pro_scr2"><h4>[^<]*打撃成績<\/h4><p>([\s\S]*?)<\/p>/
    );
  const empty: BattingStats = {
    avg: null,
    hr: null,
    rbi: null,
    ab: null,
    hits: null,
    bb: null,
    sb: null,
  };
  if (!m) return empty;
  const text = m[1].replace(/<[^>]+>/g, " ");
  const num = (re: RegExp) => {
    const x = text.match(re);
    return x ? Number(x[1]) : null;
  };
  return {
    avg: num(/打率\.?(\d+(?:\.\d+)?)/) !== null
      ? Number((num(/打率\.?(\d+(?:\.\d+)?)/) as number) / 1000) || null
      : null,
    hr: num(/本塁打\s*(\d+)/),
    rbi: num(/打点\s*(\d+)/),
    ab: num(/(\d+)\s*打数/),
    hits: num(/(\d+)\s*安打/),
    bb: num(/(\d+)\s*四死球/),
    sb: num(/(\d+)\s*盗塁/),
  };
}

async function fetchProfilePage(url: string): Promise<{
  profile_text: string | null;
  positions: string[];
  is_pitcher_limited: boolean | null;
  batting: BattingStats;
}> {
  const empty: {
    profile_text: string | null;
    positions: string[];
    is_pitcher_limited: boolean | null;
    batting: BattingStats;
  } = {
    profile_text: null,
    positions: [],
    is_pitcher_limited: null,
    batting: {
      avg: null,
      hr: null,
      rbi: null,
      ab: null,
      hits: null,
      bb: null,
      sb: null,
    },
  };
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": TS_UA },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      console.warn(`[fetchProfilePage] HTTP ${r.status} for ${url}`);
      return empty;
    }
    const html = await r.text();

    // === 紹介文: <h2>選手プロフィール</h2><div class="pro_wrap"><p>...</p></div>
    const pm = html.match(
      /<h2[^>]*>選手プロフィール<\/h2>\s*<div[^>]*class="pro_wrap"[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/
    );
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

    // === 守備エリア: HTML上「守備エリア：」が複数回出現する(1つ目は空欄、2つ目が実データ)
    //     → 全マッチをスキャンして「実際に位置の文字を含むもの」を採用
    const positions: string[] = [];
    const seen = new Set<string>();
    const famAll = [
      ...html.matchAll(/守備エリア[:：]([\s\S]*?)<\/span>/g),
    ];
    for (const fam of famAll) {
      const text = fam[1].replace(/<[^>]+>/g, " ");
      for (const ch of text) {
        const code = FIELD_MAP[ch];
        if (code && !seen.has(code)) {
          seen.add(code);
          positions.push(code);
        }
      }
    }

    // === 投手制限: <h2>投手制限 / 投手レベル</h2> セクション内の最初のテキスト
    //     「投手制限はありません」 → false / 「(N イニング)投手制限あり」等 → true
    const lm = html.match(
      /<h2[^>]*>投手制限\s*\/\s*投手レベル<\/h2>[\s\S]*?<span[^>]*ft_bld[^>]*>([^<]+)<\/span>/
    );
    let is_pitcher_limited: boolean | null = null;
    if (lm) {
      const t = lm[1];
      if (t.includes("投手制限はありません")) is_pitcher_limited = false;
      else if (t.includes("投手制限")) is_pitcher_limited = true;
    }

    const batting = parseBattingStats(html);
    return { profile_text, positions, is_pitcher_limited, batting };
  } catch (e) {
    console.warn(`[fetchProfilePage] error for ${url}:`, e);
    return empty;
  }
}

/** 規定打席判定: 簡易ルール「打数(AB) >= 5」 */
function isQualified(b: BattingStats): boolean {
  return (b.ab ?? 0) >= 5;
}

function buildStatsJson(
  number: string,
  experience: string,
  profile_text: string | null,
  profile_url: string,
  b: BattingStats
) {
  const ab = b.ab ?? 0;
  const hits = b.hits ?? 0;
  const bb = b.bb ?? 0;
  const hr = b.hr ?? 0;
  const obp = ab + bb > 0 ? (hits + bb) / (ab + bb) : null;
  const slg = ab > 0 ? (hits + 3 * hr) / ab : null;
  const ops = obp !== null && slg !== null ? obp + slg : null;
  return {
    number,
    experience,
    profile_text,
    profile_url,
    avg: b.avg,
    hr: b.hr,
    rbi: b.rbi,
    sb: b.sb,
    hits: b.hits,
    ab: b.ab,
    bb: b.bb,
    obp,
    slg,
    ops,
    qualified: isQualified(b),
  };
}

/**
 * 公式から同期する。Form Action 経由(FormData) でも文字列 mode 指定でも呼べる。
 * - mode='full' (デフォルト): 個別ページも全部取得 (5分)
 * - mode='light': scoreof+standings のみ (Hobby plan の60秒以内)
 */
export async function importFromOfficial(
  arg?: "full" | "light" | FormData
): Promise<void> {
  const mode: "full" | "light" = arg === "light" ? "light" : "full";
  const rosterHtml = await fetch(`${TS_BASE}/team/satta/playerdeta.php`, {
    headers: { "User-Agent": TS_UA },
  }).then((r) => r.text());

  const players: ScrapedPlayer[] = [];
  let m: RegExpExecArray | null;
  while ((m = ROSTER_RE.exec(rosterHtml)) !== null) {
    const isPlaceholder = m[2].includes("pin_no");
    const tail = m[5] ?? "";
    players.push({
      profile_url: TS_BASE + m[1],
      photo_url: isPlaceholder ? null : TS_BASE + m[2],
      name: m[3].trim(),
      experience: m[4].trim(),
      number: m[6].trim(),
      is_pitcher_limited: tail.includes("投手制限"),
      positions: [],
      profile_text: null,
      batting: {
        avg: null,
        hr: null,
        rbi: null,
        ab: null,
        hits: null,
        bb: null,
        sb: null,
      },
    });
  }

  // 既存の player レコードを取得して、取得失敗時は前の値を保つために使う
  const supabaseRead = getSupabaseServerClient();
  const { data: existingPlayers } = await supabaseRead
    .from("players")
    .select("name, positions, stats_json");
  const existingMap = new Map<
    string,
    { positions: string[]; stats_json: Record<string, unknown> }
  >();
  for (const ex of (existingPlayers as { name: string; positions: string[]; stats_json: Record<string, unknown> }[] | null) ?? []) {
    existingMap.set(ex.name, {
      positions: ex.positions ?? [],
      stats_json: ex.stats_json ?? {},
    });
  }

  // light モードでは個別ページ取得をスキップ(既存値を保つ)
  if (mode === "light") {
    for (const p of players) {
      const existing = existingMap.get(p.name);
      p.profile_text =
        (existing?.stats_json.profile_text as string | null) ?? null;
      p.positions = existing?.positions ?? [];
      // is_pitcher_limited はロスター由来の値を使う (既に取得済み)
    }
  } else {
    // full モード: 各個別ページを 逐次 で取得 (ts-league.com は並列リクエストに空レスポンスを返す)
    // 28人 × 約10秒 ≈ 5分 かかる
    for (const p of players) {
      const data = await fetchProfilePage(p.profile_url);
      const existing = existingMap.get(p.name);
      p.profile_text =
        data.profile_text ??
        ((existing?.stats_json.profile_text as string | null) ?? null);
      p.positions =
        data.positions.length > 0
          ? data.positions
          : (existing?.positions ?? []);
      p.batting = data.batting;
      if (data.is_pitcher_limited !== null) {
        p.is_pitcher_limited = data.is_pitcher_limited;
      }
      await new Promise((res) => setTimeout(res, 200));
    }
  }

  // scoreof.php からシーズン成績を取得して name で突き合わせ
  let scoreData: Awaited<ReturnType<typeof fetchScoreof>> = {
    batters: [],
    pitchers: [],
  };
  try {
    scoreData = await fetchScoreof();
  } catch (e) {
    console.warn("[importFromOfficial] scoreof fetch failed", e);
  }

  // scoreof のフルネーム(例: 佐々木きみひこ)をロスター(例: 佐々木) より優先する
  // profile_url で照合
  for (const p of players) {
    const matchedBatter = scoreData.batters.find(
      (b) => b.profile_url === p.profile_url
    );
    if (matchedBatter && matchedBatter.name && matchedBatter.name !== p.name) {
      p.name = matchedBatter.name;
    }
  }

  const batterMap = new Map<string, (typeof scoreData.batters)[number]>();
  for (const b of scoreData.batters) batterMap.set(b.name, b);
  const pitcherMap = new Map<string, (typeof scoreData.pitchers)[number]>();
  for (const p of scoreData.pitchers) pitcherMap.set(p.name, p);

  const supabase = getSupabaseServerClient();
  const rows = players.map((p) => {
    // ロスター上の名前と scoreof の名前は不一致のことがある(例: 「佐々木」 vs 「佐々木きみひこ」)
    // → 完全一致 or プレフィクス一致 で照合
    const batter =
      batterMap.get(p.name) ??
      [...batterMap.entries()].find(
        ([k]) => k.startsWith(p.name) || p.name.startsWith(k)
      )?.[1] ??
      null;
    const pitcher =
      pitcherMap.get(p.name) ??
      [...pitcherMap.entries()].find(
        ([k]) => k.startsWith(p.name) || p.name.startsWith(k)
      )?.[1] ??
      null;

    const stats = {
      number: p.number,
      experience: p.experience,
      profile_text: p.profile_text,
      profile_url: p.profile_url,
      // 打撃成績(scoreof.php 優先、なければ個別ページから)
      avg: batter?.avg ?? p.batting.avg,
      obp: batter?.obp ?? null,
      slg: batter?.slg ?? null,
      ops: batter?.ops ?? null,
      hits: batter?.hits ?? p.batting.hits,
      doubles: batter?.doubles ?? null,
      triples: batter?.triples ?? null,
      hr: batter?.hr ?? p.batting.hr,
      rbi: batter?.rbi ?? p.batting.rbi,
      sb: batter?.sb ?? p.batting.sb,
      runs: batter?.runs ?? null,
      ab: batter?.ab ?? p.batting.ab,
      pa: batter?.pa ?? null,
      bb: batter?.bb ?? p.batting.bb,
      hbp: batter?.hbp ?? null,
      so: batter?.so ?? null,
      games: batter?.games ?? null,
      qualified: batter?.qualified ?? false,
      // 投手成績
      era: pitcher?.era ?? null,
      whip: pitcher?.whip ?? null,
      wins: pitcher?.wins ?? null,
      losses: pitcher?.losses ?? null,
      saves: pitcher?.saves ?? null,
      innings_pitched: pitcher?.ip ?? null,
      pitcher_qualified: pitcher?.qualified ?? false,
      // サイト側で設定したマネージャー区分は公式同期で消さない
      ...(existingMap.get(p.name)?.stats_json.is_manager === true
        ? { is_manager: true }
        : {}),
    };

    return {
      name: p.name,
      photo_url: p.photo_url,
      is_pitcher_limited: p.is_pitcher_limited,
      positions: p.positions ?? [],
      stats_json: stats,
      source_url: `${TS_BASE}/team/satta/playerdeta.php`,
      last_synced_at: new Date().toISOString(),
    };
  });
  const { error } = await supabase
    .from("players")
    .upsert(rows, { onConflict: "name" });
  if (error) throw new Error(`同期に失敗: ${error.message}`);

  // チーム順位表も同期
  try {
    const standings = await fetchStandings();
    if (standings && standings.rows.length > 0) {
      await supabase.from("league_standings").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("league_standings").insert(
        standings.rows.map((r) => ({
          rank: r.rank,
          team: r.team,
          is_ours: r.isOurs,
          wins: r.wins,
          losses: r.losses,
          draws: r.draws,
          points: r.points,
          league_name: standings.league_name,
        }))
      );
    }
  } catch (e) {
    console.warn("[importFromOfficial] standings fetch failed", e);
  }

  revalidatePath("/players");
  revalidatePath("/schedule", "layout");
  revalidatePath("/");
}
