import "server-only";

const TS_BASE = "https://ts-league.com";
const TS_UA = "Mozilla/5.0 (compatible; SattaNixons/1.0)";

export type StandingRow = {
  rank: number;
  team: string;
  isOurs: boolean;
  wins: number;
  losses: number;
  draws: number;
  points: number;
};

export type StandingsResult = {
  league_name: string;
  rows: StandingRow[];
};

const stripTags = (s: string) =>
  s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();

/**
 * Satta Nixons が所属するリーグの順位表を取得する。
 * /team/satta/index.php の「チーム順位表」セクション。
 */
export async function fetchStandings(): Promise<StandingsResult | null> {
  const html = await fetch(`${TS_BASE}/team/satta/index.php`, {
    headers: { "User-Agent": TS_UA },
  }).then((r) => r.text());

  // 「チーム順位表 <span class="ft_satellite">MIYABI D2 A</span></h3><table ...>...</table>」
  const sectionMatch = html.match(
    /チーム順位表\s*<span[^>]*>([^<]+)<\/span>\s*<\/h3>\s*<table[^>]*>([\s\S]*?)<\/table>/
  );
  if (!sectionMatch) return null;

  const league_name = sectionMatch[1].trim();
  const tableHtml = sectionMatch[2];

  const rowMatches = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(
    (m) => m[1]
  );

  const rows: StandingRow[] = [];
  let rank = 0;
  for (const rowHtml of rowMatches) {
    // ヘッダ行(<th>) はスキップ
    if (rowHtml.includes("<th")) continue;
    const cells = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(
      (m) => m[1]
    );
    if (cells.length < 6) continue;

    rank += 1;
    // cells[0] = 順位アイコン img
    // cells[1] = チーム名 (Satta Nixons は <span class="dgm2">Satta Nixons</span>)
    const team = stripTags(cells[1]);
    const isOurs = team.includes("Satta Nixons") || team.includes("Satta");
    const wins = parseInt(stripTags(cells[2]), 10) || 0;
    const losses = parseInt(stripTags(cells[3]), 10) || 0;
    const draws = parseInt(stripTags(cells[4]), 10) || 0;
    const points = parseInt(stripTags(cells[5]), 10) || 0;
    rows.push({ rank, team, isOurs, wins, losses, draws, points });
  }
  return { league_name, rows };
}
