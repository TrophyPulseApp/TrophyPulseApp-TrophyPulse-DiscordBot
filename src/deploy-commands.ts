import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { REST, Routes, type RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js'

const token = process.env.DISCORD_BOT_TOKEN
const clientId = process.env.DISCORD_APP_ID
const guildId = process.env.DISCORD_GUILD_TESTE_ID

if (!token || !clientId || !guildId) {
  console.error(
    '[deploy] Defina DISCORD_BOT_TOKEN, DISCORD_APP_ID e DISCORD_GUILD_TESTE_ID no .env'
  )
  process.exit(1)
}

async function deploy(): Promise<void> {
  const commands: RESTPostAPIChatInputApplicationCommandsJSONBody[] = []
  const commandsPath = path.join(__dirname, 'commands')

  if (!fs.existsSync(commandsPath)) {
    console.error(`[deploy] Pasta não encontrada: ${commandsPath}`)
    process.exit(1)
  }

  const commandFiles = fs
    .readdirSync(commandsPath)
    .filter((file) => file.endsWith('.ts') || file.endsWith('.js'))

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file)
    const mod = await import(filePath)
    const cmd = mod.command ?? mod.default

    if (cmd?.data && typeof cmd.data.toJSON === 'function') {
      commands.push(cmd.data.toJSON())
    } else {
      console.warn(`[deploy] Ignorando ${file}: falta exportar "data".`)
    }
  }

  const rest = new REST().setToken(token!)

  console.log(`[deploy] Registrando ${commands.length} comando(s) na guilda ${guildId}...`)

  await rest.put(Routes.applicationGuildCommands(clientId!, guildId!), {
    body: commands
  })

  console.log('[deploy] Comandos registrados com sucesso!')
}

deploy().catch((err) => {
  console.error('[deploy] Erro ao registrar comandos:', err)
  process.exit(1)
})
