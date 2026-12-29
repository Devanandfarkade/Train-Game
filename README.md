# Rift

[Play Rift online](https://rift-neon-district.bluishpapaya6.chatgpt.site/)

[Watch a short gameplay demo](https://raw.githubusercontent.com/Devanandfarkade/Train-Game/main/Rift-gameplay.webm)

Press E or tap Rewind to return to your position up to three seconds ago. Recover lost health and let your echo absorb enemy shots. Each bolt adds one charge. Choose an arcade name or play as Guest. Each name's best score stays in the current browser.

Open `index.html` in a desktop browser and press Enter. Move with WASD or the arrow keys, hold Shift to sprint, and hold Space to fire. Follow the arrow, break the bolts, defeat the guard, and board the train.

Press Escape to share a score through Telegram. Sharing opens a draft with a link to the playable game.

## Telegram

Open [@RiftAdventureBot](https://t.me/RiftAdventureBot) and tap Play Rift to launch the Telegram Mini App. Send `/play` for a fresh button, `/alerts` for a private two-hour session, or `/stop` to disable alerts.

On a phone, drag the left stick to move and push it to the rim to sprint. Hold FIRE with the other thumb to aim and shoot automatically. Tap the pause button at the top right to resume later or share a score.

The live webhook uses `rift-worker.mjs`. Its deployment bundles the contents of `index.html` and `game.js` as the string constants `html` and `game` before the worker code. It requires a private R2 binding named `BUCKET` and the original hosted secrets `RIFT_STORAGE_KEY`, `BOT_FINGERPRINT` and `HOOK_FINGERPRINT`. Preserve these across updates. The bot credential is encrypted in the bucket.

## Optional standalone server for a separate bot

1. Create a dedicated bot with [BotFather](https://t.me/BotFather) using `/newbot`.
2. Deploy the repository to a single Node.js 22 web service with HTTPS. Set its start command to `node telegram.mjs`. The service uses the host's `PORT` or 3000.
3. Add `TELEGRAM_BOT_TOKEN` as a private service secret and set `RIFT_PUBLIC_URL` to the HTTPS origin of the service. Keep the token out of the browser and repository.
4. In a private chat, send `/start` or `/play` to open the game. For progress alerts, send `/alerts` and play from the personal link. Keep this link private. Send `/stop` to disable alerts.

Alerts report level completion, defeat, and victory. The personal session lasts two hours or until the service restarts. To reconnect after a refresh, request a new link. The bot uses long polling and requires a running server.
