# Satta Nixons チーム管理サイト

草野球チーム「Satta Nixons」(東京・スカイツリーグ所属) の幹事業務を効率化するチーム共有 Web サイト。

- **Next.js 16 (App Router) + Vercel**
- **Supabase** (PostgreSQL + Storage)
- **Tailwind v4** (パワプロ風テーマ)
- **TypeScript**
- **Google Gemini API** (試合コメント自動生成)

---

## 機能一覧

| ページ | 機能 |
|---|---|
| **`/` ホーム** | チームロゴ + 集合写真 + 次回試合カード(タップで詳細) + リーグ順位表(自動同期) + 部門別ランキング(タブ式・規定到達/未満で分割) |
| **`/schedule` 日程** | 月カレンダー + 今後の試合 + 過去の試合一覧 |
| **`/schedule/new` 新規** | 試合登録(日時/集合/場所/相手) |
| **`/schedule/[id]` 試合詳細** | 試合情報・出欠登録(誰でも自分を選んで⭕❌🔺)・出席率集計・LINE貼り付け用告知文(出欠依頼/成績入力依頼) |
| **`/lineup/[gameId]` オーダー作成** | 自動生成(出席率×成績で優先度・規定打席到達ボーナス・OPS総合) + 手動編集 + 投手登板表(順序変更可) + 全員打ち/9人打ち切替 + 共有リンクコピー |
| **`/lineup/[gameId]/share` 共有ビュー** | 編集UIなし、LINE等で共有用 |
| **`/stats/input/[gameId]` 成績入力** | 個人別フォーム(打者・投手タブ) + 入力済み一覧 + イニング別スコア + AIコメント生成(Gemini) |
| **`/stats/ts/[gameId]` スカイツリーグに反映** | 打席ごとの結果(スコアブック型)・投手・試合情報(先攻後攻/献上点)・コメント5問を入力 → 「送る内容を確認」で4画面分の中身を確認 → ボタンでスカイツリーグの試合結果・打撃・投手・コメントに送信し、送信後に画面を開き直して反映を確認 |
| **`/players` 選手管理** | 一括同期 + 顔写真 + 背番号 + 紹介文 + 守備位置(9ポジション) + 投手制限 |
| **`/players/[id]/edit` 編集** | 個別編集 + 顔写真アップロード(Supabase Storage) |
| **`/recruitments` 対戦募集** | 公式の対戦募集を日次取得・土曜開催を強調 |
| **`/notifications` 通知** | サイト内通知一覧(成績入力リマインド・対戦募集など) |

### 自動実行(Vercel Cron)

| Cron | 時刻 (JST) | 内容 |
|---|---|---|
| `/api/cron/sync-players` | **毎朝3:00** | 選手プロフィール・成績・順位を公式から同期 |
| `/api/cron/stats-reminder` | 毎朝7:00 | 過去3日以内の試合で成績未入力なら通知 |
| `/api/cron/check-recruitments` | **朝10:30** | 対戦募集をスクレイピング・土曜開催を通知 |

---

## ローカル起動手順

### 1. 依存パッケージ

Node.js 20+ が必要(動作確認は Node.js 24)。

```bash
npm install
```

### 2. Supabase プロジェクトを作成

1. https://supabase.com/ で新規プロジェクト作成
2. SQL Editor で以下を **順番に** 全部実行:
   - `supabase/schema.sql`
   - `supabase/migrations/001_open_access.sql`
   - `supabase/migrations/002_add_missing_columns.sql`
   - `supabase/migrations/003_phase4_extensions.sql`
   - `supabase/migrations/004_lineup_innings.sql`
   - `supabase/migrations/005_lineup_substitution.sql`
   - `supabase/migrations/006_league_standings.sql`
3. **Project Settings → API Keys** で URL / Publishable key / Secret key を取得

### 3. 環境変数

`.env.local.example` をコピーして `.env.local` を作成:

```bash
cp .env.local.example .env.local
```

| 変数 | 必須 | 取得元 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase: API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Supabase: API (Publishable key) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Supabase: API (Secret key) |
| `CRON_SECRET` | ✅ | `openssl rand -hex 32` で生成 |
| `NEXT_PUBLIC_SITE_URL` | ✅ | 開発時 `http://localhost:3000`、本番は Vercel ドメイン |
| `GEMINI_API_KEY` | ✅(コメント生成のみ) | https://aistudio.google.com/apikey |
| `TS_LEAGUE_TEAM_ID` | ✅(対戦募集のみ) | `satta` |
| `TS_LEAGUE_PASSWORD` | ✅(対戦募集のみ) | スカイツリーグ管理画面のパスワード |

### 4. 開発サーバ起動

```bash
npm run dev
```

http://localhost:3000 を開く。

### 5. 初回データ投入

`/players` ページで **「⚾ 公式サイトから同期」** をクリック(約5分かかる)。
選手 28 名 + 成績 + リーグ順位が一括取得される。

---

## Vercel デプロイ手順

### 1. GitHub にプッシュ

```bash
git init
git add .
git commit -m "Initial commit"
gh repo create satta-nixons --private --source=. --push
```

### 2. Vercel に Import

1. https://vercel.com/ → **Add New → Project**
2. GitHub リポジトリを Import
3. **Environment Variables** に `.env.local` の全項目を登録
   - `NEXT_PUBLIC_SITE_URL` は Vercel が割り振るドメイン (例: `https://satta-nixons.vercel.app`) に変更
4. Deploy

### 3. デプロイ後の調整

- Supabase の **Authentication → URL Configuration** に Vercel ドメインを追加
- `NEXT_PUBLIC_SITE_URL` を Vercel ドメインに更新 → 再デプロイ
- Vercel ダッシュボード → **Cron Jobs** に 3 つのジョブが自動登録されているか確認

### 4. プラン選択(重要)

| プラン | Cron | 関数最大実行時間 | 推奨度 |
|---|---|---|---|
| **Hobby (無料)** | 1日2回まで・60秒制限 | 同期処理(5分)が途中で切れる | ⚠️ 制限あり |
| **Pro ($20/月)** | 制限なし・300秒制限 | 同期完走 | ✅ 推奨 |

Hobby のままなら、Cron は手動実行(curl)に変更するか、同期処理を分割する必要があります。

---

## ディレクトリ構成

```
app/
  layout.tsx              共通レイアウト + Header
  page.tsx                ホーム
  schedule/               試合関連
  lineup/[gameId]/        オーダー
  stats/input/[gameId]/   成績入力
  players/                選手管理
  recruitments/           対戦募集
  notifications/          通知
  api/cron/               Vercel Cron
  api/comment/            AIコメント生成API

components/
  Header.tsx, HeaderNav.tsx
  GameForm, MonthCalendar, LineupEditor
  PlayerStatsForm, PlayerStatsSection, StatsTable
  CommentGenerator, InningsScoreEditor
  PositionPicker, PlayerPhotoUploader
  RankingTabs, ShareLinkButton, CopyButton, CopyableField

lib/
  env.ts, types.ts, positions.ts, announce.ts
  supabase/{server,client,admin}.ts
  scraper/{players,scoreof,standings,recruitments}.ts
  lineup-generator/index.ts
  ai/generate-comment.ts
  actions/{games,attendances,lineups,players,stats,photo}.ts

supabase/
  schema.sql              初期スキーマ
  migrations/             追加マイグレーション(001〜006)

scripts/
  scrape-and-enrich.mjs   Node CLI 用一括同期スクリプト

vercel.json               Cron 設定
public/                   ロゴ・集合写真・PWAマニフェスト
```

---

## トラブルシューティング

| 症状 | 対処 |
|---|---|
| 同期に5分以上かかる | スカイツリーグ側のサーバ応答が遅いため。逐次処理で正常 |
| 同期失敗 "positions NOT NULL" | マイグレーション 002 を実行 |
| 「対戦募集が取れない」 | `TS_LEAGUE_PASSWORD` を再確認 |
| AI コメント生成失敗 | `GEMINI_API_KEY` を再確認 |
| 共有リンクが localhost | `NEXT_PUBLIC_SITE_URL` を本番ドメインに |
| Cron が Vercel で動かない | Pro プランへアップグレード or 関数分割 |

---

## ライセンス・注意事項

- スカイツリーグへの送信は `/stats/ts/[gameId]` で幹事がボタンを押したときだけ行います(自動では送りません)。送る前に必ず「送る内容を確認」で中身を確認すること
- この機能には `supabase/migrations/009_ts_league_sync.sql`(games.ts_meta の追加)の実行が必要です
- スクレイピングは **1日1回** に制限(`vercel.json` の Cron で運用)
- 認証情報・APIキーは絶対にコミットしないこと(`.gitignore` で除外済み)
