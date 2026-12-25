import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type Client
} from 'discord.js'
import type { Image } from '@napi-rs/canvas'
import { supabase } from '../database/supabase'
import { renderRankingCard, type RankingEntry } from '../cards/rankingCard'
import { loadRemoteImage } from '../utils/cardHelpers'
import type { BotCommand } from '../types/bot'

const PAGE_SIZE = 10

interface CachedDiscordUser {
  displayName: string
  avatar: Image | null
}

async function resolveDiscordProfile(
  client: Client,
  discordId: string,
  cache: Map<string, CachedDiscordUser>
): Promise<CachedDiscordUser> {
  const existing = cache.get(discordId)
  if (existing) return existing

  try {
    const user = await client.users.fetch(discordId)
    const avatar = await loadRemoteImage(user.displayAvatarURL({ extension: 'png', size: 128 }))
    const profile: CachedDiscordUser = {
      displayName: user.globalName ?? user.username,
      avatar
    }
    cache.set(discordId, profile)
    return profile
  } catch {
    const fallback: CachedDiscordUser = {
      displayName: `Jogador ${discordId.slice(-4)}`,
      avatar: null
    }
    cache.set(discordId, fallback)
    return fallback
  }
}

function buildPaginationRow(
  page: number,
  totalPages: number,
  disabledAll = false
): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('ranking:prev')
      .setLabel('Anterior')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabledAll || page <= 1),
    new ButtonBuilder()
      .setCustomId('ranking:next')
      .setLabel('Próxima')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabledAll || page >= totalPages)
  )
}

export const command: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('ranking')
    .setDescription('Mostra o ranking global visual do TrophyPulse com pódio e paginação.'),

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const { count: totalPlayers, error: countError } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })

    if (countError) {
      console.error('[ranking] Erro ao contar jogadores:', countError)
      await interaction.reply({
        content: 'Não foi possível carregar o ranking agora.',
        flags: MessageFlags.Ephemeral
      })
      return
    }

    if (!totalPlayers || totalPlayers === 0) {
      await interaction.reply({
        content: 'Ainda não há jogadores vinculados no ranking. Use `/vincular` para começar!',
        flags: MessageFlags.Ephemeral
      })
      return
    }

    await interaction.deferReply()

    const totalPages = Math.max(1, Math.ceil(totalPlayers / PAGE_SIZE))
    const profileCache = new Map<string, CachedDiscordUser>()

    // Posição do próprio usuário no rodapé do card
    let callerSummary: { rank: number; totalPoints: number } | null = null
    const { data: callerRow } = await supabase
      .from('users')
      .select('total_points')
      .eq('discord_id', interaction.user.id)
      .maybeSingle()

    if (callerRow) {
      const { count: above } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .gt('total_points', callerRow.total_points)
      callerSummary = {
        rank: (above ?? 0) + 1,
        totalPoints: callerRow.total_points
      }
    }

    const renderPage = async (page: number): Promise<AttachmentBuilder> => {
      const from = (page - 1) * PAGE_SIZE
      const to = from + PAGE_SIZE - 1

      const { data: rows, error } = await supabase
        .from('users')
        .select('discord_id, total_points, platinum_count, rare_count, gold_count')
        .order('total_points', { ascending: false })
        .range(from, to)

      if (error) throw error

      const list = rows ?? []
      const profiles = await Promise.all(
        list.map((r) => resolveDiscordProfile(interaction.client, r.discord_id, profileCache))
      )

      const entries: RankingEntry[] = list.map((row, idx) => ({
        rank: from + idx + 1,
        discordId: row.discord_id,
        displayName: profiles[idx].displayName,
        avatar: profiles[idx].avatar,
        totalPoints: row.total_points,
        platinumCount: row.platinum_count,
        rareCount: row.rare_count,
        goldCount: row.gold_count,
        isCaller: row.discord_id === interaction.user.id
      }))

      const png = await renderRankingCard({
        entries,
        page,
        totalPages,
        totalPlayers,
        callerSummary
      })

      return new AttachmentBuilder(png, { name: `trophypulse-ranking-p${page}.png` })
    }

    let currentPage = 1
    const firstAttachment = await renderPage(currentPage)

    const message = await interaction.editReply({
      files: [firstAttachment],
      components: totalPages > 1 ? [buildPaginationRow(currentPage, totalPages)] : []
    })

    if (totalPages <= 1) return

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 120_000
    })

    collector.on('collect', async (btn) => {
      if (btn.user.id !== interaction.user.id) {
        await btn.reply({
          content: 'Execute `/ranking` para navegar na sua própria página.',
          flags: MessageFlags.Ephemeral
        })
        return
      }

      if (btn.customId === 'ranking:prev' && currentPage > 1) {
        currentPage--
      } else if (btn.customId === 'ranking:next' && currentPage < totalPages) {
        currentPage++
      }

      await btn.deferUpdate()
      const attachment = await renderPage(currentPage)
      await btn.editReply({
        files: [attachment],
        components: [buildPaginationRow(currentPage, totalPages)]
      })
    })

    collector.on('end', async () => {
      await interaction
        .editReply({
          components: [buildPaginationRow(currentPage, totalPages, true)]
        })
        .catch(() => {})
    })
  }
}

export default command
