-- 1. Vínculo Steam ↔ Discord + cache de pontos para o ranking
CREATE TABLE users (
  discord_id TEXT PRIMARY KEY,
  steam_id64 TEXT UNIQUE NOT NULL,
  token_hash TEXT,
  total_points INTEGER DEFAULT 0,
  bronze_count INTEGER DEFAULT 0,
  silver_count INTEGER DEFAULT 0,
  gold_count INTEGER DEFAULT 0,
  rare_count INTEGER DEFAULT 0,
  platinum_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Códigos temporários do comando /vincular
CREATE TABLE link_codes (
  code TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Configuração de cada servidor Discord
CREATE TABLE guilds (
  guild_id TEXT PRIMARY KEY,
  announcement_channel_id TEXT,
  min_tier TEXT DEFAULT 'bronze' CHECK (min_tier IN ('bronze', 'silver', 'gold', 'rare', 'platinum')),
  notify_platinum BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Histórico de conquistas (evita duplicidade e alimenta o ranking)
CREATE TABLE achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  discord_id TEXT REFERENCES users(discord_id) ON DELETE CASCADE,
  steam_id64 TEXT NOT NULL,
  app_id INTEGER NOT NULL,
  api_name TEXT NOT NULL,
  game_name TEXT NOT NULL,
  title TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('bronze', 'silver', 'gold', 'rare', 'platinum')),
  rarity NUMERIC(5,2),
  points INTEGER NOT NULL DEFAULT 0,
  unlocked_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (steam_id64, app_id, api_name)
);

-- Índices para deixar /ranking e consultas rápidas
CREATE INDEX idx_users_total_points ON users (total_points DESC);
CREATE INDEX idx_achievements_steam_id ON achievements (steam_id64);
CREATE INDEX idx_link_codes_expires ON link_codes (expires_at);
