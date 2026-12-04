# Lavish AntiSpam Bot

Telegram group link protection bot. It deletes link messages from regular members, exempts group admins, and never mutes or bans.

## Features
- Deletes common website links, Telegram links, and links detected by Telegram message entities.
- Group admins and the configured owner are exempt.
- Per-group protection ON/OFF controls.
- Inline settings panel and status commands.
- Warning message after a link is deleted.
- Add-to-group and support buttons.
- Node.js 20+ with grammY.

## Commands
- `/settings` — open settings (group admins only)
- `/status` — check protection status
- `/on` — enable protection (group admins only)
- `/off` — disable protection (group admins only)
- `/help` — show help

## Deploy
1. Create a Telegram bot with [@BotFather](https://t.me/BotFather) and copy its token.
2. Deploy this GitHub repository on a Node.js host that supports Node 20 or newer.
3. Set environment variables:
   - `BOT_TOKEN` — required Telegram bot token
   - `ADMIN_ID` — optional owner Telegram user ID (default: `8006380904`)
   - `SUPPORT_USERNAME` — optional support username (default: `lavishphase`)
4. Set the start command to `npm start`.
5. Add the bot to your Telegram group and promote it to administrator with **Delete Messages** permission.
6. If the bot does not receive ordinary member messages, disable Group Privacy for it through @BotFather, then re-add it to the group if Telegram asks.

## Important notes
- Telegram controls inline button colours; bots cannot force a specific button background colour.
- The bot needs administrator status with Delete Messages permission to remove messages.
- Group settings are stored in `data/groups.json`. Hosts with an ephemeral filesystem may reset these settings after a restart or redeploy.
- The bot only deletes link messages; it never mutes or bans users.
