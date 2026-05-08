/**
 * https://ts-league.com/team/satta/playerdeta.php から取得した選手マスタ初期データ。
 * 公式ページが table 形式ではなくセクション分類の div 構造のため、
 * Phase 2 では取得済みデータをハードコードして一括登録するアクションで使用。
 * Phase 4 以降で本番のスクレイパーを実HTML構造に合わせて書き換え予定。
 */
export type InitialPlayer = {
  name: string;
  number: string;
  positions: string[];
  experience: string;
  is_pitcher_limited: boolean;
};

export const INITIAL_PLAYERS: InitialPlayer[] = [
  // 外野手
  { name: "櫛田", number: "00", positions: ["外野手"], experience: "中学野球まで", is_pitcher_limited: false },
  { name: "助っ人②", number: "001", positions: ["外野手"], experience: "小学野球まで", is_pitcher_limited: false },
  { name: "石井", number: "10", positions: ["外野手"], experience: "草野球のみ", is_pitcher_limited: false },
  { name: "大村", number: "11", positions: ["外野手"], experience: "中学野球まで", is_pitcher_limited: false },
  { name: "安野悠人", number: "16", positions: ["外野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "中島", number: "49", positions: ["外野手"], experience: "小学野球まで", is_pitcher_limited: false },
  { name: "森本", number: "7", positions: ["外野手"], experience: "中学野球まで", is_pitcher_limited: false },
  { name: "清水天智", number: "77", positions: ["外野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "古谷匠", number: "8", positions: ["外野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "佐々木", number: "9", positions: ["外野手"], experience: "草野球のみ", is_pitcher_limited: false },
  // 内野手
  { name: "助っ人１", number: "000", positions: ["内野手"], experience: "小学野球まで", is_pitcher_limited: false },
  { name: "菊池", number: "18", positions: ["内野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "古谷一真", number: "2", positions: ["内野手"], experience: "大学野球以上", is_pitcher_limited: false },
  { name: "黒川拓真", number: "23", positions: ["内野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "石川", number: "24", positions: ["内野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "宮本新平", number: "25", positions: ["内野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "小幡", number: "3", positions: ["内野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "妻鳥", number: "33", positions: ["内野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "樋渡", number: "41", positions: ["内野手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "松倉", number: "6", positions: ["内野手"], experience: "大学野球以上", is_pitcher_limited: false },
  { name: "佐々木勇季", number: "99", positions: ["内野手"], experience: "中学野球まで", is_pitcher_limited: false },
  // 捕手
  { name: "大嶋", number: "12", positions: ["捕手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "伏屋", number: "21", positions: ["捕手"], experience: "高校野球まで", is_pitcher_limited: false },
  { name: "阿部", number: "22", positions: ["捕手"], experience: "中学野球まで", is_pitcher_limited: false },
  // 投手
  { name: "岩田", number: "1", positions: ["投手"], experience: "高校野球まで", is_pitcher_limited: true },
  { name: "對馬", number: "19", positions: ["投手"], experience: "中学野球まで", is_pitcher_limited: false },
  // その他
  { name: "江藤新平", number: "29", positions: ["その他"], experience: "草野球のみ", is_pitcher_limited: false },
  { name: "きょうか", number: "55", positions: ["その他"], experience: "助っ人・マネージャー", is_pitcher_limited: false },
];
