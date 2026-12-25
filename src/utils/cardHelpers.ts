import fs from 'node:fs'
import path from 'node:path'
import { GlobalFonts, loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas'

export type TrophyTier = 'bronze' | 'silver' | 'gold' | 'rare' | 'platinum'

export const TIER_META: Record<TrophyTier, { label: string; color: string; bg: string }> = {
  bronze: { label: 'Bronze', color: '#cd7f32', bg: 'rgba(205, 127, 50, 0.14)' },
  silver: { label: 'Prata', color: '#c0c0c0', bg: 'rgba(192, 192, 192, 0.14)' },
  gold: { label: 'Ouro', color: '#ffd700', bg: 'rgba(255, 215, 0, 0.14)' },
  rare: { label: 'Rara', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
  platinum: { label: 'Platina', color: '#e5e4e2', bg: 'rgba(229, 228, 226, 0.18)' }
}

const FONT_CANDIDATES = [
  { file: 'Inter-Regular.ttf', family: 'TrophyInter' },
  { file: 'Inter-SemiBold.ttf', family: 'TrophyInter' },
  { file: 'Inter-Bold.ttf', family: 'TrophyInter' }
]

let fontsInitialized = false
let hasCustomFont = false

export function ensureFonts(): string {
  if (!fontsInitialized) {
    fontsInitialized = true
    const fontsDir = path.resolve(process.cwd(), 'assets', 'fonts')
    for (const candidate of FONT_CANDIDATES) {
      const fullPath = path.join(fontsDir, candidate.file)
      if (fs.existsSync(fullPath)) {
        try {
          GlobalFonts.registerFromPath(fullPath, candidate.family)
          hasCustomFont = true
        } catch (err) {
          console.warn(`[cards] Falha ao registrar fonte ${candidate.file}:`, err)
        }
      }
    }
  }
  return hasCustomFont
    ? '"TrophyInter", "Noto Sans", "DejaVu Sans", sans-serif'
    : '"Inter", "Noto Sans", "Liberation Sans", "DejaVu Sans", sans-serif'
}

export interface LevelInfo {
  level: number
  currentXp: number
  requiredXp: number
  progress: number
  title: string
}

export function computeLevel(totalPoints: number): LevelInfo {
  let level = 1
  let remaining = Math.max(0, Math.floor(totalPoints))
  let requiredXp = 100

  while (remaining >= requiredXp) {
    remaining -= requiredXp
    level++
    requiredXp = 100 + (level - 1) * 50
  }

  let title = 'Iniciante'
  if (level >= 30) title = 'Lenda da Platina'
  else if (level >= 20) title = 'Mestre dos Troféus'
  else if (level >= 12) title = 'Veterano'
  else if (level >= 6) title = 'Caçador'
  else if (level >= 3) title = 'Explorador'

  return {
    level,
    currentXp: remaining,
    requiredXp,
    progress: requiredXp > 0 ? Math.min(1, remaining / requiredXp) : 0,
    title
  }
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value)
}

export function drawRoundRect(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

export function truncateText(ctx: SKRSContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let trimmed = text
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1)
  }
  return `${trimmed}…`
}

export async function loadRemoteImage(url: string): Promise<Image | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) return null
    const arrayBuffer = await res.arrayBuffer()
    return await loadImage(Buffer.from(arrayBuffer))
  } catch {
    return null
  }
}

const trophyIconCache = new Map<TrophyTier, Image | null>()

export async function getTrophyIcon(tier: TrophyTier): Promise<Image | null> {
  if (trophyIconCache.has(tier)) {
    return trophyIconCache.get(tier) ?? null
  }

  const iconPath = path.resolve(process.cwd(), 'assets', 'trophies', `trophy-${tier}.png`)
  if (!fs.existsSync(iconPath)) {
    trophyIconCache.set(tier, null)
    return null
  }

  try {
    const img = await loadImage(iconPath)
    trophyIconCache.set(tier, img)
    return img
  } catch {
    trophyIconCache.set(tier, null)
    return null
  }
}

export async function drawTrophyIcon(
  ctx: SKRSContext2D,
  tier: TrophyTier,
  x: number,
  y: number,
  size: number
): Promise<void> {
  const img = await getTrophyIcon(tier)
  if (img) {
    const ratio = Math.min(size / img.width, size / img.height)
    const drawW = img.width * ratio
    const drawH = img.height * ratio
    ctx.drawImage(img, x + (size - drawW) / 2, y + (size - drawH) / 2, drawW, drawH)
    return
  }

  // Fallback vetorial limpo se o PNG ainda não tiver sido copiado para assets/trophies/
  const color = TIER_META[tier].color
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 32, size / 32)
  ctx.fillStyle = color

  // Taça
  ctx.beginPath()
  ctx.moveTo(9, 6)
  ctx.lineTo(23, 6)
  ctx.lineTo(21, 16)
  ctx.quadraticCurveTo(20, 21, 16, 21)
  ctx.quadraticCurveTo(12, 21, 11, 16)
  ctx.closePath()
  ctx.fill()

  // Haste e base
  ctx.fillRect(14.5, 20, 3, 5)
  drawRoundRect(ctx, 10, 24.5, 12, 3.2, 1.4)
  ctx.fill()

  // Alças laterais
  ctx.strokeStyle = color
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.arc(9, 11.5, 3.5, Math.PI * 0.55, Math.PI * 1.45)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(23, 11.5, 3.5, -Math.PI * 0.45, Math.PI * 0.45)
  ctx.stroke()

  ctx.restore()
}

export function drawCircularAvatar(
  ctx: SKRSContext2D,
  img: Image | null,
  fallbackName: string,
  cx: number,
  cy: number,
  radius: number,
  ringColor: string,
  fontFamily: string,
  ringWidth = 3
): void {
  // Anel externo
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius + ringWidth, 0, Math.PI * 2)
  ctx.fillStyle = ringColor
  ctx.fill()

  // Fundo + recorte interno
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()

  if (img) {
    ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2)
  } else {
    ctx.fillStyle = '#262938'
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)
    ctx.fillStyle = '#f4f4f5'
    ctx.font = `700 ${Math.round(radius * 0.72)}px ${fontFamily}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const letter = (fallbackName.trim()[0] || '?').toUpperCase()
    ctx.fillText(letter, cx, cy + 1)
  }

  ctx.restore()
}
