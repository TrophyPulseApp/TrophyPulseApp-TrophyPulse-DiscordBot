import { Events, type Interaction } from 'discord.js'
import type { BotEvent } from '../types/bot'

const event: BotEvent = {
  name: Events.InteractionCreate,
  async execute(interaction: Interaction) {
    if (!interaction.isChatInputCommand()) return

    const command = interaction.client.commands.get(interaction.commandName)
    if (!command) return

    try {
      await command.execute(interaction)
    } catch (error) {
      console.error(`[command:${interaction.commandName}] Erro:`, error)
      const payload = {
        content: 'Ocorreu um erro ao executar este comando.',
        ephemeral: true
      }

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload)
      } else {
        await interaction.reply(payload)
      }
    }
  }
}

export default event
