// storage.js — local data (posts, stats, accounts cache) + the Zernio API key.
// Nothing here is ever sent anywhere except your own browser's storage and,
// for the key, to Zernio itself over HTTPS.

const DB_KEY = "solink_data_v2";
const ZKEY = "solink_zernio_key";

const PLATFORM_LABELS = { youtube: "YouTube", instagram: "Instagram", twitter: "X", tiktok: "TikTok", linkedin: "LinkedIn", facebook: "Facebook", threads: "Threads", pinterest: "Pinterest", bluesky: "Bluesky" };
const CONNECTABLE = ["youtube", "instagram", "tiktok", "twitter", "linkedin", "facebook", "threads", "pinterest"];
const PLATFORM_LIMITS = { YouTube: 5000, Instagram: 2200, X: 280, TikTok: 2200, LinkedIn: 3000, Facebook: 63000, Threads: 500, Pinterest: 500, Bluesky: 300 };
const PLATFORM_COLORS = { YouTube: "#C4302B", Instagram: "#B23A72", X: "#181A2A", TikTok: "#1F8E82", LinkedIn: "#2457A5", Facebook: "#1877F2", Threads: "#444", Pinterest: "#BD081C", Bluesky: "#0A7AFF" };

function cuid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
const SAFE_ID = /^[\w.-]{1,64}$/;
const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;

// Keeps only the fields we expect, with the right types. Used for stored data and imports.
function cleanDB(raw) {
  const s = (v, n = 5000) => String(v == null ? "" : v).slice(0, n);
  const db = { accounts: [], posts: [], stats: [], notes: s(raw && raw.notes) };
  const arr = x => (Array.isArray(x) ? x : []);
  arr(raw && raw.accounts).forEach(a => {
    if (!a || !SAFE_ID.test(a.id || "") || !a.zid) return;
    const platform = s(a.platform, 30).replace(/[^\w .-]/g, "");
    db.accounts.push({ id: a.id, zid: s(a.zid, 80), zplatform: s(a.zplatform, 30).replace(/[^a-z0-9]/gi, "").toLowerCase(), profileId: s(a.profileId, 80), platform, handle: s(a.handle, 100), followers: +a.followers || 0, color: SAFE_COLOR.test(a.color || "") ? a.color : (PLATFORM_COLORS[platform] || "#888") });
  });
  arr(raw && raw.posts).forEach(p => {
    if (!p || !SAFE_ID.test(p.id || "")) return;
    const status = ["draft", "scheduled", "published"].includes(p.status) ? p.status : "draft";
    db.posts.push({ id: p.id, caption: s(p.caption), title: s(p.title, 100), visibility: ["public", "unlisted", "private"].includes(p.visibility) ? p.visibility : "public",
      mediaUrl: /^https:\/\//i.test(p.mediaUrl || "") ? s(p.mediaUrl, 2000) : "", accountIds: arr(p.accountIds).filter(i => SAFE_ID.test(i)),
      scheduleTime: p.scheduleTime && !isNaN(new Date(p.scheduleTime)) ? s(p.scheduleTime, 40) : null, status, zid: s(p.zid, 80),
      createdAt: s(p.createdAt, 40), publishedAt: p.publishedAt ? s(p.publishedAt, 40) : null,
      publishResults: arr(p.publishResults).map(r => ({ accountId: s(r && r.accountId, 64), platform: s(r && r.platform, 30), ok: !!(r && r.ok), message: s(r && r.message, 300) })) });
  });
  arr(raw && raw.stats).forEach(t => {
    if (!t || !SAFE_ID.test(t.id || "")) return;
    db.stats.push({ id: t.id, accountId: s(t.accountId, 64), date: s(t.date, 20), followers: +t.followers || 0, views: +t.views || 0, engagement: +t.engagement || 0 });
  });
  return db;
}

function loadDB() {
  try { const raw = localStorage.getItem(DB_KEY); if (raw) return cleanDB(JSON.parse(raw)); } catch (e) {}
  return cleanDB({});
}
let DB = loadDB();
function persist() { try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) {} }

// Old versions stored third-party platform keys in this browser. Remove them.
try { localStorage.removeItem("solink_keys_v1"); localStorage.removeItem("solink_data_v1"); } catch (e) {}

// Zernio key: this tab only by default; on this device only if "remember" is ticked.
function getKey() { try { return sessionStorage.getItem(ZKEY) || localStorage.getItem(ZKEY) || ""; } catch (e) { return ""; } }
function keyIsRemembered() { try { return !!localStorage.getItem(ZKEY); } catch (e) { return false; } }
function setKey(key, remember) {
  try { sessionStorage.removeItem(ZKEY); localStorage.removeItem(ZKEY); (remember ? localStorage : sessionStorage).setItem(ZKEY, key); } catch (e) {}
}
function clearKey() { try { sessionStorage.removeItem(ZKEY); localStorage.removeItem(ZKEY); } catch (e) {} }
