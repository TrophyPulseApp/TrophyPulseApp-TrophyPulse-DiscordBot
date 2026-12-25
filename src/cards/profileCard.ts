import { createCanvas, type Image } from '@napi-rs/canvas'
import {
  TIER_META,
  computeLevel,
  drawCircularAvatar,
  drawRoundRect,
  drawTrophyIcon,
  ensureFonts,
  formatNumber,
  truncateText,
  type TrophyTier
} from '../utils/cardHelpers'

export interface RecentAchievementItem {
  title: string
  gameName: string
  tier: TrophyTier
  points: number
}

export interface ProfileCardData {
  displayName: string
  username: string
  steamId64: string
  avatar: Image | null
  rankPosition: number
  totalPoints: number
  counts: Record<TrophyTier, number>
  recentAchievements: RecentAchievementItem[]
}

const WIDTH = 960
const HEIGHT = 560

export async function renderProfileCard(data: ProfileCardData): Promise<Buffer> {
  const font = ensureFonts()
  const canvas = createCanvas(WIDTH, HEIGHT)
  const ctx = canvas.getContext('2d')

  const levelInfo = computeLevel(data.totalPoints)
  const totalTrophies =
    data.counts.bronze +
    data.counts.silver +
    data.counts.gold +
    data.counts.rare +
    data.counts.platinum

  // Cor de destaque dinâmica conforme o maior marco do jogador
  const accent =
    data.counts.platinum > 0
      ? '#cbd5e1'
      : data.counts.rare > 0
        ? '#a855f7'
        : data.counts.gold > 0
          ? '#facc15'
          : '#5865f2'

  // Fundo externo transparente sutilmente arredondado
  ctx.clearRect(0, 0, WIDTH, HEIGHT)

  // Painel principal (estilo PS5 escuro)
  drawRoundRect(ctx, 20, 20, WIDTH - 40, HEIGHT - 40, 24)
  const bgGrad = ctx.createLinearGradient(20, 20, WIDTH - 20, HEIGHT - 20)
  bgGrad.addColorStop(0, '#13151e')
  bgGrad.addColorStop(0.55, '#191b26')
  bgGrad.addColorStop(1, '#11131b')
  ctx.fillStyle = bgGrad
  ctx.fill()

  // Brilho radial decorativo no topo direito (com clip do card)
  ctx.save()
  drawRoundRect(ctx, 20, 20, WIDTH - 40, HEIGHT - 40, 24)
  ctx.clip()

  const glow = ctx.createRadialGradient(840, 60, 20, 840, 60, 380)
  glow.addColorStop(0, `${accent}33`)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(20, 20, WIDTH - 40, HEIGHT - 40)

  const glowLeft = ctx.createRadialGradient(110, 100, 10, 110, 100, 260)
  glowLeft.addColorStop(0, 'rgba(88, 101, 242, 0.22)')
  glowLeft.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowLeft
  ctx.fillRect(20, 20, WIDTH - 40, HEIGHT - 40)

  // Faixa superior bem fina em gradiente
  const topLine = ctx.createLinearGradient(20, 20, WIDTH - 20, 20)
  topLine.addColorStop(0, '#5865f2')
  topLine.addColorStop(0.5, accent)
  topLine.addColorStop(1, 'rgba(255,255,255,0.08)')
  ctx.fillStyle = topLine
  ctx.fillRect(20, 20, WIDTH - 40, 3)
  ctx.restore()

  // Borda sutil externa
  drawRoundRect(ctx, 20, 20, WIDTH - 40, HEIGHT - 40, 24)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // --- CABEÇALHO ---
  drawCircularAvatar(ctx, data.avatar, data.displayName, 98, 102, 46, accent, font, 3)

  // Badge de nível encaixado na base do avatar
  const lvLabel = `NV ${levelInfo.level}`
  ctx.font = `700 12px ${font}`
  const lvW = Math.max(54, ctx.measureText(lvLabel).width + 18)
  drawRoundRect(ctx, 98 - lvW / 2, 136, lvW, 24, 12)
  ctx.fillStyle = '#5865f2'
  ctx.fill()
  ctx.strokeStyle = '#13151e'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(lvLabel, 98, 148.5)

  // Nome, handle e título
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#f8fafc'
  ctx.font = `700 30px ${font}`
  ctx.fillText(truncateText(ctx, data.displayName, 460), 166, 90)

  ctx.fillStyle = 'rgba(228, 228, 231, 0.62)'
  ctx.font = `500 15px ${font}`
  ctx.fillText(truncateText(ctx, `@${data.username}  •  ${levelInfo.title}`, 460), 166, 116)

  // Chip SteamID64
  const steamChipText = `SteamID64: ${data.steamId64}`
  ctx.font = `500 12px ${font}`
  const chipW = ctx.measureText(steamChipText).width + 20
  drawRoundRect(ctx, 166, 128, chipW, 24, 7)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = 'rgba(228, 228, 231, 0.72)'
  ctx.textBaseline = 'middle'
  ctx.fillText(steamChipText, 176, 140.5)

  // Coluna direita: Posição global + Pontos + Total de troféus
  const rankBadgeText = `#${data.rankPosition} GLOBAL`
  ctx.font = `700 13px ${font}`
  const rankW = ctx.measureText(rankBadgeText).width + 26
  const rankX = WIDTH - 50 - rankW
  drawRoundRect(ctx, rankX, 58, rankW, 30, 15)
  ctx.fillStyle = data.rankPosition <= 3 ? 'rgba(250, 204, 21, 0.16)' : 'rgba(88, 101, 242, 0.18)'
  ctx.fill()
  ctx.strokeStyle = data.rankPosition <= 3 ? 'rgba(250, 204, 21, 0.5)' : 'rgba(88, 101, 242, 0.45)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = data.rankPosition <= 3 ? '#facc15' : '#a5b4fc'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(rankBadgeText, rankX + rankW / 2, 73.5)

  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 28px ${font}`
  ctx.fillText(`${formatNumber(data.totalPoints)} pts`, WIDTH - 50, 122)

  ctx.fillStyle = 'rgba(228, 228, 231, 0.55)'
  ctx.font = `500 13px ${font}`
  ctx.fillText(`${formatNumber(totalTrophies)} troféus desbloqueados`, WIDTH - 50, 145)

  // --- BARRA DE PROGRESSO DE NÍVEL ---
  const barX = 50
  const barW = WIDTH - 100
  const barY = 196
  const barH = 12
  const pct = Math.round(levelInfo.progress * 100)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(228, 228, 231, 0.72)'
  ctx.font = `600 12.5px ${font}`
  ctx.fillText(`PROGRESSO PARA O NÍVEL ${levelInfo.level + 1}`, barX, barY - 10)

  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(228, 228, 231, 0.58)'
  ctx.font = `500 12.5px ${font}`
  ctx.fillText(
    `${formatNumber(levelInfo.currentXp)} / ${formatNumber(levelInfo.requiredXp)} pts (${pct}%)`,
    barX + barW,
    barY - 10
  )

  drawRoundRect(ctx, barX, barY, barW, barH, 6)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)'
  ctx.fill()

  const fillW = Math.max(pct > 0 ? 12 : 0, Math.round(barW * levelInfo.progress))
  if (fillW > 0) {
    drawRoundRect(ctx, barX, barY, fillW, barH, 6)
    const xpGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY)
    xpGrad.addColorStop(0, '#5865f2')
    xpGrad.addColorStop(0.6, '#38bdf8')
    xpGrad.addColorStop(1, accent)
    ctx.fillStyle = xpGrad
    ctx.fill()
  }

  // --- GRADE DE TROFÉUS ---
  const tiers: TrophyTier[] = ['platinum', 'rare', 'gold', 'silver', 'bronze']
  const gap = 15
  const tileW = (barW - gap * 4) / 5
  const tileH = 110
  const tileY = 232

  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i]
    const meta = TIER_META[tier]
    const tx = barX + i * (tileW + gap)

    drawRoundRect(ctx, tx, tileY, tileW, tileH, 16)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.032)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)'
    ctx.lineWidth = 1
    ctx.stroke()

    // Barra inferior colorida do tier (clip)
    ctx.save()
    drawRoundRect(ctx, tx, tileY, tileW, tileH, 16)
    ctx.clip()
    ctx.fillStyle = meta.color
    ctx.fillRect(tx, tileY + tileH - 4, tileW, 4)
    ctx.restore()

    await drawTrophyIcon(ctx, tier, tx + tileW / 2 - 17, tileY + 14, 34)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#f8fafc'
    ctx.font = `700 24px ${font}`
    ctx.fillText(formatNumber(data.counts[tier]), tx + tileW / 2, tileY + 76)

    ctx.fillStyle = meta.color
    ctx.font = `600 11px ${font}`
    ctx.fillText(meta.label.toUpperCase(), tx + tileW / 2, tileY + 95)
  }

  // --- ÚLTIMAS CONQUISTAS ---
  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(228, 228, 231, 0.65)'
  ctx.font = `600 12px ${font}`
  ctx.fillText('CONQUISTAS RECENTES', barX, 368)

  const rowStartY = 380
  const rowH = 36
  const rowGap = 8

  if (data.recentAchievements.length === 0) {
    drawRoundRect(ctx, barX, rowStartY, barW, 122, 14)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)'
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(228, 228, 231, 0.45)'
    ctx.font = `500 14px ${font}`
    ctx.fillText(
      'Nenhuma conquista sincronizada ainda. Jogue com o TrophyPulse aberto!',
      barX + barW / 2,
      rowStartY + 61
    )
  } else {
    const items = data.recentAchievements.slice(0, 3)
    for (let i = 0; i < items.length; i++) {
      const ach = items[i]
      const meta = TIER_META[ach.tier] ?? TIER_META.bronze
      const ry = rowStartY + i * (rowH + rowGap)

      drawRoundRect(ctx, barX, ry, barW, rowH, 10)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.032)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)'
      ctx.lineWidth = 1
      ctx.stroke()

      await drawTrophyIcon(ctx, ach.tier, barX + 10, ry + 7, 22)

      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#f4f4f5'
      ctx.font = `600 13.5px ${font}`
      const titleText = truncateText(ctx, ach.title, 390)
      ctx.fillText(titleText, barX + 42, ry + rowH / 2)

      const gameX = barX + 42 + ctx.measureText(titleText).width + 12
      const remainingW = barX + barW - 105 - gameX
      if (remainingW > 60) {
        ctx.fillStyle = 'rgba(228, 228, 231, 0.45)'
        ctx.font = `400 12.5px ${font}`
        ctx.fillText(truncateText(ctx, `— ${ach.gameName}`, remainingW), gameX, ry + rowH / 2)
      }

      // Badge de pontos à direita
      ctx.textAlign = 'right'
      ctx.fillStyle = meta.color
      ctx.font = `700 12.5px ${font}`
      ctx.fillText(`+${formatNumber(ach.points)} pts`, barX + barW - 14, ry + rowH / 2)
    }
  }

  // --- RODAPÉ ---
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(228, 228, 231, 0.35)'
  ctx.font = `500 11.5px ${font}`
  ctx.fillText('TrophyPulse • Perfil da Comunidade', barX, HEIGHT - 36)

  ctx.textAlign = 'right'
  ctx.fillText(new Date().toLocaleDateString('pt-BR'), WIDTH - barX, HEIGHT - 36)

  return canvas.toBuffer('image/png')
}
