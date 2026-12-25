import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction
} from 'discord.js'
import { supabase } from '../database/supabase'
import type { BotCommand } from '../types/bot'

const TIER_LABELS: Record<string, string> = {
  bronze: 'Bronze',
  silver: 'Prata',
  gold: 'Ouro',
  rare: 'Rara',
  platinum: 'Platina'
}

export const command: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('setup-canal')
    .setDescription('Configura o canal onde o TrophyPulse enviará as conquistas neste servidor.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName('canal')
        .setDescription('Canal de texto para os anúncios de conquistas.')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('raridade-minima')
        .setDescription('Raridade mínima para anunciar no canal (padrão: Bronze).')
        .setRequired(false)
        .addChoices(
          { name: 'Bronze (todas)', value: 'bronze' },
          { name: 'Prata ou superior', value: 'silver' },
          { name: 'Ouro ou superior', value: 'gold' },
          { name: 'Apenas Raras e Platinas', value: 'rare' },
          { name: 'Apenas Platinas', value: 'platinum' }
        )
    )
    .addBooleanOption((opt) =>
      opt
        .setName('notificar-platina')
        .setDescription('Notificar quando alguém conquistar Platina (100%)?')
        .setRequired(false)
    ),

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    if (!interaction.guildId) {
      await interaction.reply({
        content: 'Este comando só pode ser usado dentro de um servidor.',
        flags: MessageFlags.Ephemeral
      })
      return
    }

    const channel = interaction.options.getChannel('canal', true)
    const minTier = interaction.options.getString('raridade-minima') ?? 'bronze'
    const notifyPlatinum = interaction.options.getBoolean('notificar-platina') ?? true

    const { error } = await supabase.from('guilds').upsert(
      {
        guild_id: interaction.guildId,
        announcement_channel_id: channel.id,
        min_tier: minTier,
        notify_platinum: notifyPlatinum
      },
      { onConflict: 'guild_id' }
    )

    if (error) {
      console.error('[setup-canal] Erro ao salvar configuração:', error)
      await interaction.reply({
        content: 'Não foi possível salvar a configuração agora. Tente novamente.',
        flags: MessageFlags.Ephemeral
      })
      return
    }

    await interaction.reply({
      content: [
        `Canal de conquistas configurado com sucesso!`,
        `• Canal: <#${channel.id}>`,
        `• Raridade mínima: **${TIER_LABELS[minTier]}**`,
        `• Notificar Platina (100%): **${notifyPlatinum ? 'Sim' : 'Não'}**`
      ].join('\n'),
      flags: MessageFlags.Ephemeral
    })
  }
}

export default command
