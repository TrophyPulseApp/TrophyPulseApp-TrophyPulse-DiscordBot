import crypto from 'node:crypto'
import { MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { supabase } from '../database/supabase'
import type { BotCommand } from '../types/bot'

function generateCode(): string {
  return `TP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}

export const command: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('vincular')
    .setDescription('Gerar um código temporário para vincular o TrophyPulse ao seu Discord.'),

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const discordId = interaction.user.id
    const code = generateCode()
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

    // Remove código antigos desse usuário antes de criar um novo
    await supabase.from('link_codes').delete().eq('discord_id', discordId)

    const { error } = await supabase.from('link_codes').insert({
      code,
      discord_id: discordId,
      expires_at: expiresAt
    })

    if (error) {
      console.error('[vincular] Erro ao salvar código:', error)
      await interaction.reply({
        content: 'Não foi possível gerar o código agora. Tente novamente em instantes',
        flags: MessageFlags.Ephemeral
      })
      return
    }
    await interaction.reply({
      content: `Seu código de vínculo é: **\`${code}\`**,\nCole esse código nas configurações do **TrophyPulse** em até **10 minutos**,\n*(Por segurança, não compartilhe este código com ninguém.)*`
    })
  }
}

export default command
