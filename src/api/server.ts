import crypto from 'node:crypto'
import express, { type Request, type Response } from 'express'
import cors from 'cors'
import { supabase } from '../database/supabase'

const CODE_REGEX = /^TP-[A-F0-9]{6}$/
const STEAM_ID64_REGEX = /^\d{17}$/

const TIER_POINTS: Record<string, number> = {
  bronze: 15,
  silver: 30,
  gold: 90,
  rare: 120,
  platinum: 300
}
const VALID_TIERS = new Set(['bronze', 'silver', 'gold', 'rare', 'platinum'])

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function generateApiToken(): string {
  return `tp_${crypto.randomBytes(32).toString('hex')}`
}

export function startApiServer(): void {
  const app = express()
  const port = Number(process.env.PORT ?? 3333)

  app.use(cors())
  app.use(express.json())

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'trophypulse-bot-api' })
  })

  app.post('/api/link', async (req: Request, res: Response) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : ''
    const rawSteamId = typeof req.body?.steamId64 === 'string' ? req.body.steamId64 : ''

    const code = rawCode.trim().toUpperCase()
    const steamId64 = rawSteamId.trim()

    if (!CODE_REGEX.test(code)) {
      res.status(400).json({
        ok: false,
        error: 'Código inválido. Use o formato TP-XXXXXX gerado pelo /vincular.'
      })
      return
    }

    if (!STEAM_ID64_REGEX.test(steamId64)) {
      res.status(400).json({
        ok: false,
        error: 'SteamID64 inválido.'
      })
      return
    }

    try {
      // 1. Busca o código temporário no Supabase
      const { data: linkRow, error: linkError } = await supabase
        .from('link_codes')
        .select('code, discord_id, expires_at')
        .eq('code', code)
        .maybeSingle()

      if (linkError) {
        console.error('[POST /api/link] Erro ao consultar link_codes:', linkError)
        res.status(500).json({ ok: false, error: 'Erro interno ao validar código.' })
        return
      }

      if (!linkRow) {
        res.status(404).json({ ok: false, error: 'Código inválido ou não encontrado.' })
        return
      }

      // 2. Verifica se já expirou (10 min)
      if (new Date(linkRow.expires_at).getTime() < Date.now()) {
        await supabase.from('link_codes').delete().eq('code', code)
        res.status(400).json({ ok: false, error: 'Código expirado. Gere um novo com /vincular.' })
        return
      }

      // 3. Gera o apiToken definitivo e salva apenas o hash SHA-256
      const apiToken = generateApiToken()
      const tokenHash = hashToken(apiToken)

      const { error: upsertError } = await supabase
        .from('users')
        .upsert(
          {
            discord_id: linkRow.discord_id,
            steam_id64: steamId64,
            token_hash: tokenHash,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'discord_id' }
        )

      if (upsertError) {
        // Caso o mesmo steam_id64 já esteja vinculado a outra conta Discord
        if (upsertError.code === '23505') {
          res.status(409).json({
            ok: false,
            error: 'Este SteamID64 já está vinculado a outra conta do Discord.'
          })
          return
        }

        console.error('[POST /api/link] Erro ao salvar em users:', upsertError)
        res.status(500).json({ ok: false, error: 'Erro ao salvar vínculo no banco.' })
        return
      }

      // 4. Remove o código usado (uso único)
      await supabase.from('link_codes').delete().eq('code', code)

      res.status(200).json({
        ok: true,
        apiToken,
        discordId: linkRow.discord_id
      })
    } catch (err) {
      console.error('[POST /api/link] Erro inesperado:', err)
      res.status(500).json({ ok: false, error: 'Erro interno no servidor.' })
    }
  })

  app.post('/api/achievements/sync', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization ?? ''
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

    if (!token) {
      res.status(401).json({ ok: false, error: 'Token de autenticação ausente.' })
      return
    }

    const tokenHash = hashToken(token)

    try {
      // 1. Valida o apiToken na tabela users
      const { data: userRow, error: userError } = await supabase
        .from('users')
        .select('discord_id, steam_id64')
        .eq('token_hash', tokenHash)
        .maybeSingle()

      if (userError || !userRow) {
        res.status(401).json({ ok: false, error: 'Token inválido ou conta desvinculada.' })
        return
      }

      const rawItems = Array.isArray(req.body?.achievements) ? req.body.achievements : []
      if (rawItems.length === 0) {
        res.status(200).json({ ok: true, synced: 0 })
        return
      }

      // 2. Normaliza e monta o payload para upsert em lote (sem duplicar)
      const rows = rawItems
        .filter(
          (item: Record<string, unknown>) =>
            item &&
            typeof item.appId === 'number' &&
            typeof item.apiName === 'string' &&
            typeof item.title === 'string'
        )
        .map((item: Record<string, unknown>) => {
          const tier =
            typeof item.tier === 'string' && VALID_TIERS.has(item.tier) ? item.tier : 'bronze'
          const unlockedAt =
            typeof item.unlockedAt === 'number' && item.unlockedAt > 0
              ? new Date(item.unlockedAt * 1000).toISOString()
              : new Date().toISOString()

          return {
            discord_id: userRow.discord_id,
            steam_id64: userRow.steam_id64,
            app_id: item.appId,
            api_name: item.apiName,
            game_name: typeof item.gameName === 'string' ? item.gameName : `App ${item.appId}`,
            title: item.title,
            tier,
            rarity: typeof item.rarity === 'number' ? item.rarity : null,
            points: TIER_POINTS[tier] ?? 15,
            unlocked_at: unlockedAt
          }
        })

      if (rows.length > 0) {
        const { error: upsertError } = await supabase
          .from('achievements')
          .upsert(rows, {
            onConflict: 'steam_id64,app_id,api_name',
            ignoreDuplicates: true
          })

        if (upsertError) {
          console.error('[POST /api/achievements/sync] Erro no upsert:', upsertError)
          res.status(500).json({ ok: false, error: 'Erro ao salvar conquistas no Supabase.' })
          return
        }
      }

      // 3. Recalcula os totais do usuário com base no que está salvo no Supabase
      const { data: allAch, error: fetchError } = await supabase
        .from('achievements')
        .select('tier, points')
        .eq('discord_id', userRow.discord_id)

      if (fetchError) {
        console.error('[POST /api/achievements/sync] Erro ao recalcular totais:', fetchError)
        res.status(500).json({ ok: false, error: 'Erro ao recalcular estatísticas.' })
        return
      }

      const counts = { bronze: 0, silver: 0, gold: 0, rare: 0, platinum: 0 }
      let totalPoints = 0

      for (const a of allAch ?? []) {
        totalPoints += a.points ?? 0
        if (a.tier in counts) {
          counts[a.tier as keyof typeof counts]++
        }
      }

      await supabase
        .from('users')
        .update({
          total_points: totalPoints,
          bronze_count: counts.bronze,
          silver_count: counts.silver,
          gold_count: counts.gold,
          rare_count: counts.rare,
          platinum_count: counts.platinum,
          updated_at: new Date().toISOString()
        })
        .eq('discord_id', userRow.discord_id)

      res.status(200).json({
        ok: true,
        synced: rows.length,
        total: (allAch ?? []).length,
        totalPoints
      })
    } catch (err) {
      console.error('[POST /api/achievements/sync] Erro inesperado:', err)
      res.status(500).json({ ok: false, error: 'Erro interno no servidor.' })
    }
  })

  app.listen(port, () => {
    console.log(`[TrophyPulse API] Rodando em http://localhost:${port}`)
  })
}
