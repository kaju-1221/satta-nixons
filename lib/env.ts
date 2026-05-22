/**
 * 環境変数を一箇所に集約してアクセスする。
 * 不足している場合は明示的に分かるようにする。
 */
function required(name: string): string {
  const v = process.env[name];
  if (!v || v.trim() === "") {
    throw new Error(`Missing required env var: ${name}. .env.local を確認してください。`);
  }
  return v;
}

function optional(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v : undefined;
}

export const env = {
  supabase: {
    url: required("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    serviceRoleKey: optional("SUPABASE_SERVICE_ROLE_KEY"),
  },
  cronSecret: optional("CRON_SECRET"),
  siteUrl: optional("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000",
  geminiApiKey: optional("GEMINI_API_KEY"),
  anthropicApiKey: optional("ANTHROPIC_API_KEY"),
  tsLeague: {
    teamId: optional("TS_LEAGUE_TEAM_ID") ?? "satta",
    password: optional("TS_LEAGUE_PASSWORD"),
  },
  line: {
    accessToken: optional("LINE_CHANNEL_ACCESS_TOKEN"),
    userId: optional("LINE_USER_ID"),
  },
};

export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
};
