# Rift

[Play Rift online](https://rift-neon-district.bluishpapaya6.chatgpt.site/)

Open `index.html` in a desktop browser and press Enter. Move with WASD or the arrow keys, hold Shift to sprint, and hold Space to fire. Follow the arrow, break the bolts, defeat the guard, and board the train.

Press Escape to share a score through Telegram. Sharing opens a draft with a link to the playable game.

## Optional Telegram bot

1. Create a dedicated bot with [BotFather](https://t.me/BotFather) using `/newbot`.
2. Deploy the repository to a single Node.js 22 web service with HTTPS. Set its start command to `node telegram.mjs`. The service uses the host's `PORT` or 3000.
3. Add `TELEGRAM_BOT_TOKEN` as a private service secret and set `RIFT_PUBLIC_URL` to the HTTPS origin of the service. Keep the token out of the browser and repository.
4. In a private chat, send `/start` or `/play` to open the game. For progress alerts, send `/alerts` and play from the personal link. Keep this link private. Send `/stop` to disable alerts.

Alerts report level completion, defeat, and victory. The personal session lasts two hours or until the service restarts. To reconnect after a refresh, request a new link. The bot uses long polling and requires a running server.
