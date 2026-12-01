/**
 * アプリ全体で使う型定義
 */

export type PlayerStats = {
  /** 打率 */
  avg?: number;
  /** 出塁率(推定: (h+bb)/(ab+bb)) */
  obp?: number;
  /** 長打率(推定: (h+3*hr)/ab) */
  slg?: number;
  /** OPS = OBP + SLG */
  ops?: number;
  /** 本塁打 */
  hr?: number;
  /** 打点 */
  rbi?: number;
  /** 盗塁 */
  sb?: number;
  /** 安打 */
  hits?: number;
  /** 打数 */
  ab?: number;
  /** 四死球 */
  bb?: number;
  /** 規定打席到達 */
  qualified?: boolean;
  /** 防御率 */
  era?: number;
  /** WHIP */
  whip?: number;
  /** 勝利数(投手) */
  wins?: number;
  /** 敗戦数(投手) */
  losses?: number;
  /** セーブ数(投手) */
  saves?: number;
  /** 投球イニング(投手) */
  innings_pitched?: number;
  /** 投手の規定到達 */
  pitcher_qualified?: boolean;
  /** 二塁打 */
  doubles?: number;
  /** 三塁打 */
  triples?: number;
  /** 得点 */
  runs?: number;
  /** 打席数 */
  pa?: number;
  /** 死球 */
  hbp?: number;
  /** 三振 */
  so?: number;
  /** 試合数 */
  games?: number;
  // 公式サイト由来のメタ情報
  number?: string;
  experience?: string;
  /** マネージャー(オーダーに入れない)。選手管理画面で設定 */
  is_manager?: boolean;
  profile_text?: string | null;
  profile_url?: string;
  /** その他生データ */
  raw?: Record<string, unknown>;
};

export type Player = {
  id: string;
  external_id: string | null;
  name: string;
  positions: string[];
  is_pitcher_limited: boolean;
  stats_json: PlayerStats;
  source_url: string | null;
  last_synced_at: string | null;
  photo_url: string | null;
};

export type Game = {
  id: string;
  game_date: string;
  start_time: string | null;
  meet_time: string | null;
  location: string | null;
  location_url: string | null;
  opponent_name: string | null;
  opponent_id: string | null;
  opponent_url: string | null;
  our_score: number | null;
  opp_score: number | null;
  status: "scheduled" | "done" | "canceled";
  final_comment: string | null;
  batting_mode: "all" | "nine" | null;
};

export type InningsScore = {
  id: string;
  game_id: string;
  inning: number;
  our_score: number;
  opp_score: number;
};

export type GameStat = {
  id: string;
  game_id: string;
  player_id: string;
  // 打者
  plate_appearances: number | null;
  ab: number | null;
  hits: number | null;
  rbi: number | null;
  sb: number | null;
  batting_detail: string | null;
  fielding_great: string | null;
  // 投手
  ip: number | null;
  er: number | null;
  runs_allowed: number | null;
  pitcher_so: number | null;
  pitcher_bb: number | null;
  hbp_allowed: number | null;
  pitcher_h: number | null;
  hr_allowed: number | null;
};

export type StandingsRow = {
  rank: number;
  team: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  win_rate: number | null;
};
