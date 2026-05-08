import "server-only";
import * as cheerio from "cheerio";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PlayerStats } from "@/lib/types";

const PLAYER_PAGE_URL = "https://ts-league.com/team/satta/playerdeta.php";
const USER_AGENT =
  "SattaNixons-TeamSite/0.1 (+contact: organizer@example.com) Mozilla/5.0";

/**
 * スカイツリーグの選手データページから一覧を取得し、Supabase に upsert する。
 * Vercel Cron から日次で呼ばれることを想定(レート制限のため1日1回)。
 *
 * 注: ts-league.com の HTML 構造は実物確認後にセレクタ・列番号の微調整が必要。
 *     `extractFromTable` 内のヒューリスティックを必要に応じて差し替える。
 */
export async function syncPlayers() {
  const html = await fetchHtml(PLAYER_PAGE_URL);
  const parsed = parsePlayers(html);

  const supabase = getSupabaseAdminClient();
  let upserted = 0;
  for (const p of parsed) {
    const { error } = await supabase.from("players").upsert(
      {
        external_id: p.external_id,
        name: p.name,
        positions: p.positions,
        is_pitcher_limited: p.is_pitcher_limited,
        stats_json: p.stats as unknown as object,
        source_url: PLAYER_PAGE_URL,
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "name" }
    );
    if (!error) upserted += 1;
  }

  return {
    url: PLAYER_PAGE_URL,
    fetched: parsed.length,
    upserted,
    sample: parsed.slice(0, 3),
  };
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "ja,en;q=0.5" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Fetch failed: ${res.status} ${res.statusText}`);
  }
  return await res.text();
}

type ParsedPlayer = {
  external_id: string | null;
  name: string;
  positions: string[];
  is_pitcher_limited: boolean;
  stats: PlayerStats;
};

/**
 * HTML から選手レコードを抽出する。
 * 公式ページの HTML 構造を確認後、セレクタやインデックスを微調整する。
 */
function parsePlayers(html: string): ParsedPlayer[] {
  const $ = cheerio.load(html);

  // 候補: id/class が付いていれば優先。なければ最大の <table> をプレイヤー一覧と見なす。
  let $rows = $(".player-list tr, #playerlist tr, table.player tr");
  if ($rows.length === 0) {
    const tables = $("table").toArray();
    if (tables.length === 0) return [];
    const biggest = tables.reduce(
      (acc, t) => {
        const c = $(t).find("tr").length;
        return c > acc.count ? { el: t, count: c } : acc;
      },
      { el: tables[0], count: 0 }
    );
    $rows = $(biggest.el).find("tr");
  }

  const players: ParsedPlayer[] = [];
  $rows.each((_, tr) => {
    const cells = $(tr)
      .find("td")
      .toArray()
      .map((td) => $(td).text().trim());
    if (cells.length < 2) return; // ヘッダ等

    // ヒューリスティック: 1列目がID(数字)、2列目が名前 …というパターンを優先
    const [maybeId, maybeName, ...rest] = cells;
    const isNumericId = /^\d+$/.test(maybeId);
    const external_id = isNumericId ? maybeId : null;
    const name = isNumericId ? maybeName : maybeId;
    if (!name || name.length > 30) return;

    // ポジションを推定: P/C/1B/2B/3B/SS/LF/CF/RF/DH/外野/内野/投手/捕手 が含まれるセル
    const positions = rest
      .filter((s) => /\b(P|C|1B|2B|3B|SS|LF|CF|RF|DH|投手|捕手|内野|外野)\b/.test(s))
      .flatMap((s) => s.split(/[\s,、・/]+/).filter(Boolean))
      .slice(0, 5);

    // 打率/出塁率/本塁打/打点 等は数値セルから推定
    const numerics = rest
      .map((s) => Number(s.replace(/[^\d.]/g, "")))
      .filter((n) => !Number.isNaN(n) && Number.isFinite(n));

    // 打率は通常 0.000〜0.999 の小数値 → 1.0未満で 0 でない最初の値
    const avg = numerics.find((n) => n > 0 && n < 1);
    // 本塁打は 0〜100 の整数で打率以外の最大候補(雑な推定)
    const hr = numerics.filter((n) => Number.isInteger(n) && n >= 0 && n < 100)[0];

    const stats: PlayerStats = {
      avg,
      hr,
      raw: { cells },
    };

    players.push({
      external_id,
      name,
      positions,
      is_pitcher_limited: false, // 自動推定不可。幹事が後から手動で is_pitcher_limited をフラグ立てる。
      stats,
    });
  });

  return dedupeByName(players);
}

function dedupeByName(list: ParsedPlayer[]): ParsedPlayer[] {
  const map = new Map<string, ParsedPlayer>();
  for (const p of list) {
    if (!map.has(p.name)) map.set(p.name, p);
  }
  return [...map.values()];
}
