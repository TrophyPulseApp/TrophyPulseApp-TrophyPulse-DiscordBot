import { ChatInputCommandInteraction, Collection, type SlashCommandBuilder } from "discord.js";

export interface BotCommand {
  data: Pick<SlashCommandBuilder, 'name' | 'toJSON'>
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>
}

export interface BotEvent {
  name: string
  once?: boolean
  execute: (...args: any[]) => Promise<void> | void
}

declare module 'discord.js' {
  interface Client {
    commands: Collection<string, BotCommand>
  }
}
