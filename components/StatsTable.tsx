import type { GameStat } from "@/lib/types";

type Props = {
  rows: { player_name: string; stat: GameStat | undefined }[];
};

/** 入力済み成績の確認用テーブル(担当者がスカイツリーグ管理画面に転記する際に見る) */
export default function StatsTable({ rows }: Props) {
  const hasAny = rows.some((r) => r.stat);
  if (!hasAny) {
    return (
      <div className="pawapro-panel p-6 text-center text-base text-zinc-500">
        成績がまだ入力されていません。
      </div>
    );
  }

  const batters = rows.filter((r) => (r.stat?.plate_appearances ?? 0) > 0 || (r.stat?.ab ?? 0) > 0);
  const pitchers = rows.filter((r) => (r.stat?.ip ?? 0) > 0);

  return (
    <div className="space-y-5">
      <div>
        <h4 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
          打者成績
        </h4>
        <div className="pawapro-panel p-3 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-300 text-zinc-600">
                <Th>選手</Th>
                <Th>打席</Th>
                <Th>打数</Th>
                <Th>安打</Th>
                <Th>打点</Th>
                <Th>盗塁</Th>
                <Th>打撃内容</Th>
                <Th>美技</Th>
              </tr>
            </thead>
            <tbody>
              {batters.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-3 text-zinc-400">
                    入力なし
                  </td>
                </tr>
              ) : (
                batters.map(({ player_name, stat }) => (
                  <tr key={player_name} className="border-b border-zinc-100">
                    <Td bold>{player_name}</Td>
                    <Td>{stat?.plate_appearances ?? 0}</Td>
                    <Td>{stat?.ab ?? 0}</Td>
                    <Td>{stat?.hits ?? 0}</Td>
                    <Td>{stat?.rbi ?? 0}</Td>
                    <Td>{stat?.sb ?? 0}</Td>
                    <Td left>{stat?.batting_detail ?? "—"}</Td>
                    <Td left>{stat?.fielding_great ?? "—"}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h4 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
          投手成績
        </h4>
        <div className="pawapro-panel p-3 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-300 text-zinc-600">
                <Th>選手</Th>
                <Th>IP</Th>
                <Th>自責</Th>
                <Th>失点</Th>
                <Th>奪三振</Th>
                <Th>与四球</Th>
                <Th>与死球</Th>
                <Th>被安打</Th>
                <Th>被本塁打</Th>
              </tr>
            </thead>
            <tbody>
              {pitchers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-3 text-zinc-400">
                    入力なし
                  </td>
                </tr>
              ) : (
                pitchers.map(({ player_name, stat }) => (
                  <tr key={player_name} className="border-b border-zinc-100">
                    <Td bold>{player_name}</Td>
                    <Td>{stat?.ip ?? 0}</Td>
                    <Td>{stat?.er ?? 0}</Td>
                    <Td>{stat?.runs_allowed ?? 0}</Td>
                    <Td>{stat?.pitcher_so ?? 0}</Td>
                    <Td>{stat?.pitcher_bb ?? 0}</Td>
                    <Td>{stat?.hbp_allowed ?? 0}</Td>
                    <Td>{stat?.pitcher_h ?? 0}</Td>
                    <Td>{stat?.hr_allowed ?? 0}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-2 py-1 text-center text-xs font-bold whitespace-nowrap">{children}</th>;
}

function Td({
  children,
  bold,
  left,
}: {
  children: React.ReactNode;
  bold?: boolean;
  left?: boolean;
}) {
  return (
    <td
      className={`px-2 py-1 ${left ? "text-left" : "text-center"} ${bold ? "font-extrabold" : "tabular-nums"}`}
    >
      {children}
    </td>
  );
}
