import { createCanvas, type Image } from '@napi-rs/canvas'
import {
  drawCircularAvatar,
  drawRoundRect,
  drawTrophyIcon,
  ensureFonts,
  formatNumber,
  truncateText
} from '../utils/cardHelpers'

export interface RankingEntry {
  rank: number
  discordId: string
  displayName: string
  avatar: Image | null
  totalPoints: number
  platinumCount: number
  rareCount: number
  goldCount: number
  isCaller: boolean
}

export interface RankingCardData {
  entries: RankingEntry[]
  page: number
  totalPages: number
  totalPlayers: number
  callerSummary: {
    rank: number
    totalPoints: number
  } | null
}

const WIDTH = 960
const PODIUM_COLORS = {
  1: { border: '#facc15', glow: 'rgba(250, 204, 21, 0.22)', label: '#facc15' },
  2: { border: '#cbd5e1', glow: 'rgba(203, 213, 225, 0.16)', label: '#e2e8f0' },
  3: { border: '#cd7f32', glow: 'rgba(205, 127, 50, 0.18)', label: '#e09a56' }
} as const

export async function renderRankingCard(data: RankingCardData): Promise<Buffer> {
  const font = ensureFonts()
  const showPodium = data.page === 1 && data.entries.length > 0
  const podiumEntries = showPodium ? data.entries.slice(0, 3) : []
  const listEntries = showPodium ? data.entries.slice(3) : data.entries

  const rowH = 50
  const rowGap = 8
  const headerBottom = 114
  const podiumHeight = showPodium ? 204 : 0
  const listTop = showPodium ? headerBottom + podiumHeight + 18 : headerBottom + 10
  const listHeight =
    listEntries.length > 0 ? listEntries.length * rowH + (listEntries.length - 1) * rowGap : 0
  const callerFooterH = data.callerSummary ? 52 : 0
  const height = listTop + listHeight + (listEntries.length > 0 ? 18 : 6) + callerFooterH + 46

  const canvas = createCanvas(WIDTH, height)
  const ctx = canvas.getContext('2d')

  ctx.clearRect(0, 0, WIDTH, height)

  // Painel principal
  drawRoundRect(ctx, 20, 20, WIDTH - 40, height - 40, 24)
  const bgGrad = ctx.createLinearGradient(20, 20, WIDTH - 20, height - 20)
  bgGrad.addColorStop(0, '#13151e')
  bgGrad.addColorStop(0.5, '#191b26')
  bgGrad.addColorStop(1, '#11131b')
  ctx.fillStyle = bgGrad
  ctx.fill()

  ctx.save()
  drawRoundRect(ctx, 20, 20, WIDTH - 40, height - 40, 24)
  ctx.clip()

  const topGlow = ctx.createRadialGradient(WIDTH / 2, 40, 20, WIDTH / 2, 40, 460)
  topGlow.addColorStop(0, 'rgba(250, 204, 21, 0.14)')
  topGlow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = topGlow
  ctx.fillRect(20, 20, WIDTH - 40, 260)

  const topLine = ctx.createLinearGradient(20, 20, WIDTH - 20, 20)
  topLine.addColorStop(0, 'rgba(250, 204, 21, 0.1)')
  topLine.addColorStop(0.5, '#facc15')
  topLine.addColorStop(1, 'rgba(88, 101, 242, 0.4)')
  ctx.fillStyle = topLine
  ctx.fillRect(20, 20, WIDTH - 40, 3)
  ctx.restore()

  drawRoundRect(ctx, 20, 20, WIDTH - 40, height - 40, 24)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // --- CABEÇALHO ---
  await drawTrophyIcon(ctx, 'gold', 50, 46, 36)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#f8fafc'
  ctx.font = `700 26px ${font}`
  ctx.fillText('RANKING GLOBAL', 98, 69)

  ctx.fillStyle = 'rgba(228, 228, 231, 0.56)'
  ctx.font = `500 13.5px ${font}`
  ctx.fillText(
    `TrophyPulse  •  ${formatNumber(data.totalPlayers)} caçador(es) vinculado(s)`,
    98,
    90
  )

  const pageLabel = `PÁGINA ${data.page} / ${data.totalPages}`
  ctx.font = `700 12px ${font}`
  const pageW = ctx.measureText(pageLabel).width + 24
  drawRoundRect(ctx, WIDTH - 50 - pageW, 52, pageW, 28, 14)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#e4e4e7'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(pageLabel, WIDTH - 50 - pageW / 2, 66.5)

  // --- PÓDIO TOP 3 (apenas página 1) ---
  if (showPodium) {
    // Ordem visual: #2 esquerda, #1 centro (mais alto), #3 direita
    const slots: Array<{ entry: RankingEntry; x: number; y: number; h: number }> = []
    const cardW = 266
    const pGap = 21
    const baseStartX = 50 // 50 + 3*266 + 2*21 = 890 (margem direita 50? 960 - 910 = 50!)

    const first = podiumEntries[0]
    const second = podiumEntries[1]
    const third = podiumEntries[2]

    if (second) slots.push({ entry: second, x: baseStartX, y: headerBottom + 24, h: 174 })
    if (first)
      slots.push({ entry: first, x: baseStartX + cardW + pGap, y: headerBottom + 4, h: 194 })
    if (third)
      slots.push({ entry: third, x: baseStartX + (cardW + pGap) * 2, y: headerBottom + 24, h: 174 })

    for (const slot of slots) {
      const { entry, x, y, h } = slot
      const style = PODIUM_COLORS[entry.rank as 1 | 2 | 3] ?? PODIUM_COLORS[3]
      const isFirst = entry.rank === 1

      drawRoundRect(ctx, x, y, cardW, h, 18)
      const pGrad = ctx.createLinearGradient(x, y, x, y + h)
      pGrad.addColorStop(0, style.glow)
      pGrad.addColorStop(1, 'rgba(255, 255, 255, 0.03)')
      ctx.fillStyle = pGrad
      ctx.fill()
      ctx.strokeStyle = entry.isCaller ? '#5865f2' : `${style.border}88`
      ctx.lineWidth = isFirst ? 2 : 1.3
      ctx.stroke()

      // Badge #1 / #2 / #3
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      drawRoundRect(ctx, x + 14, y + 12, 38, 22, 11)
      ctx.fillStyle = style.border
      ctx.fill()
      ctx.fillStyle = '#11131b'
      ctx.font = `700 12px ${font}`
      ctx.fillText(`#${entry.rank}`, x + 33, y + 23.5)

      const avatarR = isFirst ? 34 : 28
      const avatarCy = y + (isFirst ? 58 : 54)
      drawCircularAvatar(
        ctx,
        entry.avatar,
        entry.displayName,
        x + cardW / 2,
        avatarCy,
        avatarR,
        style.border,
        font,
        2.5
      )

      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = '#f8fafc'
      ctx.font = `700 ${isFirst ? 17 : 15.5}px ${font}`
      ctx.fillText(truncateText(ctx, entry.displayName, cardW - 28), x + cardW / 2, y + h - 54)

      ctx.fillStyle = style.label
      ctx.font = `700 ${isFirst ? 20 : 18}px ${font}`
      ctx.fillText(`${formatNumber(entry.totalPoints)} pts`, x + cardW / 2, y + h - 30)

      // Mini stats de troféus
      const miniY = y + h - 22
      const statsCenter = x + cardW / 2
      const statPairs: Array<{ tier: 'platinum' | 'rare' | 'gold'; count: number }> = [
        { tier: 'platinum', count: entry.platinumCount },
        { tier: 'rare', count: entry.rareCount },
        { tier: 'gold', count: entry.goldCount }
      ]
      const spacing = 54
      for (let i = 0; i < statPairs.length; i++) {
        const sx = statsCenter + (i - 1) * spacing - 14
        await drawTrophyIcon(ctx, statPairs[i].tier, sx, miniY, 14)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = 'rgba(228, 228, 231, 0.72)'
        ctx.font = `600 11.5px ${font}`
        ctx.fillText(String(statPairs[i].count), sx + 17, miniY + 7.5)
      }
    }
  }

  // --- LINHAS DA TABELA ---
  const rowX = 50
  const rowW = WIDTH - 100

  for (let i = 0; i < listEntries.length; i++) {
    const entry = listEntries[i]
    const ry = listTop + i * (rowH + rowGap)

    drawRoundRect(ctx, rowX, ry, rowW, rowH, 12)
    ctx.fillStyle = entry.isCaller ? 'rgba(88, 101, 242, 0.16)' : 'rgba(255, 255, 255, 0.032)'
    ctx.fill()
    ctx.strokeStyle = entry.isCaller ? 'rgba(88, 101, 242, 0.6)' : 'rgba(255, 255, 255, 0.06)'
    ctx.lineWidth = 1
    ctx.stroke()

    // Posição
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = entry.isCaller ? '#a5b4fc' : 'rgba(228, 228, 231, 0.65)'
    ctx.font = `700 15px ${font}`
    ctx.fillText(`#${entry.rank}`, rowX + 30, ry + rowH / 2)

    // Avatar
    drawCircularAvatar(
      ctx,
      entry.avatar,
      entry.displayName,
      rowX + 76,
      ry + rowH / 2,
      16,
      entry.isCaller ? '#5865f2' : 'rgba(255,255,255,0.2)',
      font,
      1.5
    )

    // Nome
    ctx.textAlign = 'left'
    ctx.fillStyle = '#f4f4f5'
    ctx.font = `600 15px ${font}`
    ctx.fillText(truncateText(ctx, entry.displayName, 320), rowX + 106, ry + rowH / 2)

    // Contadores de Platina, Rara e Ouro
    const iconBaseX = rowX + 510
    const rowTiers: Array<{ tier: 'platinum' | 'rare' | 'gold'; count: number }> = [
      { tier: 'platinum', count: entry.platinumCount },
      { tier: 'rare', count: entry.rareCount },
      { tier: 'gold', count: entry.goldCount }
    ]
    for (let t = 0; t < rowTiers.length; t++) {
      const tx = iconBaseX + t * 68
      await drawTrophyIcon(ctx, rowTiers[t].tier, tx, ry + rowH / 2 - 9, 18)
      ctx.fillStyle = 'rgba(228, 228, 231, 0.78)'
      ctx.font = `600 13px ${font}`
      ctx.fillText(String(rowTiers[t].count), tx + 24, ry + rowH / 2 + 0.5)
    }

    // Pontos
    ctx.textAlign = 'right'
    ctx.fillStyle = '#facc15'
    ctx.font = `700 15.5px ${font}`
    ctx.fillText(`${formatNumber(entry.totalPoints)} pts`, rowX + rowW - 18, ry + rowH / 2 + 0.5)
  }

  // --- FAIXA DA POSIÇÃO DO PRÓPRIO USUÁRIO ---
  if (data.callerSummary) {
    const fy = height - 46 - callerFooterH
    drawRoundRect(ctx, rowX, fy, rowW, 40, 11)
    ctx.fillStyle = 'rgba(88, 101, 242, 0.12)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(88, 101, 242, 0.35)'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#c7d2fe'
    ctx.font = `600 13px ${font}`
    ctx.fillText(`Sua posição atual: #${data.callerSummary.rank}`, rowX + 16, fy + 20.5)

    ctx.textAlign = 'right'
    ctx.fillStyle = '#f8fafc'
    ctx.font = `700 13.5px ${font}`
    ctx.fillText(
      `${formatNumber(data.callerSummary.totalPoints)} pts`,
      rowX + rowW - 16,
      fy + 20.5
    )
  }

  // --- RODAPÉ ---
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(228, 228, 231, 0.35)'
  ctx.font = `500 11.5px ${font}`
  ctx.fillText('TrophyPulse • Ranking Global', rowX, height - 34)

  ctx.textAlign = 'right'
  ctx.fillText(new Date().toLocaleDateString('pt-BR'), WIDTH - rowX, height - 34)

  return canvas.toBuffer('image/png')
}
