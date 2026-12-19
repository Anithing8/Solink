// storage.js — local data (posts, stats, accounts cache, snippets) + the Zernio API key.
// Nothing here is ever sent anywhere except your own browser's storage and,
// for the key, to Zernio itself over HTTPS.

const DB_KEY = "solink_data_v2";
const ZKEY = "solink_zernio_key";
const THEME_KEY = "solink_theme";
const API_BASE_KEY = "solink_api_base";

const PLATFORM_LABELS = {
  youtube: "YouTube",
  instagram: "Instagram",
  twitter: "X",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  threads: "Threads",
  pinterest: "Pinterest",
  bluesky: "Bluesky"
};

const CONNECTABLE = ["youtube", "instagram", "tiktok", "twitter", "linkedin", "facebook", "threads", "pinterest"];
const PLATFORM_LIMITS = { YouTube: 5000, Instagram: 2200, X: 280, TikTok: 2200, LinkedIn: 3000, Facebook: 63000, Threads: 500, Pinterest: 500, Bluesky: 300 };
const PLATFORM_COLORS = {
  YouTube: "#C4302B",
  Instagram: "#C13584",
  X: "#181A2A",
  TikTok: "#0D9488",
  LinkedIn: "#0A66C2",
  Facebook: "#1877F2",
  Threads: "#3F3F46",
  Pinterest: "#BD081C",
  Bluesky: "#0A7AFF"
};

function cuid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
const SAFE_ID = /^[\w.-]{1,64}$/;
const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;

// Keeps only the fields we expect, with the right types. Used for stored data and imports.
function cleanDB(raw) {
  const s = (v, n = 5000) => String(v == null ? "" : v).slice(0, n);
  const db = {
    accounts: [],
    posts: [],
    stats: [],
    snippets: [],
    notes: s(raw && raw.notes),
    isDemo: !!(raw && raw.isDemo)
  };
  const arr = x => (Array.isArray(x) ? x : []);

  arr(raw && raw.accounts).forEach(a => {
    if (!a || !SAFE_ID.test(a.id || "") || !a.zid) return;
    const platform = s(a.platform, 30).replace(/[^\w .-]/g, "");
    db.accounts.push({
      id: a.id,
      zid: s(a.zid, 80),
      zplatform: s(a.zplatform, 30).replace(/[^a-z0-9]/gi, "").toLowerCase(),
      profileId: s(a.profileId, 80),
      platform,
      handle: s(a.handle, 100),
      followers: +a.followers || 0,
      color: SAFE_COLOR.test(a.color || "") ? a.color : (PLATFORM_COLORS[platform] || "#6B7280")
    });
  });

  arr(raw && raw.posts).forEach(p => {
    if (!p || !SAFE_ID.test(p.id || "")) return;
    const status = ["draft", "scheduled", "published"].includes(p.status) ? p.status : "draft";
    db.posts.push({
      id: p.id,
      caption: s(p.caption),
      title: s(p.title, 100),
      visibility: ["public", "unlisted", "private"].includes(p.visibility) ? p.visibility : "public",
      mediaUrl: /^https:\/\//i.test(p.mediaUrl || "") ? s(p.mediaUrl, 2000) : "",
      accountIds: arr(p.accountIds).filter(i => SAFE_ID.test(i)),
      scheduleTime: p.scheduleTime && !isNaN(new Date(p.scheduleTime)) ? s(p.scheduleTime, 40) : null,
      status,
      zid: s(p.zid, 80),
      createdAt: s(p.createdAt, 40),
      publishedAt: p.publishedAt ? s(p.publishedAt, 40) : null,
      publishResults: arr(p.publishResults).map(r => ({
        accountId: s(r && r.accountId, 64),
        platform: s(r && r.platform, 30),
        ok: !!(r && r.ok),
        message: s(r && r.message, 300)
      }))
    });
  });

  arr(raw && raw.stats).forEach(t => {
    if (!t || !SAFE_ID.test(t.id || "")) return;
    db.stats.push({
      id: t.id,
      accountId: s(t.accountId, 64),
      date: s(t.date, 20),
      followers: +t.followers || 0,
      views: +t.views || 0,
      engagement: +t.engagement || 0
    });
  });

  arr(raw && raw.snippets).forEach(sn => {
    if (!sn || !SAFE_ID.test(sn.id || "")) return;
    const label = s(sn.label, 30).trim();
    const text = s(sn.text, 1000);
    if (label && text) db.snippets.push({ id: sn.id, label, text });
  });

  return db;
}

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return cleanDB(JSON.parse(raw));
  } catch (e) {}
  return cleanDB({});
}

let DB = loadDB();
function persist() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) {}
}

// Old versions stored third-party platform keys in this browser. Remove them.
try { localStorage.removeItem("solink_keys_v1"); localStorage.removeItem("solink_data_v1"); } catch (e) {}

// Zernio key: this tab only by default; on this device only if "remember" is ticked.
function getKey() { try { return sessionStorage.getItem(ZKEY) || localStorage.getItem(ZKEY) || ""; } catch (e) { return ""; } }
function keyIsRemembered() { try { return !!localStorage.getItem(ZKEY); } catch (e) { return false; } }
function setKey(key, remember) {
  try {
    sessionStorage.removeItem(ZKEY);
    localStorage.removeItem(ZKEY);
    (remember ? localStorage : sessionStorage).setItem(ZKEY, key);
  } catch (e) {}
}
function clearKey() { try { sessionStorage.removeItem(ZKEY); localStorage.removeItem(ZKEY); } catch (e) {} }

function getThemePref() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch (e) {}
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function setThemePref(theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
}

// Optional sample workspace data so users can explore the full studio UI immediately.
function buildSampleWorkspace() {
  const now = Date.now();
  const day = 86400000;
  const isoDate = offsetDays => new Date(now + offsetDays * day).toISOString().slice(0, 10);
  const isoDateTime = offsetHours => {
    const d = new Date(now + offsetHours * 3600000);
    d.setMinutes(0, 0, 0);
    return d.toISOString();
  };

  return cleanDB({
    isDemo: true,
    notes: "Posting cadence: Tue/Thu Shorts + Reels at 10am.\nKeep hooks under 3 seconds and include pinned CTA.",
    snippets: [
      { id: "sn1", label: "Creator CTA", text: "\n\nNew episodes drop every Tuesday — subscribe & drop your thoughts below!" },
      { id: "sn2", label: "Video Tags", text: "\n\n#creator #videoproduction #behindthescenes #studio" }
    ],
    accounts: [
      { id: "demo_yt", zid: "demo_yt", zplatform: "youtube", profileId: "demo", platform: "YouTube", handle: "@StudioCraft", followers: 24800, color: PLATFORM_COLORS.YouTube },
      { id: "demo_ig", zid: "demo_ig", zplatform: "instagram", profileId: "demo", platform: "Instagram", handle: "@studiocraft.tv", followers: 18400, color: PLATFORM_COLORS.Instagram },
      { id: "demo_tt", zid: "demo_tt", zplatform: "tiktok", profileId: "demo", platform: "TikTok", handle: "@studiocraft", followers: 41200, color: PLATFORM_COLORS.TikTok },
      { id: "demo_x", zid: "demo_x", zplatform: "twitter", profileId: "demo", platform: "X", handle: "@studiocraft_hq", followers: 6950, color: PLATFORM_COLORS.X }
    ],
    posts: [
      {
        id: "demo_p1",
        title: "Desk Setup Tour 2026: Minimal Creator Rig",
        caption: "We rebuilt our editing bay from scratch for zero-clutter 4K workflows. Full breakdown + gear links in bio.",
        visibility: "public",
        mediaUrl: "https://example.com/studio-tour.mp4",
        accountIds: ["demo_yt", "demo_ig", "demo_tt"],
        scheduleTime: isoDateTime(26),
        status: "scheduled",
        createdAt: isoDateTime(-12)
      },
      {
        id: "demo_p2",
        title: "",
        caption: "3 lighting mistakes that make crisp cameras look muddy — and the 60-second key light fix we use on every shoot.",
        visibility: "public",
        mediaUrl: "https://example.com/lighting-fix.mp4",
        accountIds: ["demo_ig", "demo_tt", "demo_x"],
        scheduleTime: isoDateTime(74),
        status: "scheduled",
        createdAt: isoDateTime(-8)
      },
      {
        id: "demo_p3",
        title: "Color Grading LUTs: Before & After",
        caption: "Testing warm skin-tone curves under overcast daylight. Which grade feels cleaner — A or B?",
        visibility: "unlisted",
        mediaUrl: "",
        accountIds: ["demo_yt", "demo_x"],
        scheduleTime: null,
        status: "draft",
        createdAt: isoDateTime(-4)
      },
      {
        id: "demo_p4",
        title: "How I Batch 12 Short Videos in 1 Afternoon",
        caption: "Scripting, A-roll, and tight pacing cuts in one focused block. Save this workflow for your next shoot day!",
        visibility: "public",
        mediaUrl: "https://example.com/batch-workflow.mp4",
        accountIds: ["demo_yt", "demo_ig", "demo_tt"],
        scheduleTime: isoDateTime(-50),
        publishedAt: isoDateTime(-50),
        status: "published",
        publishResults: [
          { accountId: "demo_yt", platform: "YouTube", ok: true, message: "Published" },
          { accountId: "demo_ig", platform: "Instagram", ok: true, message: "Published" },
          { accountId: "demo_tt", platform: "TikTok", ok: true, message: "Published" }
        ],
        createdAt: isoDateTime(-72)
      }
    ],
    stats: [
      { id: "st1", accountId: "demo_yt", date: isoDate(-21), followers: 21400, views: 68200, engagement: 5.1 },
      { id: "st2", accountId: "demo_yt", date: isoDate(-14), followers: 22900, views: 74500, engagement: 5.4 },
      { id: "st3", accountId: "demo_yt", date: isoDate(-7), followers: 23800, views: 81300, engagement: 5.8 },
      { id: "st4", accountId: "demo_yt", date: isoDate(-1), followers: 24800, views: 92400, engagement: 6.2 },
      { id: "st5", accountId: "demo_tt", date: isoDate(-14), followers: 36500, views: 190000, engagement: 7.4 },
      { id: "st6", accountId: "demo_tt", date: isoDate(-1), followers: 41200, views: 248000, engagement: 8.1 },
      { id: "st7", accountId: "demo_ig", date: isoDate(-1), followers: 18400, views: 54200, engagement: 4.9 }
    ]
  });
}
