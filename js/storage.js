// storage.js — localStorage persistence, validation, and key management.

const DB_KEY = "solink_data_v2";
const ZKEY = "solink_zernio_key";
const THEME_KEY = "solink_theme";
const API_BASE_KEY = "solink_api_base";

const PLATFORM_LABELS = {
  youtube: "YouTube", instagram: "Instagram", twitter: "X", tiktok: "TikTok",
  linkedin: "LinkedIn", facebook: "Facebook", threads: "Threads", pinterest: "Pinterest", bluesky: "Bluesky"
};

const CONNECTABLE = ["youtube", "instagram", "tiktok", "twitter", "linkedin", "facebook", "threads", "pinterest"];
const PLATFORM_LIMITS = { YouTube: 5000, Instagram: 2200, X: 280, TikTok: 2200, LinkedIn: 3000, Facebook: 63000, Threads: 500, Pinterest: 500, Bluesky: 300 };
const PLATFORM_COLORS = {
  YouTube: "#DC2626", Instagram: "#DB2777", X: "#18181B", TikTok: "#0D9488",
  LinkedIn: "#0284C7", Facebook: "#2563EB", Threads: "#3F3F46", Pinterest: "#E11D48", Bluesky: "#0EA5E9"
};

const cuid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const SAFE_ID = /^[\w.-]{1,64}$/;
const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;

function cleanDB(raw) {
  const s = (v, n = 5000) => String(v == null ? "" : v).slice(0, n);
  const arr = x => (Array.isArray(x) ? x : []);
  const db = { accounts: [], posts: [], stats: [], snippets: [], notes: s(raw && raw.notes), isDemo: !!(raw && raw.isDemo) };

  arr(raw && raw.accounts).forEach(a => {
    if (!a || !SAFE_ID.test(a.id || "") || !a.zid) return;
    const platform = s(a.platform, 30).replace(/[^\w .-]/g, "");
    db.accounts.push({
      id: a.id, zid: s(a.zid, 80), zplatform: s(a.zplatform, 30).replace(/[^a-z0-9]/gi, "").toLowerCase(),
      profileId: s(a.profileId, 80), platform, handle: s(a.handle, 100), followers: +a.followers || 0,
      color: SAFE_COLOR.test(a.color || "") ? a.color : (PLATFORM_COLORS[platform] || "#0F766E")
    });
  });

  arr(raw && raw.posts).forEach(p => {
    if (!p || !SAFE_ID.test(p.id || "")) return;
    db.posts.push({
      id: p.id, caption: s(p.caption), title: s(p.title, 100),
      visibility: ["public", "unlisted", "private"].includes(p.visibility) ? p.visibility : "public",
      mediaUrl: /^https:\/\//i.test(p.mediaUrl || "") ? s(p.mediaUrl, 2000) : "",
      accountIds: arr(p.accountIds).filter(i => SAFE_ID.test(i)),
      scheduleTime: p.scheduleTime && !isNaN(new Date(p.scheduleTime)) ? s(p.scheduleTime, 40) : null,
      status: ["draft", "scheduled", "published"].includes(p.status) ? p.status : "draft",
      zid: s(p.zid, 80), createdAt: s(p.createdAt, 40), publishedAt: p.publishedAt ? s(p.publishedAt, 40) : null,
      publishResults: arr(p.publishResults).map(r => ({
        accountId: s(r && r.accountId, 64), platform: s(r && r.platform, 30), ok: !!(r && r.ok), message: s(r && r.message, 300)
      }))
    });
  });

  arr(raw && raw.stats).forEach(t => {
    if (!t || !SAFE_ID.test(t.id || "")) return;
    db.stats.push({ id: t.id, accountId: s(t.accountId, 64), date: s(t.date, 20), followers: +t.followers || 0, views: +t.views || 0, engagement: +t.engagement || 0 });
  });

  arr(raw && raw.snippets).forEach(sn => {
    if (!sn || !SAFE_ID.test(sn.id || "")) return;
    const label = s(sn.label, 30).trim(), text = s(sn.text, 1000);
    if (label && text) db.snippets.push({ id: sn.id, label, text });
  });

  return db;
}

function loadDB() {
  try { const raw = localStorage.getItem(DB_KEY); if (raw) return cleanDB(JSON.parse(raw)); } catch (e) {}
  return cleanDB({});
}

let DB = loadDB();
const persist = () => { try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) {} };

try { localStorage.removeItem("solink_keys_v1"); localStorage.removeItem("solink_data_v1"); } catch (e) {}

const getKey = () => { try { return sessionStorage.getItem(ZKEY) || localStorage.getItem(ZKEY) || ""; } catch { return ""; } };
const keyIsRemembered = () => { try { return !!localStorage.getItem(ZKEY); } catch { return false; } };
function setKey(key, remember) {
  try { sessionStorage.removeItem(ZKEY); localStorage.removeItem(ZKEY); (remember ? localStorage : sessionStorage).setItem(ZKEY, key); } catch (e) {}
}
const clearKey = () => { try { sessionStorage.removeItem(ZKEY); localStorage.removeItem(ZKEY); } catch (e) {} };

function getThemePref() {
  try { const s = localStorage.getItem(THEME_KEY); if (s === "light" || s === "dark") return s; } catch (e) {}
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function setThemePref(theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
}

function buildSampleWorkspace() {
  const now = Date.now(), day = 86400000;
  const isoDate = d => new Date(now + d * day).toISOString().slice(0, 10);
  const isoDT = h => { const d = new Date(now + h * 3600000); d.setMinutes(0, 0, 0); return d.toISOString(); };
  return cleanDB({
    isDemo: true,
    notes: "Posting cadence: Tue/Thu at 10am.",
    snippets: [
      { id: "sn1", label: "Creator CTA", text: "\n\nNew videos every Tuesday — subscribe below." },
      { id: "sn2", label: "Video Tags", text: "\n\n#creator #studio #video" }
    ],
    accounts: [
      { id: "demo_yt", zid: "demo_yt", zplatform: "youtube", profileId: "demo", platform: "YouTube", handle: "@StudioCraft", followers: 24800, color: PLATFORM_COLORS.YouTube },
      { id: "demo_ig", zid: "demo_ig", zplatform: "instagram", profileId: "demo", platform: "Instagram", handle: "@studiocraft.tv", followers: 18400, color: PLATFORM_COLORS.Instagram },
      { id: "demo_tt", zid: "demo_tt", zplatform: "tiktok", profileId: "demo", platform: "TikTok", handle: "@studiocraft", followers: 41200, color: PLATFORM_COLORS.TikTok },
      { id: "demo_x", zid: "demo_x", zplatform: "twitter", profileId: "demo", platform: "X", handle: "@studiocraft_hq", followers: 6950, color: PLATFORM_COLORS.X }
    ],
    posts: [
      { id: "demo_p1", title: "Minimal Desk Setup 2026", caption: "Rebuilt our editing bay for zero-clutter 4K workflows.", visibility: "public", mediaUrl: "https://example.com/setup.mp4", accountIds: ["demo_yt", "demo_ig", "demo_tt"], scheduleTime: isoDT(26), status: "scheduled", createdAt: isoDT(-12) },
      { id: "demo_p2", title: "", caption: "3 lighting mistakes that make crisp cameras look muddy.", visibility: "public", mediaUrl: "https://example.com/lighting.mp4", accountIds: ["demo_ig", "demo_tt", "demo_x"], scheduleTime: isoDT(74), status: "scheduled", createdAt: isoDT(-8) },
      { id: "demo_p3", title: "Color Grading LUTs", caption: "Testing warm skin-tone curves under overcast daylight.", visibility: "unlisted", mediaUrl: "", accountIds: ["demo_yt", "demo_x"], scheduleTime: null, status: "draft", createdAt: isoDT(-4) },
      { id: "demo_p4", title: "Batch 12 Videos in 1 Afternoon", caption: "Scripting, A-roll, and pacing cuts in one focused block.", visibility: "public", mediaUrl: "https://example.com/batch.mp4", accountIds: ["demo_yt", "demo_ig"], scheduleTime: isoDT(-50), publishedAt: isoDT(-50), status: "published", publishResults: [{ accountId: "demo_yt", platform: "YouTube", ok: true, message: "Sent" }], createdAt: isoDT(-72) }
    ],
    stats: [
      { id: "st1", accountId: "demo_yt", date: isoDate(-21), followers: 21400, views: 68200, engagement: 5.1 },
      { id: "st2", accountId: "demo_yt", date: isoDate(-14), followers: 22900, views: 74500, engagement: 5.4 },
      { id: "st3", accountId: "demo_yt", date: isoDate(-7), followers: 23800, views: 81300, engagement: 5.8 },
      { id: "st4", accountId: "demo_yt", date: isoDate(-1), followers: 24800, views: 92400, engagement: 6.2 },
      { id: "st5", accountId: "demo_tt", date: isoDate(-1), followers: 41200, views: 248000, engagement: 8.1 }
    ]
  });
}
