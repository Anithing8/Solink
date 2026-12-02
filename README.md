# SoLink

One place to connect your social accounts and publish. Video goes to YouTube,
Instagram and more through [Zernio](https://zernio.com). 100% static: hosts
free on GitHub Pages, no server to run.

## Deploy on GitHub Pages
1. Push this folder to your repo (Anithing8/Solink), files at the repo root.
2. Repo > Settings > Pages > Source: **Deploy from a branch** > `main` / `(root)` > Save.
3. Open `https://anithing8.github.io/Solink/`.

## First use
1. Make a free Zernio account. Create an API key (read + write, full access).
2. SoLink > Settings > paste the key > Save key > Test connection.
3. Accounts > Connect YouTube / Instagram (Instagram must be a Business account).
   You sign in on the platform's own page, then you're sent back here.
4. Compose > pick a video, title, caption, accounts > Publish now or Schedule.
   Scheduled posts are held by Zernio, so they go out even with this page closed.

The first 2 connected accounts on Zernio are free (check zernio.com/pricing).

## Security: what's protected and what isn't
GitHub Pages is static, so there is nowhere to hide a secret. Instead:
- **Bring your own key.** No key is in the code or the repo. Each person pastes their own.
- The key is kept in this tab only (forgotten on close) unless "Remember on this device" is ticked.
  Anyone who can use your browser profile could use a remembered key. Make a key just for SoLink
  and delete it in Zernio if a device is lost.
- **Strict Content-Security-Policy** (no inline scripts, no third-party scripts, no framing of
  forms/objects) so injected code can't run. All text is escaped before display, and imported
  backups are validated field by field.
- Requests go to Zernio over HTTPS only, with no cookies and no referrer.
- Platform passwords never touch SoLink: sign-in happens on YouTube/Instagram via Zernio.
- Old per-platform keys saved by earlier SoLink versions are deleted from the browser on load.
- Limits of Pages: it cannot send HTTP security headers (e.g. frame-ancestors), so clickjacking
  protection is not possible there. Don't share one key across people. Turn on 2FA on GitHub, Zernio, Google and Meta.

## If "Couldn't reach Zernio" appears
Your browser may be blocking direct calls to Zernio (CORS). Deploy `proxy/worker.js` on Cloudflare
Workers (free), set `ALLOWED_ORIGIN` to `https://anithing8.github.io`, then set
`window.SOLINK_API_BASE` in `js/config.js` to `https://<your-worker>.workers.dev/api/v1`.
The proxy stores nothing; it forwards your key to zernio.com only.

## Files
```
index.html       app shell + CSP
css/style.css    styling (light/dark, mobile nav)
js/config.js     API base URL
js/storage.js    local data, validation, key storage
js/api.js        Zernio client (accounts, connect, upload, posts)
js/app.js        UI
proxy/worker.js  optional CORS proxy
```
Backup: Settings > Export backup (key excluded).
