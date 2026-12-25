import { Events, type Client } from "discord.js";
import type { BotEvent } from "../types/bot";

const event: BotEvent = {
  name: Events.ClientReady,
  once: true,
  execute(client: Client<true>) {
    console.log(`[TrophyPulse Bot] Online como ${client.user.tag}`)
  }
}

export default event
