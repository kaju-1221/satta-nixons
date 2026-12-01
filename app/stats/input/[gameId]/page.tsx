import { permanentRedirect } from "next/navigation";

/**
 * 旧「成績入力」画面は廃止し、「成績入力(スカイツリーグに反映)」画面に一本化した。
 * 以前 LINE で配ったリンクや通知のリンクから来た人は、新しい画面へ移動する。
 */
export default async function LegacyStatsInputPage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  permanentRedirect(`/stats/ts/${gameId}`);
}
