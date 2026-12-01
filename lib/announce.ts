import type { Game } from "@/lib/types";

type AnnounceParams = {
  game: Game;
  siteUrl?: string;
  attendingCount?: number;
  absentCount?: number;
  undecidedCount?: number;
};

const W = ["日", "月", "火", "水", "木", "金", "土"];

/**
 * LINEノートに貼る告知文を生成する。
 */
export function generateAnnounceText({
  game,
  siteUrl,
  attendingCount,
  absentCount,
  undecidedCount,
}: AnnounceParams): string {
  const d = new Date(game.game_date);
  const dateLabel = isNaN(d.getTime())
    ? game.game_date
    : `${d.getMonth() + 1}/${d.getDate()}(${W[d.getDay()]})`;

  const lines: string[] = [];
  lines.push("【次回試合のお知らせ】");
  lines.push("");
  lines.push(`📅 日時: ${dateLabel}` + (game.start_time ? ` ${game.start_time.slice(0, 5)}試合開始` : ""));
  if (game.meet_time) lines.push(`🕒 集合: ${game.meet_time.slice(0, 5)}`);
  if (game.location) lines.push(`📍 場所: ${game.location}`);
  if (game.location_url) lines.push(`   🗺 ${game.location_url}`);
  lines.push(`⚾ 対戦: ${game.opponent_name ?? "未定"}`);
  if (game.opponent_url) lines.push(`   📊 相手チーム成績: ${game.opponent_url}`);
  lines.push("");

  if (
    typeof attendingCount === "number" ||
    typeof absentCount === "number" ||
    typeof undecidedCount === "number"
  ) {
    lines.push(
      `現状: ⭕ ${attendingCount ?? 0} / ❌ ${absentCount ?? 0} / 🔺 ${undecidedCount ?? 0}`
    );
    lines.push("");
  }

  if (siteUrl) {
    lines.push("出欠の登録は下記からお願いします👇");
    lines.push(`${siteUrl}/schedule/${game.id}`);
  }

  return lines.join("\n");
}

/**
 * 試合後に各選手に「成績入力のお願い」を送る告知文を生成する。
 */
export function generateStatsRequestText({
  game,
  siteUrl,
}: {
  game: Game;
  siteUrl?: string;
}): string {
  const d = new Date(game.game_date);
  const dateLabel = isNaN(d.getTime())
    ? game.game_date
    : `${d.getMonth() + 1}/${d.getDate()}(${W[d.getDay()]})`;

  const lines: string[] = [];
  lines.push("【成績入力のお願い】");
  lines.push("本日の試合お疲れ様でした!");
  lines.push("");
  lines.push(`📅 日時: ${dateLabel}`);
  lines.push(`⚾ 対戦: ${game.opponent_name ?? "未定"}`);
  if (game.our_score !== null && game.opp_score !== null) {
    const win =
      game.our_score > game.opp_score
        ? "🎉勝利"
        : game.our_score < game.opp_score
          ? "敗戦"
          : "引き分け";
    lines.push(`📊 スコア: ${game.our_score} - ${game.opp_score} (${win})`);
  }
  lines.push("");
  lines.push("スカイツリーグへの転記期限が3日以内です。");
  lines.push("各自、下記URLを開いて自分の名前をタップし、成績入力をお願いします🙏");
  lines.push("");
  if (siteUrl) lines.push(`${siteUrl}/stats/ts/${game.id}`);
  lines.push("");
  lines.push("ご協力よろしくお願いします!");
  return lines.join("\n");
}
