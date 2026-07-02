require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
} = require("discord.js");
const http = require("http");

// ── Keep-alive HTTP server ────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
http.createServer((_, res) => { res.writeHead(200); res.end("ok"); }).listen(PORT);

// ── Role configs ──────────────────────────────────────────────────────────────
const NOTIFICATION_ROLES = [
  { emoji: "📢", name: "NEWS",         desc: "Get notified for all news." },
  { emoji: "💻", name: "UPDATES",      desc: "Get notified for all Dav Hood Game Updates." },
  { emoji: "🗺️", name: "UPDATES LEAK", desc: "Get notified for all Dav Hood next update sneak peaks." },
  { emoji: "⭐", name: "EVENTS",       desc: "Get notified for all the events we host." },
  { emoji: "📊", name: "POLLS",        desc: "Get notified for all Game Or Server Polls, Not roles polls." },
  { emoji: "❓", name: "EXTRAS",       desc: "Get notified for extra announcements." },
];

const REGION_ROLES = [
  { emojiName: "EuropeEU",       emoji: "🌍", name: "EUROPE",        desc: "Get notified about Europe-related updates and pings." },
  { emojiName: "NorthAmericaNA", emoji: "🌎", name: "NORTH AMERICA",  desc: "Get notified about North America-related updates and pings." },
  { emojiName: "asianmap",       emoji: "🌏", name: "ASIA",           desc: "Get notified about Asia-related updates and pings." },
  { emojiName: "AustraliaAU",    emoji: "🦘", name: "AUSTRALIA",      desc: "Get notified about Australia & Oceania-related updates and pings." },
];

const PLATFORM_ROLES = [
  { emoji: "🖥️", name: "Device:PC",      desc: "Playing Dav Hood on PC." },
  { emoji: "📱", name: "Device:MOBILE",  desc: "Playing Dav Hood on Mobile." },
  { emoji: "🎮", name: "Device:CONSOLE", desc: "Playing Dav Hood on Console." },
];

// Old role names to delete
const OLD_PLATFORM_ROLES = ["PC", "MOBILE", "CONSOLE"];

// ── Emoji matching helper ─────────────────────────────────────────────────────
function getEmojiIdentifier(emoji) {
  // For custom emojis: return the name
  if (emoji.name) return emoji.name;
  // For Unicode emojis: return the emoji string itself
  return emoji.toString();
}

// ── Embed builders ────────────────────────────────────────────────────────────
function buildNotifEmbed() {
  const lines = NOTIFICATION_ROLES.map(r => `${r.emoji} **${r.name}**\n${r.desc}`).join("\n\n");
  return new EmbedBuilder()
    .setTitle("🔔 Notification Roles")
    .setDescription(`Choose the notifications you want to receive!\n\n${lines}`)
    .setColor(0x2b2d31)
    .setFooter({ text: "React below to add or remove a role" });
}

function buildRegionEmbed(resolvedEmojis) {
  const lines = REGION_ROLES.map(r => {
    const custom = resolvedEmojis.get(r.emojiName);
    const emojiStr = custom ? custom.toString() : r.emoji;
    return `${emojiStr} **${r.name}**\n${r.desc}`;
  }).join("\n\n");
  return new EmbedBuilder()
    .setTitle("🌐 Region Roles")
    .setDescription(`React to get your region role and stay updated with region-specific news and events!\n\n${lines}`)
    .setColor(0x2b2d31)
    .setFooter({ text: "React below to add or remove a role" });
}

function buildPlatformEmbed() {
  const lines = PLATFORM_ROLES.map(r => `${r.emoji} **${r.name}**\n${r.desc}`).join("\n\n");
  return new EmbedBuilder()
    .setTitle("🕹️ Platform Roles")
    .setDescription(`Select the device you play Dav Hood on!\n\n${lines}`)
    .setColor(0x2b2d31)
    .setFooter({ text: "React below to add or remove a role" });
}

// ── Helpers ───────────────────────────────────────────────────────────────────
async function resolveGuildEmojis(guild) {
  const resolved = new Map();
  const allEmojis = await guild.emojis.fetch().catch(() => null);
  if (!allEmojis) return resolved;
  for (const cfg of REGION_ROLES) {
    const found = allEmojis.find(e => e.name === cfg.emojiName);
    if (found) resolved.set(cfg.emojiName, found);
    else console.warn(`[WARN] Custom emoji '${cfg.emojiName}' not found — using fallback`);
  }
  return resolved;
}

async function deleteOldRoles(guild) {
  await guild.roles.fetch();
  for (const oldRoleName of OLD_PLATFORM_ROLES) {
    const role = guild.roles.cache.find(r => r.name.toUpperCase() === oldRoleName.toUpperCase());
    if (role) {
      await role.delete("Replaced with Device: prefix roles")
        .then(() => console.log(`[INFO] Deleted old role: ${role.name}`))
        .catch(err => console.error(`[ERROR] Failed to delete role '${oldRoleName}':`, err.message));
    }
  }
}

async function ensureRolesExist(guild) {
  await guild.roles.fetch();
  const allNeeded = [
    ...NOTIFICATION_ROLES.map(r => r.name),
    ...REGION_ROLES.map(r => r.name),
    ...PLATFORM_ROLES.map(r => r.name),
    "Member",
    "Bots",
  ];
  for (const roleName of allNeeded) {
    const existing = guild.roles.cache.find(r => r.name.toUpperCase() === roleName.toUpperCase());
    if (!existing) {
      await guild.roles
        .create({ name: roleName, mentionable: true, reason: "Auto-created by self-roles bot" })
        .then(r => console.log(`[INFO] Created role (mentionable): ${r.name}`))
        .catch(err => console.error(`[ERROR] Failed to create role '${roleName}':`, err.message));
    } else if (!existing.mentionable) {
      await existing
        .edit({ mentionable: true, reason: "Made mentionable by self-roles bot" })
        .then(r => console.log(`[INFO] Updated role to mentionable: ${r.name}`))
        .catch(err => console.error(`[ERROR] Failed to make mentionable '${roleName}':`, err.message));
    }
  }
}

async function postSetupMessages(channel) {
  const resolvedEmojis = await resolveGuildEmojis(channel.guild);

  // Notification embed
  const notifMsg = await channel.send({ embeds: [buildNotifEmbed()] }).catch(err => {
    console.error("[ERROR] Failed to post notification roles message:", err.message);
    return null;
  });
  if (!notifMsg) return;
  for (const role of NOTIFICATION_ROLES) {
    await notifMsg.react(role.emoji).catch(() => null);
  }

  // Region embed
  const regionMsg = await channel.send({ embeds: [buildRegionEmbed(resolvedEmojis)] }).catch(err => {
    console.error("[ERROR] Failed to post region roles message:", err.message);
    return null;
  });
  if (!regionMsg) return;
  for (const cfg of REGION_ROLES) {
    const custom = resolvedEmojis.get(cfg.emojiName);
    if (custom) await regionMsg.react(custom).catch(() => null);
    else await regionMsg.react(cfg.emoji).catch(() => null);
  }

  // Platform embed
  const platformMsg = await channel.send({ embeds: [buildPlatformEmbed()] }).catch(err => {
    console.error("[ERROR] Failed to post platform roles message:", err.message);
    return null;
  });
  if (!platformMsg) return;
  for (const role of PLATFORM_ROLES) {
    await platformMsg.react(role.emoji).catch(() => null);
  }

  console.log(`[INFO] Self-roles messages posted!`);
  console.log(`[INFO] ============================================================`);
  console.log(`[INFO] ADD THESE TO YOUR RAILWAY ENVIRONMENT VARIABLES THEN REDEPLOY:`);
  console.log(`[INFO]   SELF_ROLES_NOTIF_MESSAGE_ID    = ${notifMsg.id}`);
  console.log(`[INFO]   SELF_ROLES_REGION_MESSAGE_ID   = ${regionMsg.id}`);
  console.log(`[INFO]   SELF_ROLES_PLATFORM_MESSAGE_ID = ${platformMsg.id}`);
  console.log(`[INFO] ============================================================`);
}

async function handleReaction(reaction, user, add) {
  if (user.bot) return;
  if (reaction.partial) {
    try { await reaction.fetch(); } catch { return; }
  }

  const guild = reaction.message.guild;
  if (!guild) return;

  const notifMessageId    = process.env.SELF_ROLES_NOTIF_MESSAGE_ID;
  const regionMessageId   = process.env.SELF_ROLES_REGION_MESSAGE_ID;
  const platformMessageId = process.env.SELF_ROLES_PLATFORM_MESSAGE_ID;
  const msgId = reaction.message.id;
  
  // Get the emoji identifier (name for custom, string for Unicode)
  const emojiId = getEmojiIdentifier(reaction.emoji);

  let roleName;
  if (msgId === notifMessageId) {
    // Match notification roles by emoji string
    roleName = NOTIFICATION_ROLES.find(r => r.emoji === emojiId)?.name;
  } else if (msgId === regionMessageId) {
    // Match region roles by custom emoji name OR Unicode emoji string
    roleName = REGION_ROLES.find(r => r.emojiName === emojiId || r.emoji === emojiId)?.name;
  } else if (msgId === platformMessageId) {
    // Match platform roles by emoji string
    roleName = PLATFORM_ROLES.find(r => r.emoji === emojiId)?.name;
  } else {
    return; // not one of our messages
  }

  if (!roleName) {
    console.warn(`[WARN] No role matched emoji '${emojiId}' on message ${msgId}`);
    return;
  }

  await guild.roles.fetch().catch(() => null);
  const role = guild.roles.cache.find(r => r.name.toUpperCase() === roleName.toUpperCase());
  if (!role) { console.warn(`[WARN] Role '${roleName}' not found in server`); return; }

  // guild.members.fetch with a user ID makes a REST call — no GuildMembers intent needed
  const member = await guild.members.fetch(user.id).catch(err => {
    console.error(`[ERROR] Could not fetch member ${user.id}:`, err.message);
    return null;
  });
  if (!member) return;

  if (add) {
    await member.roles.add(role).catch(err =>
      console.error(`[ERROR] Failed to add role '${roleName}':`, err.message)
    );
    console.log(`[INFO] Added role '${role.name}' to ${user.tag ?? user.id}`);
  } else {
    await member.roles.remove(role).catch(err =>
      console.error(`[ERROR] Failed to remove role '${roleName}':`, err.message)
    );
    console.log(`[INFO] Removed role '${role.name}' from ${user.tag ?? user.id}`);
  }
}

// ── Bot startup ───────────────────────────────────────────────────────────────
const token = process.env.SELF_ROLES_BOT_TOKEN;
if (!token) { console.error("[ERROR] SELF_ROLES_BOT_TOKEN not set. Exiting."); process.exit(1); }

const client = new Client({
  // NOTE: GuildMembers is a PRIVILEGED intent and is NOT required here.
  // If you want the bot to auto-assign the Bots role, enable "Server Members Intent"
  // in the Discord Developer Portal (discord.com/developers) under your app > Bot > Privileged Gateway Intents.
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildEmojisAndStickers,
    GatewayIntentBits.GuildMessageReactions,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

client.once("ready", async () => {
  console.log(`[INFO] Self-roles bot ready: ${client.user?.tag}`);

  const setupChannelId = process.env.SELF_ROLES_SETUP_CHANNEL_ID;
  const notifMessageId = process.env.SELF_ROLES_NOTIF_MESSAGE_ID;

  // Find the guild
  let guild = null;
  if (setupChannelId) {
    const ch = await client.channels.fetch(setupChannelId).catch(() => null);
    guild = ch?.guild ?? null;
  }
  guild = guild ?? client.guilds.cache.first() ?? null;

  if (guild) {
    // Delete old platform roles first
    await deleteOldRoles(guild);
    // Then ensure new roles exist
    await ensureRolesExist(guild);
  } else {
    console.warn("[WARN] Could not find guild — skipping role setup.");
  }

  // Post embeds if message IDs are not yet saved
  if (setupChannelId && !notifMessageId) {
    const channel =
      guild?.channels.cache.get(setupChannelId) ??
      await client.channels.fetch(setupChannelId).catch(() => null);
    if (channel) await postSetupMessages(channel);
    else console.warn(`[WARN] Channel ${setupChannelId} not found — cannot post setup messages.`);
  } else if (!setupChannelId) {
    console.warn("[WARN] SELF_ROLES_SETUP_CHANNEL_ID is not set — cannot post setup messages.");
  }
});

client.on("messageReactionAdd", async (reaction, user) => {
  await handleReaction(reaction, user, true).catch(err =>
    console.error("[ERROR] reactionAdd:", err.message)
  );
});

client.on("messageReactionRemove", async (reaction, user) => {
  await handleReaction(reaction, user, false).catch(err =>
    console.error("[ERROR] reactionRemove:", err.message)
  );
});

client.login(token).catch(err => {
  console.error("[ERROR] Login failed:", err.message);
  process.exit(1);
});

