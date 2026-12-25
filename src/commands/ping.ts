import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types/bot'

export const command: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Verifica se o TrophyPulse Bot está online e responde a latência.'),

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const sent = await interaction.reply({
      content: 'Calculando latência...',
      fetchReply: true
    })

    const roundtrip = sent.createdTimestamp - interaction.createdTimestamp
    const wsPing = Math.round(interaction.client.ws.ping)

    await interaction.editReply(
      `Pong! **TrophyPulse Bot** está online.\n• Resposta: \`${roundtrip}ms\`\n• WebSocket: \`${wsPing}ms\``
    )
  }
}

export default command
