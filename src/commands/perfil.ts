import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  SlashCommandBuilder,
  type ChatInputCommandInteraction
} from 'discord.js'
import { supabase } from '../database/supabase'
import { renderProfileCard, type RecentAchievementItem } from '../cards/profileCard'
import { loadRemoteImage, type TrophyTier } from '../utils/cardHelpers'
import type { BotCommand } from '../types/bot'

export const command: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('perfil')
    .setDescription('Exibe o card profissional de conquistas no TrophyPulse.')
    .addUserOption((opt) =>
      opt
        .setName('usuario')
        .setDescription('Usuário do Discord para consultar (deixe vazio para ver o seu).')
        .setRequired(false)
    ),

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const target = interaction.options.getUser('usuario') ?? interaction.user

    const { data: userRow, error } = await supabase
      .from('users')
      .select(
        'discord_id, steam_id64, total_points, bronze_count, silver_count, gold_count, rare_count, platinum_count'
      )
      .eq('discord_id', target.id)
      .maybeSingle()

    if (error) {
      console.error('[perfil] Erro ao consultar usuário:', error)
      await interaction.reply({
        content: 'Não foi possível carregar o perfil agora.',
        flags: MessageFlags.Ephemeral
      })
      return
    }

    if (!userRow) {
      const isSelf = target.id === interaction.user.id
      await interaction.reply({
        content: isSelf
          ? 'Sua conta ainda não está vinculada. Use `/vincular` para conectar ao TrophyPulse!'
          : `${target} ainda não vinculou uma conta ao TrophyPulse.`,
        flags: MessageFlags.Ephemeral
      })
      return
    }

    // Defer após validar vínculo para ter folga ao baixar avatar e renderizar o PNG
    await interaction.deferReply()

    const [{ count: aboveCount }, { data: recentRows }, avatar] = await Promise.all([
      supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .gt('total_points', userRow.total_points),
      supabase
        .from('achievements')
        .select('title, game_name, tier, points')
        .eq('discord_id', target.id)
        .order('unlocked_at', { ascending: false })
        .limit(3),
      loadRemoteImage(target.displayAvatarURL({ extension: 'png', size: 256 }))
    ])

    const recentAchievements: RecentAchievementItem[] = (recentRows ?? []).map((row) => ({
      title: row.title,
      gameName: row.game_name,
      tier: row.tier as TrophyTier,
      points: row.points
    }))

    const png = await renderProfileCard({
      displayName: target.globalName ?? target.username,
      username: target.username,
      steamId64: userRow.steam_id64,
      avatar,
      rankPosition: (aboveCount ?? 0) + 1,
      totalPoints: userRow.total_points,
      counts: {
        bronze: userRow.bronze_count,
        silver: userRow.silver_count,
        gold: userRow.gold_count,
        rare: userRow.rare_count,
        platinum: userRow.platinum_count
      },
      recentAchievements
    })

    const attachment = new AttachmentBuilder(png, { name: 'trophypulse-perfil.png' })

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel('Perfil na Steam')
        .setStyle(ButtonStyle.Link)
        .setURL(`https://steamcommunity.com/profiles/${userRow.steam_id64}`)
    )

    await interaction.editReply({
      files: [attachment],
      components: [row]
    })
  }
}

export default command
