import "server-only";
import { env } from "@/lib/env";

const TS_BASE = "https://ts-league.com";
const TS_UA = "Mozilla/5.0 (compatible; SattaNixons/1.0)";

const stripTags = (s: string) =>
  s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

export type Recruitment = {
  game_date: string; // YYYY-MM-DD
  weekday: string; // 日月火水木金土
  start_time: string | null;
  ward: string | null;
  field: string | null;
  posting_team: string | null;
  opponent_team: string | null;
  detail: string;
  status: string;
  is_saturday: boolean;
};

/**
 * /team/satta/schedule.php にログインして「対戦募集掲載済み」テーブルから募集一覧を取得する。
 */
export async function fetchRecruitments(): Promise<Recruitment[]> {
  if (!env.tsLeague.password) {
    throw new Error("TS_LEAGUE_PASSWORD が未設定です");
  }

  // 1. ログイン
  const loginBody = new URLSearchParams({
    userid: env.tsLeague.teamId,
    password: env.tsLeague.password,
    url: env.tsLeague.teamId,
    login2: "ログイン",
  });
  const loginRes = await fetch(`${TS_BASE}/pass/pass_check.php`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": TS_UA,
    },
    body: loginBody.toString(),
    redirect: "manual",
  });

  // PHPSESSID を Set-Cookie から取り出す
  const setCookie = loginRes.headers.get("set-cookie") ?? "";
  const sessionMatch = setCookie.match(/PHPSESSID=([^;]+)/);
  if (!sessionMatch) {
    throw new Error("ログイン失敗: PHPSESSID が取得できませんでした");
  }
  const cookieHeader = `PHPSESSID=${sessionMatch[1]}`;

  // 2. schedule.php を Cookie 付きで取得
  const scheduleHtml = await fetch(`${TS_BASE}/team/satta/schedule.php`, {
    headers: { "User-Agent": TS_UA, Cookie: cookieHeader },
  }).then((r) => r.text());

  // 3. 「対戦募集掲載済み」セクションの table をパース
  // 該当する section の <h2>...対戦募集掲載済み... 以降の最初の <table> を取得
  const sectionMatch = scheduleHtml.match(
    /対戦募集掲載済み[\s\S]*?<table[^>]*>([\s\S]*?)<\/table>/
  );
  if (!sectionMatch) return [];
  const tableHtml = sectionMatch[1];

  const rows = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(
    (m) => m[1]
  );

  const recruitments: Recruitment[] = [];
  for (const rowHtml of rows) {
    const cells = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(
      (m) => m[1]
    );
    if (cells.length < 7) continue;

    // セル[1] = 「2026シーズン<br />2026年04月12日 (日)<br />16: 00 -18: 00」
    const dateCellText = stripTags(cells[1]);
    const dateMatch = dateCellText.match(
      /(\d{4})年(\d{1,2})月(\d{1,2})日\s*\(([日月火水木金土])\)/
    );
    if (!dateMatch) continue;
    const game_date = `${dateMatch[1]}-${String(dateMatch[2]).padStart(2, "0")}-${String(dateMatch[3]).padStart(2, "0")}`;
    const weekday = dateMatch[4];
    const timeMatch = dateCellText.match(/(\d{1,2})\s*[:: ]\s*(\d{2})/);
    const start_time = timeMatch
      ? `${String(timeMatch[1]).padStart(2, "0")}:${timeMatch[2]}`
      : null;

    const ward = stripTags(cells[2]) || null;
    const field = stripTags(cells[3]) || null;
    const posting_team = stripTags(cells[4]) || null;
    const opponent_team = stripTags(cells[5]) || null;
    const detail = stripTags(cells[6]).slice(0, 500);
    const status = stripTags(cells[7] ?? "");

    recruitments.push({
      game_date,
      weekday,
      start_time,
      ward,
      field,
      posting_team,
      opponent_team,
      detail,
      status,
      is_saturday: weekday === "土",
    });
  }

  return recruitments;
}

/**
 * 過去日付・終了済みなどを除外して、現在募集中の試合だけ返す。
 */
export function filterActiveRecruitments(
  recruitments: Recruitment[]
): Recruitment[] {
  const todayIso = new Date().toISOString().slice(0, 10);
  return recruitments.filter((r) => {
    if (r.game_date < todayIso) return false;
    // ステータスに「終了」「成立」が入っていれば除外
    if (/終了|成立|キャンセル/.test(r.status)) return false;
    // 自チーム発信は対象外(他チームの募集に応募する想定)
    if (r.posting_team && /satta|nixons/i.test(r.posting_team)) return false;
    // 「対戦相手募集中」のものに絞る
    if (
      r.opponent_team &&
      !/対戦相手募集|募集中/.test(r.opponent_team) &&
      r.opponent_team !== ""
    ) {
      // 既に対戦相手が決まっていれば対象外
      return false;
    }
    return true;
  });
}
