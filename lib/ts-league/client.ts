import "server-only";
import * as cheerio from "cheerio";
import { env } from "@/lib/env";

/**
 * スカイツリーグ(ts-league.com)のチーム管理画面とのやりとり。
 * 画面と同じフォーム送信をサーバーから行う。並列リクエストは空レスポンスが返るため、必ず1件ずつ送る。
 */
const TS_BASE = "https://ts-league.com";
const UA = "Mozilla/5.0 (compatible; SattaNixons/1.0)";

export type TsSession = { cookie: string; team: string };

export async function tsLogin(): Promise<TsSession> {
  if (!env.tsLeague.password) throw new Error("TS_LEAGUE_PASSWORD が未設定です");
  const team = env.tsLeague.teamId;
  const body = new URLSearchParams({ userid: team, password: env.tsLeague.password, url: team, login2: "ログイン" });
  const res = await fetch(`${TS_BASE}/pass/pass_check.php`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
    body: body.toString(),
    redirect: "manual",
  });
  const m = (res.headers.get("set-cookie") ?? "").match(/PHPSESSID=([^;]+)/);
  if (!m) throw new Error("スカイツリーグにログインできませんでした");
  return { cookie: `PHPSESSID=${m[1]}`, team };
}

async function tsFetch(s: TsSession, path: string, form?: [string, string][]): Promise<string> {
  const url = `${TS_BASE}/team/${s.team}/${path}`;
  const res = await fetch(url, form
    ? { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA, Cookie: s.cookie }, body: new URLSearchParams(form).toString() }
    : { headers: { "User-Agent": UA, Cookie: s.cookie } });
  if (!res.ok) throw new Error(`スカイツリーグの応答エラー: ${path} HTTP ${res.status}`);
  return res.text();
}

export type TsFormField = { name: string; value: string; options?: { value: string; label: string }[] };
export type TsForm = { action: string; fields: TsFormField[] };

/** HTML内のフォームを、画面で送られるのと同じ値(選択中の値・入力値)で読み取る */
function readForms(html: string): TsForm[] {
  const $ = cheerio.load(html);
  return $("form").toArray().map((f) => {
    const fields: TsFormField[] = [];
    $(f).find("input, select, textarea").each((_, el) => {
      const e = $(el);
      const name = e.attr("name");
      if (!name) return;
      const tag = (el as { tagName?: string }).tagName?.toLowerCase();
      if (tag === "select") {
        const options = e.find("option").toArray().map((o) => ({ value: $(o).attr("value") ?? $(o).text().trim(), label: $(o).text().trim() }));
        const sel = e.find("option[selected]").attr("value") ?? options[0]?.value ?? "";
        fields.push({ name, value: sel, options });
      } else if (tag === "textarea") {
        fields.push({ name, value: e.text() });
      } else {
        const type = (e.attr("type") ?? "text").toLowerCase();
        if ((type === "checkbox" || type === "radio") && e.attr("checked") === undefined) return;
        if (type === "submit" || type === "button" || type === "image") return;
        fields.push({ name, value: e.attr("value") ?? "" });
      }
    });
    return { action: $(f).attr("action") ?? "", fields };
  });
}

export type TsGameRow = {
  id: string; // スカイツリーグの試合ID(結果編集フォームの Id)
  day: string; // YYYYMMDD
  text: string; // 一覧の行の文字(相手チーム名などの照合用)
  buttons: Record<string, [string, string][]>; // action → 編集画面を開くときに送る値
};

/** 試合結果の一覧(game.php)から、各試合の編集ボタンの送信値を取る */
export async function tsListGames(s: TsSession): Promise<TsGameRow[]> {
  const html = await tsFetch(s, "game.php");
  const $ = cheerio.load(html);
  const rows: TsGameRow[] = [];
  $("tr").each((_, tr) => {
    const forms = $(tr).find("form").toArray();
    if (!forms.length) return;
    const buttons: Record<string, [string, string][]> = {};
    for (const f of forms) {
      const action = $(f).attr("action") ?? "";
      buttons[action] = $(f).find("input[type=hidden]").toArray().map((i) => [$(i).attr("name") ?? "", $(i).attr("value") ?? ""] as [string, string]).filter(([n]) => n);
    }
    const of = buttons["gameof_edit.php"];
    const id = buttons["game_change.php"]?.find(([n]) => n === "Id")?.[1];
    const day = of?.find(([n]) => n === "GameDay")?.[1];
    if (!id || !day) return;
    rows.push({ id, day, text: $(tr).text().replace(/\s+/g, " ").trim(), buttons });
  });
  return rows;
}

/** 編集ボタンを押したときと同じ送信で編集画面を開き、保存用フォームを返す(この時点では何も保存されない) */
export async function tsOpenEditForm(s: TsSession, row: TsGameRow, action: string, completeAction: string): Promise<TsForm> {
  const btn = row.buttons[action];
  if (!btn) throw new Error(`${action} のボタンが見つかりません`);
  const html = await tsFetch(s, action, btn);
  const form = readForms(html).find((f) => f.action === completeAction);
  if (!form) throw new Error(`${completeAction} のフォームが見つかりません(画面の作りが変わった可能性)`);
  return form;
}

/** 保存用フォームを送る(ここで初めてスカイツリーグに保存される) */
export async function tsSubmit(s: TsSession, action: string, values: [string, string][]): Promise<string> {
  return tsFetch(s, action, values);
}
