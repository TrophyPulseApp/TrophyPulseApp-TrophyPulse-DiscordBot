import fs from 'node:fs'
import path from 'node:path'

import {
  Client,
  Collection,
  GatewayIntentBits,
  type ChatInputCommandInteraction,
  type SlashCommandBuilder
} from 'discord.js'
import 'dotenv/config'

import type { BotCommand, BotEvent } from './types/bot'
import { startApiServer } from './api/server'

const token = process.env.DISCORD_BOT_TOKEN
if (!token) {
  console.error('[TrophyPulse Bot] Erro: DISCORD_TOKEN não definido no .env')
  process.exit(1)
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ]
})

client.commands = new Collection<string, BotCommand>()

function isModuleFile(fileName: string): boolean {
  return (
    (fileName.endsWith('.ts') || fileName.endsWith('.js')) &&
    !fileName.endsWith('.d.ts')
  )
}

async function loadCommands(): Promise<void> {
  const commandsPath = path.join(__dirname, 'commands')
  if (!fs.existsSync(commandsPath)) {
    console.warn(`[TrophyPulse Bot] Pasta não encontrada: ${commandsPath}`)
    return
  }

  const commandFiles = fs.readdirSync(commandsPath).filter(isModuleFile)

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file)
    const module = await import(filePath)
    const command: BotCommand | undefined = module.default ?? module.command

    if (command?.data?.name && typeof command.execute === 'function') {
      client.commands.set(command.data.name, command)
      console.log(`[commands] Carregado: /${command.data.name}`)
    } else {
      console.warn(
        `[commands] Ignorado ${file}: exporte "default" ou "command" com { data, execute }.`
      )
    }
  }
}

async function loadEvents(): Promise<void> {
  const eventsPath = path.join(__dirname, 'events')
  if (!fs.existsSync(eventsPath)) {
    console.warn(`[TrophyPulse Bot] Pasta não encontrada: ${eventsPath}`)
    return
  }

  const eventFiles = fs.readdirSync(eventsPath).filter(isModuleFile)

  for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file)
    const module = await import(filePath)
    const event: BotEvent | undefined = module.default ?? module.event

    if (!event?.name || typeof event.execute !== 'function') {
      console.warn(
        `[events] Ignorado ${file}: exporte "default" ou "event" com { name, execute }.`
      )
      continue
    }

    if (event.once) {
      client.once(event.name, (...args) => event.execute(...args))
    } else {
      client.on(event.name, (...args) => event.execute(...args))
    }

    console.log(`[events] Registrado: ${event.name}${event.once ? ' (once)' : ''}`)
  }
}

async function bootstrap(): Promise<void> {
  await loadCommands()
  await loadEvents()
  await client.login(token)
  await startApiServer()
}

bootstrap().catch((err) => {
  console.error('[TrophyPulse Bot] Falha fatal ao iniciar:', err)
  process.exit(1)
})
