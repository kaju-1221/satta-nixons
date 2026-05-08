import "server-only";

const TS_BASE = "https://ts-league.com";
const TS_UA = "Mozilla/5.0 (compatible; SattaNixons/1.0)";

export type BattingScore = {
  name: string;
  number: string;
  profile_url: string | null;
  qualified: boolean;
  isoP: number | null;
  ops: number | null;
  isoD: number | null;
  avg: number | null;
  slg: number | null;
  obp: number | null;
  games: number;
  pa: number;
  ab: number;
  runs: number;
  hits: number;
  doubles: number;
  triples: number;
  hr: number;
  rbi: number;
  sb: number;
  cs: number;
  sac: number;
  sf: number;
  bb: number;
  hbp: number;
  so: number;
  gdp: number;
  errors: number;
  gtm: number; // 美技
};

export type PitchingScore = {
  name: string;
  number: string;
  qualified: boolean;
  era: number | null;
  whip: number | null;
  games: number;
  wins: number;
  losses: number;
  saves: number;
  ip: number;
  hits_allowed: number;
  runs_allowed: number;
  er: number;
  hr_allowed: number;
  bb_allowed: number;
  hbp_allowed: number;
  so: number;
};

const stripTags = (s: string) =>
  s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();

const parseFloat0 = (s: string): number | null => {
  const m = s.match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
};
const parseAvg = (s: string): number | null => {
  // ".400" / "0.400" / "1.000" など
  const m = s.match(/-?\d?\.\d+/);
  return m ? parseFloat(m[0]) : null;
};
const parseInt0 = (s: string): number => {
  const n = parseInt(stripTags(s), 10);
  return Number.isFinite(n) ? n : 0;
};

/** 投球回 "6(1)" → 6 + 1/3 = 6.33 形式に変換 */
const parseIp = (s: string): number => {
  const t = stripTags(s);
  const m = t.match(/(\d+)(?:\((\d)\))?/);
  if (!m) return 0;
  const whole = parseInt(m[1], 10);
  const frac = m[2] ? parseInt(m[2], 10) : 0;
  return whole + frac / 3;
};

function parseNameAndNumber(cell: string): { name: string; number: string } {
  // "<a>妻鳥(33)</a><span class="ft_bld ft_red">[投制]</span>...view..." 形式
  // 最初の "<a>...</a>" のテキストから名前と番号を取る
  const aMatch = cell.match(/<a[^>]*>([^<]+)<\/a>/);
  const linkText = aMatch ? aMatch[1] : stripTags(cell);
  const m = linkText.match(/^(.+?)\((\d+|\d{2,3})\)/);
  if (m) return { name: m[1].trim(), number: m[2] };
  return { name: stripTags(cell).split(/\s+/)[0] || "", number: "" };
}

function parseRow(rowHtml: string): string[] {
  const cells: string[] = [];
  const re = /<td[^>]*>([\s\S]*?)<\/td>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rowHtml)) !== null) cells.push(m[1]);
  return cells;
}

function extractProfileUrl(cell: string): string | null {
  const m = cell.match(/href="(\/team\/satta\/member\/id[^"]+)"/);
  return m ? "https://ts-league.com" + m[1] : null;
}

/** scoreof.php から打者成績テーブルを2つ(規定到達/未満) パースする */
export async function fetchScoreof(): Promise<{
  batters: BattingScore[];
  pitchers: PitchingScore[];
}> {
  const html = await fetch(`${TS_BASE}/team/satta/scoreof.php`, {
    headers: { "User-Agent": TS_UA },
  }).then((r) => r.text());

  // 「打者成績一覧」セクション以降の tbody を選手データとして取得
  // (head の tbody はメニュー等の小さい表のため除外)
  const batterSection = html.split("打者成績一覧")[1] ?? "";
  const pitcherSplit = batterSection.split("投手成績一覧");
  const batterPart = pitcherSplit[0];
  const tbodies = [...batterPart.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(
    (m) => m[1]
  );

  const batters: BattingScore[] = [];

  // 打者: 1st (規定到達), 2nd (規定未満) — チーム集計の tbody はスキップ
  for (let idx = 0; idx < Math.min(2, tbodies.length); idx++) {
    const tbody = tbodies[idx];
    const rows = [...tbody.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(
      (m) => m[1]
    );
    for (const rowHtml of rows) {
      const cells = parseRow(rowHtml);
      if (cells.length < 28) continue;
      const np = parseNameAndNumber(cells[1]);
      if (!np.name) continue;
      batters.push({
        name: np.name,
        number: np.number,
        profile_url: extractProfileUrl(cells[1]),
        qualified: idx === 0,
        isoP: parseFloat0(stripTags(cells[3])),
        ops: parseFloat0(stripTags(cells[4])),
        isoD: parseFloat0(stripTags(cells[5])),
        avg: parseAvg(stripTags(cells[6])),
        slg: parseAvg(stripTags(cells[7])),
        obp: parseAvg(stripTags(cells[8])),
        games: parseInt0(cells[9]),
        pa: parseInt0(cells[10]),
        ab: parseInt0(cells[11]),
        runs: parseInt0(cells[12]),
        hits: parseInt0(cells[13]),
        doubles: parseInt0(cells[14]),
        triples: parseInt0(cells[15]),
        hr: parseInt0(cells[16]),
        rbi: parseInt0(cells[17]),
        sb: parseInt0(cells[18]),
        cs: parseInt0(cells[19]),
        sac: parseInt0(cells[20]),
        sf: parseInt0(cells[21]),
        bb: parseInt0(cells[22]),
        hbp: parseInt0(cells[23]),
        so: parseInt0(cells[24]),
        gdp: parseInt0(cells[25]),
        errors: parseInt0(cells[26]),
        gtm: parseInt0(cells[27]),
      });
    }
  }

  // 投手成績テーブル: 投手成績一覧の見出し以降の tbody
  const pitcherSection = pitcherSplit[1] ?? "";
  const pitcherTbodies = [
    ...pitcherSection.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g),
  ].map((m) => m[1]);

  const pitchers: PitchingScore[] = [];
  for (let idx = 0; idx < Math.min(2, pitcherTbodies.length); idx++) {
    const tbody = pitcherTbodies[idx];
    const rows = [...tbody.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(
      (m) => m[1]
    );
    for (const rowHtml of rows) {
      const cells = parseRow(rowHtml);
      if (cells.length < 24) continue;
      const np = parseNameAndNumber(cells[1]);
      if (!np.name) continue;
      // 列順: 0写真/1名前/2経験/3K/BB/4DIPS/5WHIP/6防御率/7試合/8投球回/9完投勝利/10無四球完投/
      //       11完全試合/12勝利/13敗北/14セーブ/15被安打/16被本塁打/17奪三振/
      //       18与四球/19与死球/20暴投/21ボーク/22失点/23自責点
      pitchers.push({
        name: np.name,
        number: np.number,
        qualified: idx === 0,
        era: parseFloat0(stripTags(cells[6])),
        whip: parseFloat0(stripTags(cells[5])),
        games: parseInt0(cells[7]),
        // 投球回 "6(1)" → 6 + 1/3 = 6.33 のように換算
        ip: parseIp(stripTags(cells[8])),
        wins: parseInt0(cells[12]),
        losses: parseInt0(cells[13]),
        saves: parseInt0(cells[14]),
        hits_allowed: parseInt0(cells[15]),
        hr_allowed: parseInt0(cells[16]),
        so: parseInt0(cells[17]),
        bb_allowed: parseInt0(cells[18]),
        hbp_allowed: parseInt0(cells[19]),
        runs_allowed: parseInt0(cells[22]),
        er: parseInt0(cells[23]),
      });
    }
  }

  return { batters, pitchers };
}
