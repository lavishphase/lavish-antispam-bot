import { Bot, InlineKeyboard } from "grammy";
import fs from "node:fs/promises";
import path from "node:path";

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error("BOT_TOKEN is missing. Add it to your hosting environment variables.");
  process.exit(1);
}

const ADMIN_ID = process.env.ADMIN_ID || "8006380904";
const SUPPORT_USERNAME = (process.env.SUPPORT_USERNAME || "lavishphase").replace(/^@/, "");
const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "groups.json");

let botUsername = "LavishAntiSpamBot";
let groups = {};

async function loadData() {
  try {
    groups = JSON.parse(await fs.readFile(DATA_FILE, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read group settings:", error);
    groups = {};
  }
}

async function saveData() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(groups, null, 2), "utf8");
}

function getGroup(chatId) {
  const key = String(chatId);
  if (!groups[key]) groups[key] = { enabled: true, deleted: 0 };
  return groups[key];
}

function settingsKeyboard(enabled) {
  return new InlineKeyboard()
    .text(enabled ? "🟢 Protection: ON" : "🔴 Protection: OFF", "toggle_links")
    .row()
    .text("🔄 Refresh", "refresh_settings");
}

async function isGroupAdmin(ctx, userId) {
  if (String(userId) === String(ADMIN_ID)) return true;
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, userId);
    return member.status === "creator" || member.status === "administrator";
  } catch {
    return false;
  }
}

async function canManage(ctx) {
  if (!ctx.from || !ctx.chat) return false;
  return isGroupAdmin(ctx, ctx.from.id);
}

function isAllowedVoucherReferral(value) {
  if (!value) return false;
  try {
    const candidate = String(value).trim();
    const url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate.replace(/^www\./i, "")}`);
    const host = url.hostname.toLowerCase();
    const username = url.pathname.split("/").filter(Boolean)[0] || "";
    return ["t.me", "www.t.me", "telegram.me", "www.telegram.me"].includes(host)
      && username.toLowerCase() === "lavishvoucherbot"
      && url.searchParams.has("start");
  } catch {
    return false;
  }
}

function isBotUsernameReference(value) {
  if (!value) return false;
  if (isAllowedVoucherReferral(value)) return true;
  const candidate = String(value).trim().replace(/[),.!?]+$/, "");
  let username = candidate.replace(/^@/, "");

  try {
    const url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate.replace(/^www\./i, "")}`);
    const host = url.hostname.toLowerCase();
    if (["t.me", "www.t.me", "telegram.me", "www.telegram.me"].includes(host)) {
      username = url.pathname.split("/").filter(Boolean)[0] || "";
      // Allow every bot username as a normal mention/link, but block other bots' referral links.
      // The only referral-link exception is @lavishvoucherbot.
      if (url.searchParams.has("start") && username.toLowerCase() !== "lavishvoucherbot") return false;
    }
  } catch {
    // Treat it as a plain @username.
  }

  return /^[A-Za-z0-9_]{5,32}bot$/i.test(username);
}

function hasLink(message) {
  const originalText = [message.text, message.caption].filter(Boolean).join("\n");
  if (!originalText) return false;

  // Allow a message that consists solely of a Lavish Voucher Bot referral URL.
  if (isAllowedVoucherReferral(originalText.trim())) return false;

  const entities = [...(message.entities || []), ...(message.caption_entities || [])];
  for (const entity of entities) {
    if (entity.type !== "url" && entity.type !== "text_link") continue;
    const visibleText = entity.type === "url"
      ? originalText.slice(entity.offset, entity.offset + entity.length)
      : entity.url;
    if (isAllowedVoucherReferral(visibleText)) continue;
    if (!isBotUsernameReference(visibleText)) return true;
  }

  const text = originalText
    .replace(/(?:https?:\/\/)?(?:www\.)?t\.me\/[A-Za-z0-9_]+(?:\?[^\s]*)?/gi, (match) =>
      isBotUsernameReference(match) ? "" : match
    )
    .replace(/@[A-Za-z0-9_]{5,32}/g, (match) =>
      isBotUsernameReference(match) ? "" : match
    );

  const patterns = [
    /(?:https?:\/\/|www\.)\S+/i,
    /\b(?:t\.me|telegram\.me|telegram\.dog)\/\S*/i,
    /@[A-Za-z0-9_]{5,32}/,
    /\b[a-z0-9][a-z0-9-]*\.(?:com|net|org|in|co|io|me|gg|app|dev|xyz|info|biz|tv|ly|shop|store|site|online|pro|edu|gov|uk|us|link|click|top|live|tech|ai)\b(?:\/\S*)?/i,
    /\btg:\/\/\S+/i
  ];
  return patterns.some((pattern) => pattern.test(text));
}

function warningKeyboard() {
  return new InlineKeyboard().url(
    "➕ ADD ME TO YOUR GROUP",
    `https://t.me/${botUsername}?startgroup=true`
  );
}

async function showSettings(ctx, edit = false) {
  const state = getGroup(ctx.chat.id);
  const text =
    "🛡️ LAVISH ANTISPAM BOT\n\n" +
    `Link Protection: ${state.enabled ? "🟢 ON" : "🔴 OFF"}\n` +
    `Deleted links: ${state.deleted || 0}\n\n` +
    "Members' links are automatically deleted. Group admins are exempt.\n" +
    "No one is muted or banned.";
  const extra = { reply_markup: settingsKeyboard(state.enabled) };
  if (edit) {
    try {
      await ctx.editMessageText(text, extra);
    } catch {
      await ctx.reply(text, extra);
    }
  } else {
    await ctx.reply(text, extra);
  }
}

const bot = new Bot(token);

bot.command("start", async (ctx) => {
  const keyboard = new InlineKeyboard()
    .url("➕ ADD ME TO YOUR GROUP", `https://t.me/${botUsername}?startgroup=true`)
    .row()
    .url("💬 SUPPORT", `https://t.me/${SUPPORT_USERNAME}`);
  await ctx.reply(
    "🛡️ Welcome to LAVISH ANTISPAM BOT!\n\n" +
    "I automatically delete links sent by regular group members. " +
    "I never mute or ban anyone.\n\n" +
    "Add me to your group and give me Delete Messages permission.",
    { reply_markup: keyboard }
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "🛡️ LAVISH ANTISPAM BOT — HELP\n\n" +
    "/settings — Open protection settings\n" +
    "/status — Check protection status\n" +
    "/on — Enable link protection\n" +
    "/off — Disable link protection\n" +
    "/help — Show this help\n\n" +
    "Only group admins can change settings. The bot only deletes link messages; it does not mute or ban."
  );
});

bot.command("settings", async (ctx) => {
  if (ctx.chat.type === "private") return ctx.reply("Add me to a group to manage its settings.");
  if (!(await canManage(ctx))) return ctx.reply("❌ Only group admins can open settings.");
  await showSettings(ctx);
});

bot.command("status", async (ctx) => {
  if (ctx.chat.type === "private") return ctx.reply("Use /status inside your group.");
  const state = getGroup(ctx.chat.id);
  await ctx.reply(`🛡️ Link protection is ${state.enabled ? "🟢 ON" : "🔴 OFF"}.`);
});

async function setProtection(ctx, enabled) {
  if (ctx.chat.type === "private") return ctx.reply("Use this command inside your group.");
  if (!(await canManage(ctx))) return ctx.reply("❌ Only group admins can change protection.");
  const state = getGroup(ctx.chat.id);
  state.enabled = enabled;
  await saveData();
  await ctx.reply(`🛡️ Link protection turned ${enabled ? "🟢 ON" : "🔴 OFF"}.`);
}

bot.command("on", (ctx) => setProtection(ctx, true));
bot.command("off", (ctx) => setProtection(ctx, false));

bot.callbackQuery(["toggle_links", "refresh_settings"], async (ctx) => {
  if (ctx.chat?.type === "private") {
    await ctx.answerCallbackQuery({ text: "Open settings inside a group." });
    return;
  }
  if (!(await canManage(ctx))) {
    await ctx.answerCallbackQuery({ text: "Only group admins can change settings.", show_alert: true });
    return;
  }
  if (ctx.callbackQuery.data === "toggle_links") {
    const state = getGroup(ctx.chat.id);
    state.enabled = !state.enabled;
    await saveData();
  }
  await ctx.answerCallbackQuery();
  await showSettings(ctx, true);
});

bot.on("message", async (ctx) => {
  const chat = ctx.chat;
  if (!chat || !["group", "supergroup"].includes(chat.type)) return;

  const message = ctx.message;
  if (!hasLink(message)) return;

  const state = getGroup(chat.id);
  if (!state.enabled) return;

  if (ctx.from && await isGroupAdmin(ctx, ctx.from.id)) return;

  try {
    await ctx.api.deleteMessage(chat.id, message.message_id);
    state.deleted = (state.deleted || 0) + 1;
    await saveData();

    await ctx.api.sendMessage(
      chat.id,
      "🚫 LINK NOT ALLOWED!\n" +
      "Sorry! Links are not allowed in this group.",
      { reply_markup: warningKeyboard() }
    );
  } catch (error) {
    console.error("Could not delete link message or send warning:", error);
  }
});

bot.catch((error) => {
  console.error("Bot error:", error);
});

await loadData();

try {
  const me = await bot.api.getMe();
  botUsername = me.username || botUsername;
  console.log(`Lavish AntiSpam Bot is running as @${botUsername}`);
} catch (error) {
  console.error("Could not connect to Telegram:", error);
  process.exit(1);
}

bot.start();
