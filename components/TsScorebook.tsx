"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  TS_COMMENT_MIN,
  tsCommentLength,
  TS_COMMENT_QUESTIONS,
  TS_POSITION_LABEL,
  TS_RESULT_GROUPS,
  TS_RESULT_LABELS,
  TS_SUB_LABEL,
  summarizeBatting,
  type PlateAppearance,
  type TsBatterData,
  type TsGameMeta,
  type TsPitcherData,
} from "@/lib/ts-league/codes";
import {
  previewTsLeague,
  saveScoreMeta,
  saveScorebook,
  saveTsMeta,
  sendToTsLeague,
  updateOrder,
  type AutoComments,
  type OrderOp,
  type SendResult,
} from "@/lib/actions/ts-league";
import { saveInningsScore } from "@/lib/actions/stats";
import { buildAutoComments } from "@/lib/ts-league/comment";
import type { BuildResult, PartKey } from "@/lib/ts-league/build";
import type { InningsScore } from "@/lib/types";
import { legacyBatLine, legacyPitLine, type LegacyStat } from "@/lib/ts-league/legacy";

type PlayerOpt = { id: string; name: string; pos: number; order: number | null };

type Props = {
  gameId: string;
  opponent: string | null;
  players: PlayerOpt[];
  initialBatters: Record<string, TsBatterData>;
  initialPitchers: Record<string, TsPitcherData>;
  initialBatOrder: string[];
  initialPitOrder: string[];
  meta: TsGameMeta;
  innings: InningsScore[];
  /** 旧「成績入力」画面で入れた成績(打席ごとの記録がないもの)。消さずに表示する */
  legacy?: Record<string, LegacyStat>;
  /** 旧画面で書いた試合コメント(games.final_comment) */
  legacyComment?: string | null;
};

/** スコアの欄はスカイツリーグの試合結果画面と同じく9回まで */
const SCORE_INNINGS = 9;
const INNS = Array.from({ length: SCORE_INNINGS }, (_, i) => i + 1);

const emptyBatter = (pos: number): TsBatterData => ({ pas: [], sub: 0, pos, runs: 0, sb: 0, cs: 0, err: 0, great: 0 });
const emptyPitcher = (order: number): TsPitcherData => ({ order, outs: 0, er: 0, runs: 0, so: 0, bb: 0, hbp: 0, hits: 0, hr: 0, wp: 0, bk: 0, decision: "", complete: "" });

const BAT_EXTRA: { key: "runs" | "sb" | "cs" | "err" | "great"; label: string }[] = [
  { key: "runs", label: "得点" },
  { key: "sb", label: "盗塁" },
  { key: "cs", label: "盗塁死" },
  { key: "err", label: "失策" },
  { key: "great", label: "美技" },
];
const PIT_FIELDS: { key: "runs" | "er" | "so" | "bb" | "hbp" | "hits" | "hr" | "wp" | "bk"; label: string }[] = [
  { key: "runs", label: "失点" },
  { key: "er", label: "自責点" },
  { key: "so", label: "奪三振" },
  { key: "bb", label: "与四球" },
  { key: "hbp", label: "与死球" },
  { key: "hits", label: "被安打" },
  { key: "hr", label: "被本塁打" },
  { key: "wp", label: "暴投" },
  { key: "bk", label: "ボーク" },
];

const outsLabel = (outs: number) => `${Math.floor(outs / 3)}回${outs % 3 ? ` ${outs % 3}/3` : ""}`;

export default function TsScorebook({ gameId, opponent, players, initialBatters, initialPitchers, initialBatOrder, initialPitOrder, meta, innings, legacy = {}, legacyComment = null }: Props) {
  const router = useRouter();
  const byId = new Map(players.map((p) => [p.id, p]));
  // 旧画面の記録(打席を入れ直して保存したら、その人の分は新しい記録に置きかわる)
  const [leg, setLeg] = useState<Record<string, LegacyStat>>(legacy);
  const legacyCount = Object.keys(leg).length;
  const dropLeg = (pid: string, side: "bat" | "pit") =>
    setLeg((m) => { const cur = m[pid]; if (!cur) return m; const next = { ...cur, [side]: null }; const c = { ...m }; if (next.bat || next.pit) c[pid] = next; else delete c[pid]; return c; });

  // ---------- ① 打者 ----------
  const [batOrder, setBatOrder] = useState<string[]>(initialBatOrder);
  const [bat, setBat] = useState<Record<string, TsBatterData>>(() => {
    const m: Record<string, TsBatterData> = {};
    for (const id of initialBatOrder) m[id] = initialBatters[id] ?? emptyBatter(byId.get(id)?.pos ?? 0);
    return m;
  });
  const [batSaved, setBatSaved] = useState<Set<string>>(() => new Set(Object.keys(initialBatters)));
  const [second, setSecond] = useState<Record<string, boolean>>(() => {
    const m: Record<string, boolean> = {};
    for (const [id, d] of Object.entries(initialBatters)) for (const p of d.pas) if (p.seq === 1) m[`${id}:${p.inning}`] = true;
    return m;
  });
  const [openBat, setOpenBat] = useState<string | null>(null);

  // ---------- ② 投手 ----------
  const [pitOrder, setPitOrder] = useState<string[]>(initialPitOrder);
  const [pit, setPit] = useState<Record<string, TsPitcherData>>(() => {
    const m: Record<string, TsPitcherData> = {};
    initialPitOrder.forEach((id, i) => { m[id] = initialPitchers[id] ?? emptyPitcher(i + 1); });
    return m;
  });
  const [pitSaved, setPitSaved] = useState<Set<string>>(() => new Set(Object.keys(initialPitchers)));
  const [openPit, setOpenPit] = useState<string | null>(null);

  const [rowMsg, setRowMsg] = useState<Record<string, string>>({});
  const [orderMsg, setOrderMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // ---------- ③ スコア ----------
  const paMax = Math.max(0, ...Object.values(initialBatters).flatMap((d) => d.pas.map((p) => p.inning)));
  const [ourFirst, setOurFirst] = useState<boolean | undefined>(meta.ourFirst);
  const [played, setPlayed] = useState<number>(Math.min(SCORE_INNINGS, meta.innings || Math.max(paMax, ...innings.map((i) => i.inning), 7)));
  const [our, setOur] = useState<Record<number, number>>(() => Object.fromEntries(INNS.map((i) => [i, innings.find((x) => x.inning === i)?.our_score ?? 0])));
  const [opp, setOpp] = useState<Record<number, number>>(() => Object.fromEntries(INNS.map((i) => [i, innings.find((x) => x.inning === i)?.opp_score ?? 0])));
  const [scoreMsg, setScoreMsg] = useState("");

  // ---------- ④ 試合情報 ----------
  const [offOur, setOffOur] = useState<number>(meta.offeredOur ?? 0);
  const [offOpp, setOffOpp] = useState<number>(meta.offeredOpp ?? 0);
  const [comments, setComments] = useState<string[]>(() => Array.from({ length: 5 }, (_, i) => meta.comments?.[i] ?? ""));
  // true = 成績から自動で作った文のまま(成績が変わるたびに作り直す)、false = 人が書きかえた(自動で上書きしない)
  const [autoCmt, setAutoCmt] = useState<boolean[]>(() => Array.from({ length: 5 }, (_, i) => meta.commentsAuto?.[i] ?? !(meta.comments?.[i] ?? "").trim()));
  const [metaMsg, setMetaMsg] = useState("");

  // ---------- ⑤ 送信 ----------
  const [preview, setPreview] = useState<BuildResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [parts, setParts] = useState<Record<PartKey, boolean>>({ result: true, of: true, df: true, cmt: true });
  const [sendRes, setSendRes] = useState<SendResult | null>(null);

  const setPa = (pid: string, inning: number, seq: 0 | 1, patch: Partial<PlateAppearance>) => {
    setBat((prev) => {
      const d = prev[pid];
      const pas = d.pas.filter((x) => !(x.inning === inning && x.seq === seq));
      const cur = d.pas.find((x) => x.inning === inning && x.seq === seq) ?? { inning, seq, code: 0, rbi: 0 };
      const next = { ...cur, ...patch };
      if (next.code) pas.push(next);
      return { ...prev, [pid]: { ...d, pas } };
    });
  };
  const setB = (pid: string, patch: Partial<TsBatterData>) => setBat((prev) => ({ ...prev, [pid]: { ...prev[pid], ...patch } }));
  const setP = (pid: string, patch: Partial<TsPitcherData>) => setPit((prev) => ({ ...prev, [pid]: { ...prev[pid], ...patch } }));
  const msg = (key: string, text: string) => setRowMsg((m) => ({ ...m, [key]: text }));

  // ---------- 試合コメントの自動作成(成績・スコアが変わるたびに、その場で作り直す) ----------
  const generated = useMemo(() => buildAutoComments({
    opponent,
    innings: played,
    our,
    opp,
    batters: batOrder.filter((id) => bat[id] && byId.has(id)).map((id) => ({ name: byId.get(id)!.name, pas: bat[id].pas, runs: bat[id].runs, sb: bat[id].sb, err: bat[id].err, rbiTotal: bat[id].rbiTotal })),
    pitchers: pitOrder.filter((id) => pit[id] && byId.has(id)).map((id) => ({ name: byId.get(id)!.name, ...pit[id] })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [opponent, played, our, opp, batOrder, bat, pitOrder, pit]);
  const shownComments = comments.map((c, i) => (autoCmt[i] && generated[i] ? generated[i] : c));

  /** 保存のあとにサーバーが作り直したコメントを取り込む(ほかの人が書きかえた欄はその文に合わせる) */
  function takeComments(r: AutoComments) {
    if (!r.comments) return;
    const sc = r.comments, sa = r.commentsAuto ?? [];
    setComments((c) => c.map((x, i) => (autoCmt[i] ? sc[i] ?? x : x)));
    setAutoCmt((a) => a.map((x, i) => (x && sa[i] === false ? false : x)));
  }

  /**
   * 並び(打順・登板順)を1操作ずつサーバーで変える。サーバーが最新の並びに当てて返すので、
   * 別の人が先に足した・外した選手を消さない。返ってきた並びと、まだ画面にない人の保存済み成績を取り込む。
   */
  async function changeOrder(kind: "bat" | "pit", op: OrderOp): Promise<boolean> {
    setOrderMsg("並びを保存中…");
    const r = await updateOrder(gameId, kind, op, kind === "bat" ? initialBatOrder : initialPitOrder);
    setOrderMsg(r.message);
    if (!r.ok) return false;
    const saved = r.saved ?? {};
    if (kind === "bat") {
      setBat((prev) => {
        const m = { ...prev };
        for (const id of r.order) if (!m[id]) m[id] = (saved[id] as TsBatterData | undefined) ?? emptyBatter(byId.get(id)?.pos ?? 0);
        return m;
      });
      setBatSaved((s) => { const c = new Set(s); for (const id of Object.keys(saved)) c.add(id); return c; });
      setBatOrder(r.order);
    } else {
      setPit((prev) => {
        const m = { ...prev };
        r.order.forEach((id, i) => { if (!m[id]) m[id] = (saved[id] as TsPitcherData | undefined) ?? emptyPitcher(i + 1); });
        return m;
      });
      setPitSaved((s) => { const c = new Set(s); for (const id of Object.keys(saved)) c.add(id); return c; });
      setPitOrder(r.order);
    }
    setPreview(null);
    return true;
  }

  // ----- 打者の追加・削除・並べ替え -----
  const addBatter = async (pid: string) => {
    if (!pid || batOrder.includes(pid)) return;
    if (await changeOrder("bat", { type: "add", pid })) setOpenBat(pid);
  };
  const removeBatter = async (pid: string) => {
    const name = byId.get(pid)?.name ?? "";
    const had = batSaved.has(pid);
    const old = !had && leg[pid]?.bat;
    if (!window.confirm(`${name} さんを打者の一覧から外しますか？${had ? "\n入力済みの打撃成績も消えます。" : old ? "\n旧画面で入れた成績は消えずに残ります(ページを開き直すと、また表示されます)。" : ""}`)) return;
    if (had) {
      // 成績の削除が成功してから並びを変える(失敗したら一覧に残して知らせる)
      const r = await saveScorebook(gameId, { batters: [{ player_id: pid, data: null }], pitchers: [] });
      if (!r.ok) { msg(`b:${pid}`, `外せませんでした：${r.message}`); return; }
      setBatSaved((s) => { const c = new Set(s); c.delete(pid); return c; });
      setBat((prev) => ({ ...prev, [pid]: emptyBatter(byId.get(pid)?.pos ?? 0) }));
    }
    if (openBat === pid) setOpenBat(null);
    await changeOrder("bat", { type: "remove", pid });
  };
  const moveBatter = (pid: string, dir: -1 | 1) => { void changeOrder("bat", { type: "move", pid, dir }); };

  // ----- 投手の追加・削除・並べ替え -----
  const addPitcher = async (pid: string) => {
    if (!pid || pitOrder.includes(pid)) return;
    if (await changeOrder("pit", { type: "add", pid })) setOpenPit(pid);
  };
  const removePitcher = async (pid: string) => {
    const name = byId.get(pid)?.name ?? "";
    const had = pitSaved.has(pid);
    const old = !had && leg[pid]?.pit;
    if (!window.confirm(`${name} さんを投手の一覧から外しますか？${had ? "\n入力済みの投手成績も消えます。" : old ? "\n旧画面で入れた成績は消えずに残ります(ページを開き直すと、また表示されます)。" : ""}`)) return;
    if (had) {
      const r = await saveScorebook(gameId, { batters: [], pitchers: [{ player_id: pid, data: null }] });
      if (!r.ok) { msg(`p:${pid}`, `外せませんでした：${r.message}`); return; }
      setPitSaved((s) => { const c = new Set(s); c.delete(pid); return c; });
      setPit((prev) => ({ ...prev, [pid]: emptyPitcher(1) }));
    }
    if (openPit === pid) setOpenPit(null);
    await changeOrder("pit", { type: "remove", pid });
  };
  const movePitcher = (pid: string, dir: -1 | 1) => { void changeOrder("pit", { type: "move", pid, dir }); };

  // ----- 1人分の保存(ほかの人の入力は書きかえない) -----
  async function saveBatter(pid: string) {
    // 旧画面の成績がある人は、打席を1つも入れずに保存すると0で上書きしてしまうので止める
    if (leg[pid]?.bat && !batSaved.has(pid) && summarizeBatting(bat[pid].pas).pa === 0) {
      msg(`b:${pid}`, "旧画面の成績を消さないよう、打席の結果を1つ以上入れてから保存してください");
      return;
    }
    setBusy(true); msg(`b:${pid}`, "保存中…");
    const r = await saveScorebook(gameId, { batters: [{ player_id: pid, data: bat[pid] }], pitchers: [] });
    msg(`b:${pid}`, r.ok ? "保存しました" : r.message);
    if (r.ok) { setBatSaved((s) => new Set(s).add(pid)); setOpenBat(null); takeComments(r); dropLeg(pid, "bat"); }
    setBusy(false); setPreview(null);
  }
  async function savePitcher(pid: string) {
    if (leg[pid]?.pit && !pitSaved.has(pid) && pit[pid].outs === 0) {
      msg(`p:${pid}`, "旧画面の成績を消さないよう、投球回を入れてから保存してください");
      return;
    }
    setBusy(true); msg(`p:${pid}`, "保存中…");
    const r = await saveScorebook(gameId, { batters: [], pitchers: [{ player_id: pid, data: { ...pit[pid], order: pitOrder.indexOf(pid) + 1 } }] });
    msg(`p:${pid}`, r.ok ? "保存しました" : r.message);
    if (r.ok) { setPitSaved((s) => new Set(s).add(pid)); setOpenPit(null); takeComments(r); dropLeg(pid, "pit"); }
    setBusy(false); setPreview(null);
  }

  async function saveScore() {
    setScoreMsg("保存中…");
    const fd = new FormData();
    fd.set("game_id", gameId);
    fd.set("max_innings", String(SCORE_INNINGS));
    // 「何回まで」より後ろの回は0として保存する(試合をしていない回の数字を残さない)
    for (const i of INNS) {
      fd.set(`our_inning_${i}`, String(i <= played ? our[i] ?? 0 : 0));
      fd.set(`opp_inning_${i}`, String(i <= played ? opp[i] ?? 0 : 0));
    }
    await saveInningsScore(fd);
    const r = await saveScoreMeta(gameId, { ourFirst, innings: played });
    setScoreMsg(r.ok ? `${new Date().toLocaleTimeString("ja-JP")} に保存しました` : r.message);
    if (r.ok) takeComments(r);
    setPreview(null);
  }

  /** ④ 試合情報を自動で入力：成績とスコアから5問すべてを作り直して保存する(書きかえた欄も置きかえる) */
  async function autoFillMeta() {
    if (!generated.some((g) => g.trim())) {
      setMetaMsg("まだ成績・スコアが入っていないため、文を作れません。①〜③を入れて保存してから押してください");
      return;
    }
    const edited = autoCmt.some((a, i) => !a && (comments[i] ?? "").trim() && generated[i]);
    if (edited && !window.confirm("手で書きかえた欄も、成績から作った文に置きかえます。よろしいですか？")) return;
    const nextAuto = generated.map((g, i) => (g ? true : autoCmt[i]));
    const nextComments = generated.map((g, i) => g || comments[i] || "");
    setComments(nextComments);
    setAutoCmt(nextAuto);
    setMetaMsg("保存中…");
    const r = await saveTsMeta(gameId, { offeredOur: offOur, offeredOpp: offOpp, comments: nextComments, commentsAuto: nextAuto });
    setMetaMsg(r.ok ? "成績とスコアから試合情報を作って保存しました" : r.message);
    setPreview(null);
  }

  async function saveMeta() {
    setMetaMsg("保存中…");
    const r = await saveTsMeta(gameId, { offeredOur: offOur, offeredOpp: offOpp, comments: shownComments, commentsAuto: autoCmt });
    if (r.ok) setComments(shownComments);
    setMetaMsg(r.message);
    setPreview(null);
  }

  async function check() {
    setChecking(true); setSendRes(null);
    try { setPreview(await previewTsLeague(gameId)); }
    catch (e) { setPreview({ tsGame: null, parts: [], errors: [e instanceof Error ? e.message : String(e)] }); }
    setChecking(false);
  }

  async function send() {
    const keys = (Object.keys(parts) as PartKey[]).filter((k) => parts[k]);
    if (!keys.length) return;
    const labels = preview?.parts.filter((p) => keys.includes(p.key)).map((p) => p.label).join("・");
    if (!window.confirm(`スカイツリーグの「${labels}」を、この内容で上書きします。公式記録になります。送りますか？`)) return;
    setBusy(true);
    try { setSendRes(await sendToTsLeague(gameId, keys)); }
    catch (e) { setSendRes({ ok: false, message: e instanceof Error ? e.message : String(e), parts: [] }); }
    setBusy(false);
    router.refresh();
  }

  const notInBat = players.filter((p) => !batOrder.includes(p.id));
  const notInPit = players.filter((p) => !pitOrder.includes(p.id));
  const totalSum = batOrder.reduce((acc, id) => { const d = bat[id]; const s = summarizeBatting(d?.pas ?? []); acc.h += s.hits; acc.rbi += d?.rbiTotal ?? s.rbi; acc.runs += d?.runs ?? 0; return acc; }, { h: 0, rbi: 0, runs: 0 });
  const ourTotal = INNS.slice(0, played).reduce((a, i) => a + (our[i] || 0), 0);
  const oppTotal = INNS.slice(0, played).reduce((a, i) => a + (opp[i] || 0), 0);
  const num = "w-14 rounded border-2 border-zinc-300 px-1 py-1.5 text-center text-base font-bold tabular-nums";
  const sel = "rounded border-2 border-zinc-300 px-1 py-1.5 text-sm font-bold bg-white";
  const nameBtn = "flex-1 min-w-0 text-left rounded-lg px-3 py-2 border-2 font-extrabold text-base";
  const smallBtn = "w-8 h-8 text-sm border-2 rounded font-bold";

  return (
    <div className="space-y-8">
      {/* ① 打者成績 */}
      <section className="pawapro-panel p-3 sm:p-4 space-y-3 min-w-0">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">① 打者成績(打順どおり)</h2>
        <p className="text-sm text-zinc-600">自分の名前をタップすると入力欄が開きます。各回の打席の結果と、その打席の<b>打点</b>を選んで「保存」を押してください。打数・安打は自動で数えます。</p>
        {legacyCount > 0 && (
          <p className="rounded-lg bg-amber-50 border-2 border-amber-200 p-2 text-sm font-bold text-zinc-800">
            この試合は旧画面で入れた成績({legacyCount}人分)が残っています。名前の下に「旧画面の記録」と出ている人がそれです。消えてはいません。
          </p>
        )}
        {batOrder.length === 0 && <p className="text-sm font-bold text-amber-700">オーダーがまだ作られていません。下の「＋ 打者を追加」から入れるか、先にオーダーを作ってください。</p>}
        <ol className="space-y-2">
          {batOrder.map((pid, idx) => {
            const d = bat[pid]; const p = byId.get(pid); if (!d || !p) return null;
            const s = summarizeBatting(d.pas);
            const rbi = d.rbiTotal ?? s.rbi;
            const open = openBat === pid;
            return (
              <li key={pid} className={`rounded-lg border-2 ${open ? "border-[var(--pawapro-navy)] bg-white" : "border-zinc-200 bg-white/70"}`}>
                <div className="flex items-center gap-2 p-2">
                  <span className="font-display text-2xl text-[var(--pawapro-navy)] w-7 text-center shrink-0">{idx + 1}</span>
                  <button type="button" onClick={() => setOpenBat(open ? null : pid)} aria-expanded={open}
                    className={`${nameBtn} ${open ? "bg-[var(--pawapro-navy)] text-white border-[var(--pawapro-navy)]" : "border-zinc-300 hover:bg-zinc-50"}`}>
                    <span className="block truncate">{p.name}<span className="ml-2 text-xs font-bold opacity-70">{TS_POSITION_LABEL[d.pos] ?? ""}{d.sub ? `・${TS_SUB_LABEL[d.sub]}` : ""}</span></span>
                    <span className="block text-xs font-bold opacity-80">
                      {s.pa ? `${s.ab}打数 ${s.hits}安打 ${rbi}打点` : batSaved.has(pid) ? "打席なし" : leg[pid]?.bat ? `旧画面の記録：${legacyBatLine(leg[pid].bat!)}` : "未入力(タップして入力)"}
                      {batSaved.has(pid) ? "・入力済み" : ""}
                    </span>
                  </button>
                  <div className="flex flex-col sm:flex-row gap-1 shrink-0">
                    <button type="button" onClick={() => moveBatter(pid, -1)} className={`${smallBtn} border-zinc-300`} aria-label={`${p.name} を1つ上へ`}>▲</button>
                    <button type="button" onClick={() => moveBatter(pid, 1)} className={`${smallBtn} border-zinc-300`} aria-label={`${p.name} を1つ下へ`}>▼</button>
                  </div>
                  <button type="button" onClick={() => removeBatter(pid)} className={`${smallBtn} border-red-300 text-red-600 shrink-0`} aria-label={`${p.name} を外す`}>✕</button>
                </div>
                {rowMsg[`b:${pid}`] && !open && <p className="px-3 pb-2 text-xs font-bold text-zinc-600">{rowMsg[`b:${pid}`]}</p>}
                {open && (
                  <div className="border-t-2 border-zinc-100 p-3 space-y-3">
                    {leg[pid]?.bat && !batSaved.has(pid) && (
                      <div className="rounded-lg bg-amber-50 border-2 border-amber-200 p-2 text-sm">
                        <p className="font-extrabold text-zinc-800">旧画面で入れた成績：{legacyBatLine(leg[pid].bat!)}</p>
                        {leg[pid].bat!.detail && <p className="text-zinc-700">打席内容：{leg[pid].bat!.detail}</p>}
                        {leg[pid].bat!.great && <p className="text-zinc-700">好プレー：{leg[pid].bat!.great}</p>}
                        <p className="text-xs text-zinc-600 mt-1">この記録は残っています。下で回ごとに入れ直して保存すると、新しい記録に置きかわります(スカイツリーグに送るには入れ直しが必要です)。</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3">
                      <label className="text-sm font-bold text-zinc-700">出場
                        <select value={d.sub} onChange={(e) => setB(pid, { sub: Number(e.target.value) })} className={`${sel} ml-1`}>
                          {Object.entries(TS_SUB_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <label className="text-sm font-bold text-zinc-700">守備
                        <select value={d.pos} onChange={(e) => setB(pid, { pos: Number(e.target.value) })} className={`${sel} ml-1`}>
                          {Object.entries(TS_POSITION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="text-sm">
                      <p className="text-xs font-bold text-zinc-500 pb-1">回ごとの打席の結果と打点</p>
                      {INNS.map((inn) => {
                        const cells: (0 | 1)[] = second[`${pid}:${inn}`] ? [0, 1] : [0];
                        return cells.map((seq) => {
                          const pa = d.pas.find((x) => x.inning === inn && x.seq === seq);
                          return (
                            <div key={`${inn}-${seq}`} className={`flex flex-wrap items-center gap-x-2 gap-y-1 py-1 ${seq ? "" : "border-t border-zinc-100"}`}>
                              <span className="w-8 shrink-0 font-bold text-zinc-700">{seq ? "" : `${inn}回`}</span>
                              <select aria-label={`${p.name} ${inn}回 ${seq + 1}打席目の結果`} value={pa?.code ?? 0}
                                onChange={(e) => setPa(pid, inn, seq, { code: Number(e.target.value) })}
                                className={`${sel} w-28 ${pa?.code ? "bg-amber-50" : ""}`}>
                                <option value={0}>{seq ? "2打席目 -" : "-"}</option>
                                {TS_RESULT_GROUPS.map((g) => (
                                  <optgroup key={g.label} label={g.label}>
                                    {g.codes.map((c) => <option key={c} value={c}>{TS_RESULT_LABELS[c]}</option>)}
                                  </optgroup>
                                ))}
                              </select>
                              {pa?.code ? (
                                <label className="inline-flex items-center gap-1 rounded border-2 border-zinc-300 pl-2 bg-white">
                                  <span className="text-xs font-extrabold text-[var(--pawapro-navy)]">打点</span>
                                  <select aria-label={`${p.name} ${inn}回 ${seq + 1}打席目の打点`} value={pa.rbi}
                                    onChange={(e) => setPa(pid, inn, seq, { rbi: Number(e.target.value) })} className="py-1.5 pr-1 text-sm font-bold bg-transparent">
                                    {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}点</option>)}
                                  </select>
                                </label>
                              ) : null}
                              {!seq && !second[`${pid}:${inn}`] && pa?.code ? (
                                <button type="button" onClick={() => setSecond((m) => ({ ...m, [`${pid}:${inn}`]: true }))} className="text-xs text-zinc-500 underline">＋同じ回の2打席目</button>
                              ) : null}
                            </div>
                          );
                        });
                      })}
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {BAT_EXTRA.map(({ key, label }) => (
                        <label key={key} className="text-sm font-bold text-zinc-700 flex flex-col">
                          {label}
                          <input type="number" min={0} inputMode="numeric" value={d[key]} onChange={(e) => setB(pid, { [key]: Number(e.target.value) || 0 })} className={num} />
                        </label>
                      ))}
                      <label className="text-sm font-bold text-zinc-700 flex flex-col">
                        打点の合計
                        <input type="number" min={0} inputMode="numeric" value={rbi}
                          onChange={(e) => setB(pid, { rbiTotal: e.target.value === "" ? undefined : Number(e.target.value) || 0 })}
                          className={`${num} ${d.rbiTotal != null && d.rbiTotal !== s.rbi ? "bg-amber-50" : ""}`} title="打席ごとの打点の合計と違うときだけ変えてください" />
                      </label>
                    </div>
                    <p className="text-sm font-bold text-zinc-700">この試合：{s.ab}打数 {s.hits}安打 {rbi}打点</p>
                    <div className="flex items-center gap-3 flex-wrap">
                      <button type="button" onClick={() => saveBatter(pid)} disabled={busy} className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2.5 rounded-lg disabled:opacity-50">{p.name} の成績を保存</button>
                      <button type="button" onClick={() => setOpenBat(null)} className="text-sm underline text-zinc-600">閉じる</button>
                      {rowMsg[`b:${pid}`] && <span className="text-sm font-bold text-zinc-700">{rowMsg[`b:${pid}`]}</span>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex items-center gap-2 flex-wrap">
          <select value="" onChange={(e) => { void addBatter(e.target.value); }} className="w-full sm:w-auto max-w-full rounded border-2 border-zinc-300 px-2 py-2 text-sm font-bold bg-white" aria-label="打者を追加">
            <option value="">＋ 打者を追加(代打・代走・助っ人など)</option>
            {notInBat.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span className="text-xs text-zinc-500">チーム合計：安打{totalSum.h}・打点{totalSum.rbi}・得点{totalSum.runs}</span>
        </div>
        <p className="text-xs text-zinc-500">欠席の人は ✕ で外し、急に入った人は「＋ 打者を追加」で入れて ▲▼ で打順の位置に動かしてください。並びはすぐ保存され、スカイツリーグにもこの順で送ります。</p>
      </section>

      {/* ② 投手成績 */}
      <section className="pawapro-panel p-3 sm:p-4 space-y-3 min-w-0">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">② 投手成績(登板順)</h2>
        <p className="text-sm text-zinc-600">オーダーで決めた登板順に並んでいます。投げた人は名前をタップして入力し「保存」を押してください。</p>
        {pitOrder.length === 0 && <p className="text-sm font-bold text-amber-700">オーダーで投手が決まっていません。下の「＋ 投手を追加」から入れてください。</p>}
        <ol className="space-y-2">
          {pitOrder.map((pid, idx) => {
            const d = pit[pid]; const p = byId.get(pid); if (!d || !p) return null;
            const open = openPit === pid;
            return (
              <li key={pid} className={`rounded-lg border-2 ${open ? "border-[var(--pawapro-navy)] bg-white" : "border-zinc-200 bg-white/70"}`}>
                <div className="flex items-center gap-2 p-2">
                  <span className="font-display text-2xl text-[var(--pawapro-navy)] w-7 text-center shrink-0">{idx + 1}</span>
                  <button type="button" onClick={() => setOpenPit(open ? null : pid)} aria-expanded={open}
                    className={`${nameBtn} ${open ? "bg-[var(--pawapro-navy)] text-white border-[var(--pawapro-navy)]" : "border-zinc-300 hover:bg-zinc-50"}`}>
                    <span className="block truncate">{p.name}</span>
                    <span className="block text-xs font-bold opacity-80">
                      {pitSaved.has(pid) || d.outs ? `${outsLabel(d.outs)} 失点${d.runs} 自責${d.er} 奪三振${d.so}${d.decision ? ` ${d.decision}` : ""}` : leg[pid]?.pit ? `旧画面の記録：${legacyPitLine(leg[pid].pit!)}` : "未入力(タップして入力)"}
                      {pitSaved.has(pid) ? "・入力済み" : ""}
                    </span>
                  </button>
                  <div className="flex flex-col sm:flex-row gap-1 shrink-0">
                    <button type="button" onClick={() => movePitcher(pid, -1)} className={`${smallBtn} border-zinc-300`} aria-label={`${p.name} を1つ上へ`}>▲</button>
                    <button type="button" onClick={() => movePitcher(pid, 1)} className={`${smallBtn} border-zinc-300`} aria-label={`${p.name} を1つ下へ`}>▼</button>
                  </div>
                  <button type="button" onClick={() => removePitcher(pid)} className={`${smallBtn} border-red-300 text-red-600 shrink-0`} aria-label={`${p.name} を外す`}>✕</button>
                </div>
                {rowMsg[`p:${pid}`] && !open && <p className="px-3 pb-2 text-xs font-bold text-zinc-600">{rowMsg[`p:${pid}`]}</p>}
                {open && (
                  <div className="border-t-2 border-zinc-100 p-3 space-y-3">
                    {leg[pid]?.pit && !pitSaved.has(pid) && (
                      <div className="rounded-lg bg-amber-50 border-2 border-amber-200 p-2 text-sm">
                        <p className="font-extrabold text-zinc-800">旧画面で入れた成績：{legacyPitLine(leg[pid].pit!)}</p>
                        <p className="text-xs text-zinc-600 mt-1">この記録は残っています。下で入れ直して保存すると、新しい記録に置きかわります。</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3 items-end">
                      <label className="text-sm font-bold text-zinc-700 flex flex-col">
                        投球回
                        <span className="flex items-center gap-1">
                          <input type="number" min={0} max={9} inputMode="numeric" value={Math.floor(d.outs / 3)}
                            onChange={(e) => setP(pid, { outs: (Number(e.target.value) || 0) * 3 + (d.outs % 3) })} className={num} />
                          <select value={d.outs % 3} aria-label="投球回の端数" onChange={(e) => setP(pid, { outs: Math.floor(d.outs / 3) * 3 + Number(e.target.value) })} className={sel}>
                            <option value={0}>回</option><option value={1}>回 1/3</option><option value={2}>回 2/3</option>
                          </select>
                        </span>
                      </label>
                      {PIT_FIELDS.map(({ key, label }) => (
                        <label key={key} className="text-sm font-bold text-zinc-700 flex flex-col">
                          {label}
                          <input type="number" min={0} inputMode="numeric" value={d[key]} onChange={(e) => setP(pid, { [key]: Number(e.target.value) || 0 })} className={num} />
                        </label>
                      ))}
                      <label className="text-sm font-bold text-zinc-700 flex flex-col">
                        勝敗
                        <select value={d.decision} onChange={(e) => setP(pid, { decision: e.target.value as TsPitcherData["decision"] })} className={sel}>
                          {["", "勝ち", "負け", "セーブ"].map((v) => <option key={v} value={v}>{v || "-"}</option>)}
                        </select>
                      </label>
                      <label className="text-sm font-bold text-zinc-700 flex flex-col">
                        完投
                        <select value={d.complete} onChange={(e) => setP(pid, { complete: e.target.value as TsPitcherData["complete"] })} className={sel}>
                          {["", "完投勝利", "無四球完投", "完全試合"].map((v) => <option key={v} value={v}>{v || "-"}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <button type="button" onClick={() => savePitcher(pid)} disabled={busy} className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2.5 rounded-lg disabled:opacity-50">{p.name} の投手成績を保存</button>
                      <button type="button" onClick={() => setOpenPit(null)} className="text-sm underline text-zinc-600">閉じる</button>
                      {rowMsg[`p:${pid}`] && <span className="text-sm font-bold text-zinc-700">{rowMsg[`p:${pid}`]}</span>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <select value="" onChange={(e) => { void addPitcher(e.target.value); }} className="w-full sm:w-auto max-w-full rounded border-2 border-zinc-300 px-2 py-2 text-sm font-bold bg-white" aria-label="投手を追加">
          <option value="">＋ 投手を追加(登板順の最後に入ります)</option>
          {notInPit.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {orderMsg && <p className="text-xs font-bold text-zinc-600">{orderMsg}</p>}
      </section>

      {/* ③ スコア(9回まで) */}
      <section className="pawapro-panel p-3 sm:p-4 space-y-3 min-w-0">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">③ スコア(1〜9回)</h2>
        <p className="text-sm text-zinc-600">1〜9回の得点を入れて保存してください。スカイツリーグの「試合結果」の1〜9回の欄にそのまま入ります(「何回まで行ったか」より後ろの回は空欄で送ります)。</p>
        <div className="flex flex-wrap gap-4 items-end">
          <fieldset>
            <legend className="text-sm font-bold text-zinc-700">先攻・後攻</legend>
            <div className="flex gap-2 mt-1">
              {[true, false].map((v) => (
                <button key={String(v)} type="button" onClick={() => setOurFirst(v)}
                  className={`px-3 py-1.5 rounded-lg border-2 font-extrabold text-sm ${ourFirst === v ? "bg-[var(--pawapro-navy)] text-white border-[var(--pawapro-navy)]" : "border-zinc-300 bg-white"}`}>
                  Satta {v ? "先攻" : "後攻"}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="text-sm font-bold text-zinc-700">
            何回まで行ったか
            <select value={played} onChange={(e) => setPlayed(Number(e.target.value))} className={`${sel} ml-1`}>
              {INNS.map((i) => <option key={i} value={i}>{i}回まで</option>)}
            </select>
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="text-base">
            <thead>
              <tr>
                <th className="px-2 py-1 text-left text-sm">回</th>
                {INNS.map((i) => <th key={i} className={`px-1 py-1 text-center text-sm font-bold ${i > played ? "text-zinc-300" : ""}`}>{i}</th>)}
                <th className="px-2 py-1 text-center text-sm font-extrabold">計</th>
              </tr>
            </thead>
            <tbody>
              {(ourFirst === false
                ? ([{ side: "opp", label: "相手", state: opp, set: setOpp, total: oppTotal }, { side: "our", label: "Satta", state: our, set: setOur, total: ourTotal }] as const)
                : ([{ side: "our", label: "Satta", state: our, set: setOur, total: ourTotal }, { side: "opp", label: "相手", state: opp, set: setOpp, total: oppTotal }] as const)
              ).map(({ side, label, state, set, total }) => (
                <tr key={side} className="border-t border-zinc-200">
                  <td className="px-2 py-1 font-extrabold whitespace-nowrap">{label}</td>
                  {INNS.map((i) => (
                    <td key={i} className="px-0.5 py-1">
                      <input type="number" min={0} inputMode="numeric" value={state[i] ?? 0} aria-label={`${label} ${i}回の得点`}
                        onChange={(e) => { set((p) => ({ ...p, [i]: Number(e.target.value) || 0 })); if (i > played) setPlayed(i); }}
                        className={`w-9 text-center rounded border-2 border-zinc-300 px-0 py-1 font-bold tabular-nums ${i > played ? "opacity-50" : ""}`} />
                    </td>
                  ))}
                  <td className="px-2 py-1 text-center bignum text-2xl">{total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" onClick={saveScore} className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2 rounded-lg">スコアを保存</button>
          {scoreMsg && <span className="text-sm font-bold text-zinc-700">{scoreMsg}</span>}
        </div>
      </section>

      {/* ④ 試合情報 */}
      <section className="pawapro-panel p-3 sm:p-4 space-y-4 min-w-0">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">④ 試合情報(献上点・コメント)</h2>
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" onClick={autoFillMeta} className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-5 py-2 rounded-lg">試合情報を自動で入力</button>
          <span className="text-xs text-zinc-600">①〜③の成績とスコアから、5問の文をまとめて作って保存します。</span>
        </div>
        {legacyComment?.trim() && (
          <div className="rounded-lg bg-amber-50 border-2 border-amber-200 p-2 text-sm">
            <p className="font-extrabold text-zinc-800">旧画面で書いた試合コメント</p>
            <p className="text-zinc-700 whitespace-pre-wrap break-words">{legacyComment}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-4 items-end">
          <label className="block">
            <span className="text-sm font-bold text-zinc-700">献上点(Satta)</span>
            <input type="number" min={0} value={offOur} onChange={(e) => setOffOur(Number(e.target.value) || 0)} className={`${num} block mt-1`} />
          </label>
          <label className="block">
            <span className="text-sm font-bold text-zinc-700">献上点(相手)</span>
            <input type="number" min={0} value={offOpp} onChange={(e) => setOffOpp(Number(e.target.value) || 0)} className={`${num} block mt-1`} />
          </label>
        </div>
        <p className="text-xs text-zinc-500">献上点は、助っ人制度で相手チームに渡す点(1名3点)。</p>
        <div className="space-y-3">
          <h3 className="text-sm font-extrabold text-zinc-700">試合コメント(5問・各{TS_COMMENT_MIN}以上。改行は2と数えます)</h3>
          <p className="text-xs text-zinc-600">みんなの成績とスコアが入るたびに、5問の文を自動で作ります(どの回に何点入ったか、連打やタイムリーを打った人、投手の投球回と失点などから)。直したい欄は書きかえて「試合情報を保存」を押してください。書きかえた欄は自動で上書きしません。</p>
          {TS_COMMENT_QUESTIONS.map((q, i) => (
            <div key={i}>
              <label htmlFor={`cmt-${i}`} className="text-sm font-bold text-zinc-700">{i + 1}. {q}</label>
              <textarea id={`cmt-${i}`} value={shownComments[i]} rows={3}
                onChange={(e) => { const v = e.target.value; setComments(shownComments.map((x, j) => (j === i ? v : x))); setAutoCmt((a) => a.map((x, j) => (j === i ? false : x))); }}
                className="mt-1 block w-full max-w-full rounded-lg border-2 border-zinc-300 px-3 py-2 text-sm" />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`text-xs font-bold ${tsCommentLength(shownComments[i]) >= TS_COMMENT_MIN ? "text-emerald-700" : "text-amber-700"}`}>
                  {tsCommentLength(shownComments[i])} / {TS_COMMENT_MIN}
                </span>
                {autoCmt[i] && generated[i] ? <span className="text-xs font-bold text-zinc-500">成績から自動で作った文</span> : null}
                {!autoCmt[i] && generated[i] ? (
                  <button type="button" onClick={() => setAutoCmt((a) => a.map((x, j) => (j === i ? true : x)))} className="text-xs text-zinc-600 underline">成績から作った文に戻す</button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={saveMeta} className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2 rounded-lg">試合情報を保存</button>
          {metaMsg && <span className="text-sm font-bold text-zinc-700">{metaMsg}</span>}
        </div>
      </section>

      {/* ⑤ 送信 */}
      <section className="pawapro-panel p-3 sm:p-4 space-y-3 min-w-0">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">⑤ スカイツリーグに送る</h2>
        <p className="text-sm text-zinc-600">全員の入力とスコア・試合情報を保存してから「送る内容を確認」を押すと、スカイツリーグの編集画面と同じ形で中身を確認できます(この時点ではスカイツリーグは変わりません)。</p>
        <button type="button" onClick={check} disabled={checking} className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-5 py-2 rounded-lg disabled:opacity-50">
          {checking ? "スカイツリーグを確認中…(10〜20秒)" : "送る内容を確認"}
        </button>
        {preview && (
          <div className="space-y-4">
            {preview.errors.map((e, i) => <p key={i} className="text-sm font-bold text-red-700">{e}</p>)}
            {preview.tsGame && <p className="text-xs text-zinc-500">スカイツリーグの試合：{preview.tsGame.text}</p>}
            {preview.parts.map((p) => (
              <div key={p.key} className="border-2 border-zinc-200 rounded-lg p-3 space-y-2">
                <label className="flex items-center gap-2 font-extrabold text-[var(--pawapro-navy)]">
                  <input type="checkbox" checked={parts[p.key]} onChange={(e) => setParts((x) => ({ ...x, [p.key]: e.target.checked }))} className="w-5 h-5" />
                  {p.label}
                  {p.errors.length ? <span className="text-xs text-red-700">送れません</span> : <span className="text-xs text-emerald-700">送れます</span>}
                </label>
                {p.errors.map((e, i) => <p key={i} className="text-sm text-red-700">{e}</p>)}
                {p.warnings.map((e, i) => <p key={i} className="text-sm text-amber-700">・{e}</p>)}
                <div className="overflow-x-auto">
                  <table className="text-xs min-w-max">
                    <thead><tr>{p.preview.headers.map((h, i) => <th key={i} className="px-2 py-1 text-left text-zinc-500">{h}</th>)}</tr></thead>
                    <tbody>{p.preview.rows.map((r, i) => <tr key={i} className="border-t border-zinc-100">{r.map((c, j) => <td key={j} className="px-2 py-1 whitespace-pre-wrap max-w-[420px]">{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </div>
            ))}
            {preview.parts.length > 0 && (
              <button type="button" onClick={send} disabled={busy || preview.parts.filter((p) => parts[p.key]).some((p) => p.errors.length)}
                className="bg-red-600 text-white font-extrabold px-5 py-2.5 rounded-lg disabled:opacity-40">
                チェックした画面をスカイツリーグに送る
              </button>
            )}
          </div>
        )}
        {sendRes && (
          <div className={`rounded-lg p-3 ${sendRes.ok ? "bg-emerald-50" : "bg-red-50"}`}>
            <p className="font-extrabold">{sendRes.message}</p>
            {sendRes.parts.map((p) => <p key={p.key} className="text-sm">{p.ok ? "成功" : "失敗"}｜{p.label}：{p.note}</p>)}
          </div>
        )}
      </section>
    </div>
  );
}
