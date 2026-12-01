"use client";

import { useState } from "react";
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
  saveScorebook,
  saveTsMeta,
  sendToTsLeague,
  type SendResult,
} from "@/lib/actions/ts-league";
import type { BuildResult, PartKey } from "@/lib/ts-league/build";

type PlayerOpt = { id: string; name: string; pos: number; order: number | null };

type Props = {
  gameId: string;
  players: PlayerOpt[];
  initialBatters: Record<string, TsBatterData>;
  initialPitchers: Record<string, TsPitcherData>;
  meta: TsGameMeta;
  defaultInnings: number;
};

const emptyBatter = (pos: number): TsBatterData => ({ pas: [], sub: 0, pos, runs: 0, sb: 0, cs: 0, err: 0, great: 0 });
const emptyPitcher = (order: number): TsPitcherData => ({ order, outs: 0, er: 0, runs: 0, so: 0, bb: 0, hbp: 0, hits: 0, hr: 0, wp: 0, bk: 0, decision: "", complete: "" });

export default function TsScorebook({ gameId, players, initialBatters, initialPitchers, meta, defaultInnings }: Props) {
  const router = useRouter();
  const byId = new Map(players.map((p) => [p.id, p]));

  // ---------- 試合情報 ----------
  const [ourFirst, setOurFirst] = useState<boolean | undefined>(meta.ourFirst);
  const [innings, setInnings] = useState<number>(meta.innings || defaultInnings);
  const [offOur, setOffOur] = useState<number>(meta.offeredOur ?? 0);
  const [offOpp, setOffOpp] = useState<number>(meta.offeredOpp ?? 0);
  const [comments, setComments] = useState<string[]>(() => Array.from({ length: 5 }, (_, i) => meta.comments?.[i] ?? ""));
  const [metaMsg, setMetaMsg] = useState("");

  // ---------- 打席 ----------
  const initialOrder = Object.keys(initialBatters).length
    ? Object.keys(initialBatters).sort((a, b) => (byId.get(a)?.order ?? 999) - (byId.get(b)?.order ?? 999))
    : players.filter((p) => p.order != null).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((p) => p.id);
  const [batOrder, setBatOrder] = useState<string[]>(initialOrder);
  const [bat, setBat] = useState<Record<string, TsBatterData>>(() => {
    const m: Record<string, TsBatterData> = {};
    for (const id of initialOrder) m[id] = initialBatters[id] ?? emptyBatter(byId.get(id)?.pos ?? 0);
    return m;
  });
  const [second, setSecond] = useState<Record<string, boolean>>(() => {
    const m: Record<string, boolean> = {};
    for (const [id, d] of Object.entries(initialBatters)) for (const p of d.pas) if (p.seq === 1) m[`${id}:${p.inning}`] = true;
    return m;
  });

  // ---------- 投手 ----------
  const pInit = Object.keys(initialPitchers).sort((a, b) => initialPitchers[a].order - initialPitchers[b].order);
  const [pitOrder, setPitOrder] = useState<string[]>(pInit);
  const [pit, setPit] = useState<Record<string, TsPitcherData>>(initialPitchers);
  const [saveMsg, setSaveMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // ---------- 送信 ----------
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

  const addBatter = (pid: string) => {
    if (!pid || batOrder.includes(pid)) return;
    setBatOrder((o) => [...o, pid]);
    setBat((prev) => ({ ...prev, [pid]: prev[pid] ?? emptyBatter(byId.get(pid)?.pos ?? 0) }));
  };
  const removeBatter = (pid: string) => {
    if (!window.confirm(`${byId.get(pid)?.name ?? ""} さんを打撃成績から外しますか？`)) return;
    setBatOrder((o) => o.filter((x) => x !== pid));
  };
  const moveBatter = (pid: string, dir: -1 | 1) => setBatOrder((o) => {
    const i = o.indexOf(pid), j = i + dir;
    if (i < 0 || j < 0 || j >= o.length) return o;
    const c = [...o]; [c[i], c[j]] = [c[j], c[i]]; return c;
  });
  const addPitcher = (pid: string) => {
    if (!pid || pitOrder.includes(pid)) return;
    setPitOrder((o) => [...o, pid]);
    setPit((prev) => ({ ...prev, [pid]: prev[pid] ?? emptyPitcher(pitOrder.length + 1) }));
  };
  const removePitcher = (pid: string) => setPitOrder((o) => o.filter((x) => x !== pid));

  async function saveMeta() {
    setMetaMsg("保存中…");
    const r = await saveTsMeta(gameId, { ourFirst, innings, offeredOur: offOur, offeredOpp: offOpp, comments });
    setMetaMsg(r.message);
    setPreview(null);
  }

  async function saveAll() {
    setBusy(true); setSaveMsg("保存中…");
    const batters = players
      .filter((p) => bat[p.id] || initialBatters[p.id])
      .map((p) => ({ player_id: p.id, data: batOrder.includes(p.id) ? bat[p.id] : null }));
    const pitchers = players
      .filter((p) => pit[p.id] || initialPitchers[p.id])
      .map((p) => ({ player_id: p.id, data: pitOrder.includes(p.id) ? { ...pit[p.id], order: pitOrder.indexOf(p.id) + 1 } : null }));
    const r = await saveScorebook(gameId, { batters, pitchers });
    setSaveMsg(r.message); setBusy(false); setPreview(null);
    router.refresh();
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

  const inns = Array.from({ length: innings }, (_, i) => i + 1);
  const notInBat = players.filter((p) => !batOrder.includes(p.id));
  const notInPit = players.filter((p) => !pitOrder.includes(p.id));
  const totalSum = batOrder.reduce((acc, id) => { const s = summarizeBatting(bat[id]?.pas ?? []); acc.h += s.hits; acc.rbi += s.rbi; acc.runs += bat[id]?.runs ?? 0; return acc; }, { h: 0, rbi: 0, runs: 0 });
  const num = "w-11 rounded border-2 border-zinc-300 px-1 py-1 text-center text-sm font-bold tabular-nums";
  const sel = "rounded border-2 border-zinc-300 px-1 py-1 text-xs font-bold";

  return (
    <div className="space-y-8">
      {/* ① 試合情報 */}
      <section className="pawapro-panel p-4 space-y-4">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">① 試合情報</h2>
        <div className="flex flex-wrap gap-4 items-end">
          <fieldset>
            <legend className="text-sm font-bold text-zinc-700">先攻・後攻</legend>
            <div className="flex gap-2 mt-1">
              {[true, false].map((v) => (
                <button key={String(v)} type="button" onClick={() => setOurFirst(v)}
                  className={`px-3 py-1.5 rounded-lg border-2 font-extrabold text-sm ${ourFirst === v ? "bg-[var(--pawapro-navy)] text-white border-[var(--pawapro-navy)]" : "border-zinc-300"}`}>
                  Satta {v ? "先攻" : "後攻"}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="text-sm font-bold text-zinc-700">イニング数</span>
            <input type="number" min={1} max={9} value={innings} onChange={(e) => setInnings(Math.max(1, Math.min(9, Number(e.target.value) || 1)))} className={`${num} block mt-1`} />
          </label>
          <label className="block">
            <span className="text-sm font-bold text-zinc-700">献上点(Satta)</span>
            <input type="number" min={0} value={offOur} onChange={(e) => setOffOur(Number(e.target.value) || 0)} className={`${num} block mt-1`} />
          </label>
          <label className="block">
            <span className="text-sm font-bold text-zinc-700">献上点(相手)</span>
            <input type="number" min={0} value={offOpp} onChange={(e) => setOffOpp(Number(e.target.value) || 0)} className={`${num} block mt-1`} />
          </label>
        </div>
        <p className="text-xs text-zinc-500">献上点は、助っ人制度で相手チームに渡す点(1名3点)。イニング別の得点は成績入力ページの③で入れたものを使います。</p>
        <div className="space-y-3">
          <h3 className="text-sm font-extrabold text-zinc-700">試合コメント(5問・各{TS_COMMENT_MIN}以上。改行は2と数えます)</h3>
          {TS_COMMENT_QUESTIONS.map((q, i) => (
            <label key={i} className="block">
              <span className="text-sm font-bold text-zinc-700">{i + 1}. {q}</span>
              <textarea value={comments[i]} onChange={(e) => setComments((c) => c.map((x, j) => (j === i ? e.target.value : x)))} rows={2}
                className="mt-1 w-full rounded-lg border-2 border-zinc-300 px-3 py-2 text-sm" />
              <span className={`text-xs font-bold ${tsCommentLength(comments[i]) >= TS_COMMENT_MIN ? "text-emerald-700" : "text-amber-700"}`}>
                {tsCommentLength(comments[i])} / {TS_COMMENT_MIN}
              </span>
            </label>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={saveMeta} className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2 rounded-lg">💾 試合情報を保存</button>
          {metaMsg && <span className="text-sm font-bold text-zinc-700">{metaMsg}</span>}
        </div>
      </section>

      {/* ② 打席入力 */}
      <section className="pawapro-panel p-3 sm:p-4 space-y-3">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">② 打席入力(スコアブック)</h2>
        <p className="text-xs text-zinc-500">各回のマスで打席の結果を選び、右の小さな欄に打点を入れます。同じ回に2打席目があるときは「＋」。打数・安打などは自動で計算します。</p>
        <div className="overflow-x-auto">
          <table className="text-sm border-collapse min-w-max">
            <thead>
              <tr className="text-xs text-zinc-600 border-b-2 border-zinc-200">
                <th className="sticky left-0 bg-white py-2 px-1 text-left z-10">打順・選手</th>
                <th className="px-1">交代</th>
                <th className="px-1">守備</th>
                {inns.map((i) => <th key={i} className="px-1">{i}回</th>)}
                <th className="px-1">打点計</th><th className="px-1">得点</th><th className="px-1">盗塁</th><th className="px-1">盗塁死</th><th className="px-1">失策</th><th className="px-1">美技</th>
                <th className="px-1">打数-安打-打点</th>
              </tr>
            </thead>
            <tbody>
              {batOrder.map((pid, idx) => {
                const d = bat[pid]; const p = byId.get(pid); if (!d || !p) return null;
                const s = summarizeBatting(d.pas);
                return (
                  <tr key={pid} className="border-b border-zinc-100 align-top">
                    <td className="sticky left-0 bg-white py-1 px-1 z-10 min-w-[120px]">
                      <div className="flex items-center gap-1">
                        <span className="font-display text-lg text-[var(--pawapro-navy)] w-6 text-center">{idx + 1}</span>
                        <span className="font-bold truncate max-w-[80px]">{p.name}</span>
                      </div>
                      <div className="flex gap-0.5 mt-0.5">
                        <button type="button" onClick={() => moveBatter(pid, -1)} className="px-1 text-xs border rounded" aria-label="上へ">▲</button>
                        <button type="button" onClick={() => moveBatter(pid, 1)} className="px-1 text-xs border rounded" aria-label="下へ">▼</button>
                        <button type="button" onClick={() => removeBatter(pid)} className="px-1 text-xs border border-red-300 text-red-600 rounded" aria-label={`${p.name} を外す`}>✕</button>
                      </div>
                    </td>
                    <td className="px-1 py-1">
                      <select value={d.sub} onChange={(e) => setB(pid, { sub: Number(e.target.value) })} className={sel}>
                        {Object.entries(TS_SUB_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </td>
                    <td className="px-1 py-1">
                      <select value={d.pos} onChange={(e) => setB(pid, { pos: Number(e.target.value) })} className={sel}>
                        {Object.entries(TS_POSITION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </td>
                    {inns.map((inn) => {
                      const cells: (0 | 1)[] = second[`${pid}:${inn}`] ? [0, 1] : [0];
                      return (
                        <td key={inn} className="px-1 py-1">
                          {cells.map((seq) => {
                            const pa = d.pas.find((x) => x.inning === inn && x.seq === seq);
                            return (
                              <div key={seq} className="flex items-center gap-0.5 mb-0.5">
                                <select aria-label={`${p.name} ${inn}回 ${seq + 1}打席目`} value={pa?.code ?? 0}
                                  onChange={(e) => setPa(pid, inn, seq, { code: Number(e.target.value) })}
                                  className={`${sel} w-[74px] ${pa?.code ? "bg-amber-50" : ""}`}>
                                  <option value={0}>-</option>
                                  {TS_RESULT_GROUPS.map((g) => (
                                    <optgroup key={g.label} label={g.label}>
                                      {g.codes.map((c) => <option key={c} value={c}>{TS_RESULT_LABELS[c]}</option>)}
                                    </optgroup>
                                  ))}
                                </select>
                                {pa?.code ? (
                                  <select aria-label="打点" value={pa.rbi} onChange={(e) => setPa(pid, inn, seq, { rbi: Number(e.target.value) })} className={`${sel} w-9`}>
                                    {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                                  </select>
                                ) : null}
                              </div>
                            );
                          })}
                          {!second[`${pid}:${inn}`] && d.pas.some((x) => x.inning === inn) && (
                            <button type="button" onClick={() => setSecond((m) => ({ ...m, [`${pid}:${inn}`]: true }))} className="text-[10px] text-zinc-500 underline">＋2打席目</button>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-1 py-1">
                      <input type="number" min={0} value={d.rbiTotal ?? s.rbi} aria-label={`${p.name} 打点の合計`}
                        onChange={(e) => setB(pid, { rbiTotal: e.target.value === "" ? undefined : Number(e.target.value) || 0 })}
                        className={`${num} ${d.rbiTotal != null && d.rbiTotal !== s.rbi ? "bg-amber-50" : ""}`} title="打席ごとの打点の合計と違うときだけ変えてください" />
                    </td>
                    {(["runs", "sb", "cs", "err", "great"] as const).map((k) => (
                      <td key={k} className="px-1 py-1">
                        <input type="number" min={0} value={d[k]} onChange={(e) => setB(pid, { [k]: Number(e.target.value) || 0 })} className={num} aria-label={`${p.name} ${k}`} />
                      </td>
                    ))}
                    <td className="px-1 py-1 text-center font-bold tabular-nums">{s.ab}-{s.hits}-{d.rbiTotal ?? s.rbi}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value="" onChange={(e) => addBatter(e.target.value)} className="rounded border-2 border-zinc-300 px-2 py-1.5 text-sm font-bold" aria-label="打者を追加">
            <option value="">＋ 打者を追加(代打・代走・助っ人など)</option>
            {notInBat.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span className="text-xs text-zinc-500">チーム合計：安打{totalSum.h}・打点{totalSum.rbi}・得点{totalSum.runs}</span>
        </div>
      </section>

      {/* ③ 投手 */}
      <section className="pawapro-panel p-3 sm:p-4 space-y-3">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">③ 投手</h2>
        <div className="overflow-x-auto">
          <table className="text-sm border-collapse min-w-max">
            <thead>
              <tr className="text-xs text-zinc-600 border-b-2 border-zinc-200">
                <th className="text-left px-1 py-2">登板順・投手</th><th className="px-1">投球回</th><th className="px-1">失点</th><th className="px-1">自責</th>
                <th className="px-1">三振</th><th className="px-1">四球</th><th className="px-1">死球</th><th className="px-1">被安打</th><th className="px-1">被本塁打</th>
                <th className="px-1">暴投</th><th className="px-1">ボーク</th><th className="px-1">勝敗</th><th className="px-1">完投</th><th></th>
              </tr>
            </thead>
            <tbody>
              {pitOrder.map((pid, idx) => {
                const d = pit[pid]; const p = byId.get(pid); if (!d || !p) return null;
                return (
                  <tr key={pid} className="border-b border-zinc-100">
                    <td className="px-1 py-1 font-bold whitespace-nowrap">{idx + 1}. {p.name}</td>
                    <td className="px-1 py-1 whitespace-nowrap">
                      <input type="number" min={0} max={9} value={Math.floor(d.outs / 3)} aria-label="回"
                        onChange={(e) => setP(pid, { outs: (Number(e.target.value) || 0) * 3 + (d.outs % 3) })} className={num} />
                      <select value={d.outs % 3} aria-label="アウト" onChange={(e) => setP(pid, { outs: Math.floor(d.outs / 3) * 3 + Number(e.target.value) })} className={`${sel} ml-0.5`}>
                        <option value={0}>回</option><option value={1}>1/3</option><option value={2}>2/3</option>
                      </select>
                    </td>
                    {(["runs", "er", "so", "bb", "hbp", "hits", "hr", "wp", "bk"] as const).map((k) => (
                      <td key={k} className="px-1 py-1">
                        <input type="number" min={0} value={d[k]} onChange={(e) => setP(pid, { [k]: Number(e.target.value) || 0 })} className={num} aria-label={`${p.name} ${k}`} />
                      </td>
                    ))}
                    <td className="px-1 py-1">
                      <select value={d.decision} onChange={(e) => setP(pid, { decision: e.target.value as TsPitcherData["decision"] })} className={sel}>
                        {["", "勝ち", "負け", "セーブ"].map((v) => <option key={v} value={v}>{v || "-"}</option>)}
                      </select>
                    </td>
                    <td className="px-1 py-1">
                      <select value={d.complete} onChange={(e) => setP(pid, { complete: e.target.value as TsPitcherData["complete"] })} className={sel}>
                        {["", "完投勝利", "無四球完投", "完全試合"].map((v) => <option key={v} value={v}>{v || "-"}</option>)}
                      </select>
                    </td>
                    <td className="px-1"><button type="button" onClick={() => removePitcher(pid)} className="px-1 text-xs border border-red-300 text-red-600 rounded" aria-label={`${p.name} を外す`}>✕</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <select value="" onChange={(e) => addPitcher(e.target.value)} className="rounded border-2 border-zinc-300 px-2 py-1.5 text-sm font-bold" aria-label="投手を追加">
          <option value="">＋ 投手を追加(登板順に)</option>
          {notInPit.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </section>

      <div className="flex items-center justify-end gap-3 flex-wrap">
        {saveMsg && <span className="text-sm font-bold text-zinc-700">{saveMsg}</span>}
        <button type="button" onClick={saveAll} disabled={busy} className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2 rounded-lg disabled:opacity-50">💾 打席と投手を保存</button>
      </div>

      {/* ④ 送信 */}
      <section className="pawapro-panel p-4 space-y-3">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">④ スカイツリーグに送る</h2>
        <p className="text-sm text-zinc-600">保存してから「送る内容を確認」を押すと、スカイツリーグの編集画面と同じ形で中身を確認できます(この時点ではスカイツリーグは変わりません)。</p>
        <button type="button" onClick={check} disabled={checking} className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-5 py-2 rounded-lg disabled:opacity-50">
          {checking ? "スカイツリーグを確認中…(10〜20秒)" : "🔍 送る内容を確認"}
        </button>
        {preview && (
          <div className="space-y-4">
            {preview.errors.map((e, i) => <p key={i} className="text-sm font-bold text-red-700">⚠ {e}</p>)}
            {preview.tsGame && <p className="text-xs text-zinc-500">スカイツリーグの試合：{preview.tsGame.text}</p>}
            {preview.parts.map((p) => (
              <div key={p.key} className="border-2 border-zinc-200 rounded-lg p-3 space-y-2">
                <label className="flex items-center gap-2 font-extrabold text-[var(--pawapro-navy)]">
                  <input type="checkbox" checked={parts[p.key]} onChange={(e) => setParts((x) => ({ ...x, [p.key]: e.target.checked }))} className="w-5 h-5" />
                  {p.label}
                  {p.errors.length ? <span className="text-xs text-red-700">送れません</span> : <span className="text-xs text-emerald-700">送れます</span>}
                </label>
                {p.errors.map((e, i) => <p key={i} className="text-sm text-red-700">⚠ {e}</p>)}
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
                ⚾ チェックした画面をスカイツリーグに送る
              </button>
            )}
          </div>
        )}
        {sendRes && (
          <div className={`rounded-lg p-3 ${sendRes.ok ? "bg-emerald-50" : "bg-red-50"}`}>
            <p className="font-extrabold">{sendRes.message}</p>
            {sendRes.parts.map((p) => <p key={p.key} className="text-sm">{p.ok ? "✅" : "⚠"} {p.label}：{p.note}</p>)}
          </div>
        )}
      </section>
    </div>
  );
}
