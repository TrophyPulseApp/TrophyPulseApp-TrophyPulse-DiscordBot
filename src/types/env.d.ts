declare namespace NodeJS {
  interface ProcessEnv {
    DISCORD_BOT_TOKEN: string;
    DISCORD_APP_ID: string;
    DISCORD_PUBLIC_KEY: string;
    SUPABASE_PASSWORD: string;
    SUPABASE_URL: string;
    SUPABASE_SERVICE_ROLE_KEY: string;
  }
}
