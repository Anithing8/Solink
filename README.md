# SoLink

One command center to connect your social channels and publish. Video goes to YouTube, Instagram, TikTok, X, LinkedIn, Facebook, Threads, and Pinterest through [Zernio](https://zernio.com). 100% static: hosts free on GitHub Pages, no server to run.

## Highlights
- **Studio Command Center UI**: Light & Dark theme toggle, custom inline SVG iconography, responsive desktop sidebar + mobile bottom navigation.
- **Compose Studio**: Drag-and-drop video upload with local playback preview, per-platform character meters, reusable caption snippets, quick schedule presets, draft editing & duplication, and live per-platform mockup previews.
- **Content Calendar & Queue**: Interactive month calendar (click any day to inspect or schedule), status filters, and searchable Drafts / Scheduled / Published queue.
- **Analytics**: Follower distribution bar chart, multi-date SVG growth timeline chart, snapshot history table, and CSV export.
- **Privacy & Security First**: Strict Content Security Policy, no inline scripts, XSS-escaped rendering, validated JSON backups, and in-browser optional Zernio API key & CORS proxy URL settings.

## Deploy on GitHub Pages
1. Push this folder to your repo (`Anithing8/Solink`), files at the repo root.
2. Repo > Settings > Pages > Source: **Deploy from a branch** > `main` / `(root)` > Save.
3. Open `https://anithing8.github.io/Solink/`.

## First use
1. Make a free Zernio account. Create an API key (read + write, full access).
2. SoLink > Settings > paste the key > Save key > Test connection.
3. Accounts > Connect YouTube / Instagram / TikTok (Instagram must be a Business/Creator account).
   You sign in on the platform's own page, then you're sent back here.
4. Compose > drop a video, add title/caption, pick channels > Publish now or Schedule.
   Scheduled posts are held by Zernio, so they go out even with this tab closed.

*(You can also click **Preview with sample data** on the Dashboard or in Settings to explore the full UI before connecting Zernio.)*

## Security: what's protected and what isn't
GitHub Pages is static, so there is nowhere to hide a secret. Instead:
- **Bring your own key.** No key is in the code or the repo. Each person pastes their own.
- The key is kept in this tab only (forgotten on close) unless "Remember on this device" is ticked.
- **Strict Content-Security-Policy** (no inline scripts, no third-party scripts, no framing of forms/objects). All text is escaped before display, and imported backups are validated field by field.
- Requests go to Zernio over HTTPS only, with no cookies and no referrer.
- Platform passwords never touch SoLink: sign-in happens on the platform via Zernio OAuth.

## If "Couldn't reach Zernio" appears
Your browser may be blocking direct calls to Zernio (CORS). Deploy `proxy/worker.js` on Cloudflare Workers (free), set `ALLOWED_ORIGIN` to `https://anithing8.github.io`, then paste your worker URL (`https://<your-worker>.workers.dev/api/v1`) in **Settings > API endpoint / CORS proxy** (or `js/config.js`).

## Files
```
index.html       app shell + strict CSP
css/style.css    redesigned studio styling (light/dark, mobile nav)
js/config.js     API base URL + optional local override
js/storage.js    local data, validation, key & theme storage
js/icons.js      inline SVG platform icons
js/api.js        Zernio client (accounts, connect, upload, posts)
js/app.js        UI views, live previews, SVG charts, event delegation
proxy/worker.js  optional CORS proxy
```
