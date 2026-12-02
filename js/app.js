// app.js — UI wiring: rendering views, handling forms, tying storage.js and api.js together.

function go(view) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav button").forEach(b => b.classList.remove("active"));
  document.getElementById("view-" + view).classList.add("active");
  document.querySelector(`.nav button[data-view="${view}"]`).classList.add("active");
  if (view === "dashboard") renderDashboard();
  if (view === "compose") renderCompose();
  if (view === "calendar") renderCalendar();
  if (view === "drafts") renderDrafts();
  if (view === "accounts") renderAccounts();
  if (view === "analytics") renderAnalytics();
  if (view === "settings") renderSettings();
}




function toast(msg, kind) {
  const t = document.createElement("div");
  t.className = "toast" + (kind ? " " + kind : "");
  t.textContent = msg;
  document.getElementById("toastWrap").appendChild(t);
  setTimeout(() => t.remove(), 4200);
}

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const totalFollowers = DB.accounts.reduce((s, a) => s + (+a.followers || 0), 0);
  const scheduled = DB.posts.filter(p => p.status === "scheduled").length;
  const published = DB.posts.filter(p => p.status === "published").length;
  const drafts = DB.posts.filter(p => p.status === "draft").length;

  document.getElementById("statRow").innerHTML = `
    <div class="stat"><div class="label">Total followers</div><div class="value">${fmt(totalFollowers)}</div><div class="delta">across ${DB.accounts.length} account${DB.accounts.length === 1 ? "" : "s"}</div></div>
    <div class="stat"><div class="label">Scheduled</div><div class="value">${scheduled}</div><div class="delta">queued to go out</div></div>
    <div class="stat"><div class="label">Published</div><div class="value">${published}</div><div class="delta">sent so far</div></div>
    <div class="stat"><div class="label">Drafts</div><div class="value">${drafts}</div><div class="delta">not finished yet</div></div>
  `;

  const upcoming = DB.posts.filter(p => p.status === "scheduled").sort((a, b) => new Date(a.scheduleTime) - new Date(b.scheduleTime)).slice(0, 6);
  document.getElementById("upcomingCount").textContent = DB.posts.filter(p => p.status === "scheduled").length + " total";
  document.getElementById("upcomingList").innerHTML = upcoming.length ? upcoming.map(postRowHTML).join("") :
    `<div class="empty">Nothing scheduled. <a href="#" data-act="go" data-arg="compose" style="color:var(--accent);font-weight:600;">Write a post</a> to fill your queue.</div>`;

  document.getElementById("dashAccounts").innerHTML = DB.accounts.length ? DB.accounts.map(a => `
    <div class="kv"><span>${escapeHtml(a.handle)} <span style="color:var(--ink-soft);">· ${a.platform}</span></span><b>${fmt(a.followers || 0)}</b></div>
  `).join("") : `<div class="empty">No accounts yet. <a href="#" data-act="go" data-arg="accounts" style="color:var(--accent);font-weight:600;">Connect one</a>.</div>`;

  const recent = DB.posts.filter(p => p.status === "published").sort((a, b) => new Date(b.publishedAt || b.scheduleTime || 0) - new Date(a.publishedAt || a.scheduleTime || 0)).slice(0, 5);
  document.getElementById("recentPosts").innerHTML = recent.length ? recent.map(postRowHTML).join("") : `<div class="empty">Nothing published yet.</div>`;
}

function postRowHTML(p) {
  const accts = p.accountIds.map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  const tags = accts.map(a => `<span class="tag" style="background:${a.color || PLATFORM_COLORS[a.platform]}">${a.platform}</span>`).join(" ");
  const when = p.status === "scheduled" ? "Scheduled · " + fmtDate(p.scheduleTime) : p.status === "published" ? "Published · " + fmtDate(p.publishedAt || p.scheduleTime) : "Draft";
  const failed = (p.publishResults || []).some(r => !r.ok);
  const statusPill = p.status === "published"
    ? (failed ? `<span class="status-pill fail">some failed</span>` : `<span class="status-pill ok">sent</span>`)
    : "";
  return `<div class="post-row" data-act="openPost" data-arg="${p.id}" style="cursor:pointer;">
    <div class="platform-dot" style="background:${accts[0] ? (accts[0].color || PLATFORM_COLORS[accts[0].platform]) : '#999'}"></div>
    <div class="post-body">
      <div class="cap">${escapeHtml(p.title || p.caption) || "<em style='color:var(--ink-soft)'>(no caption)</em>"}</div>
      <div class="post-meta">${tags} <span>${when}</span> ${statusPill}</div>
    </div>
  </div>`;
}

function openPost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  const accts = p.accountIds.map(aid => DB.accounts.find(a => a.id === aid)).filter(Boolean);
  const resultsHtml = (p.publishResults || []).map(r => `
    <div class="kv"><span>${r.platform}</span><span class="status-pill ${r.ok ? 'ok' : 'fail'}">${r.ok ? 'sent' : 'failed'}</span></div>
    ${!r.ok ? `<div style="font-size:11.5px;color:var(--bad);margin:-4px 0 6px;">${escapeHtml(r.message || '')}</div>` : ""}
  `).join("");

  document.getElementById("postModalContent").innerHTML = `
    <h3>Post details</h3>
    <div class="field"><label>Caption</label><div style="font-size:13.5px;white-space:pre-wrap;">${escapeHtml(p.caption) || "(none)"}</div></div>
    ${p.title ? `<div class="field"><label>Title</label><div style="font-size:13.5px;">${escapeHtml(p.title)}</div></div>` : ""}
    ${p.mediaUrl ? `<div class="field"><label>Media</label><div style="font-size:12.5px;word-break:break-all;color:var(--ink-soft);">${escapeHtml(p.mediaUrl)}</div></div>` : ""}
    <div class="field"><label>Accounts</label><div>${accts.map(a => `<span class="tag" style="background:${a.color || PLATFORM_COLORS[a.platform]};margin-right:5px;">${a.platform} ${escapeHtml(a.handle)}</span>`).join("")}</div></div>
    <div class="field"><label>Status</label><div style="font-size:13px;text-transform:capitalize;">${p.status} ${p.scheduleTime ? "· " + fmtDate(p.scheduleTime) : ""}</div></div>
    ${resultsHtml ? `<div class="field"><label>Publish results</label>${resultsHtml}</div>` : ""}
    <div class="modal-actions">
      ${p.status === "draft" ? `<button class="btn secondary" data-act="attemptPublish" data-arg="${p.id}">Publish now</button>` : ""}
      ${p.status !== "published" ? `<button class="btn danger" data-act="deletePost" data-arg="${p.id}">Delete</button>` : ""}
      <button class="btn secondary" data-act="closePostModal">Close</button>
    </div>
  `;
  document.getElementById("postModalBg").classList.add("active");
}
function closePostModal() { document.getElementById("postModalBg").classList.remove("active"); }





/* ---------- Compose ---------- */




function updatePreview() {
  const cap = document.getElementById("caption").value;
  const media = composeFile ? "Video: " + composeFile.name : document.getElementById("mediaUrl").value;
  const box = document.getElementById("composePreview");
  if (!cap && !media && selectedAccountIds.size === 0) {
    box.innerHTML = `<div class="empty">Your post preview appears here as you type.</div>`;
    return;
  }
  const accts = [...selectedAccountIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  box.innerHTML = `
    ${accts.length ? `<div style="margin-bottom:10px;">${accts.map(a => `<span class="tag" style="background:${a.color || PLATFORM_COLORS[a.platform]};margin-right:5px;">${a.platform}</span>`).join("")}</div>` : ""}
    ${media ? `<div style="font-size:11.5px;color:var(--ink-soft);margin-bottom:8px;word-break:break-all;">🔗 ${escapeHtml(media)}</div>` : ""}
    <div style="font-size:13.5px;white-space:pre-wrap;line-height:1.55;">${escapeHtml(cap) || "<em style='color:var(--ink-soft)'>No caption yet</em>"}</div>
  `;
}






/* ---------- Calendar ---------- */
let calCursor = new Date();
function calShift(dir) {
  if (dir === 0) { calCursor = new Date(); } else { calCursor.setMonth(calCursor.getMonth() + dir); }
  renderCalendar();
}
function renderCalendar() {
  const y = calCursor.getFullYear(), m = calCursor.getMonth();
  document.getElementById("calMonthLabel").textContent = calCursor.toLocaleString(undefined, { month: "long", year: "numeric" });
  const firstDay = new Date(y, m, 1);
  const startOffset = firstDay.getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const daysInPrevMonth = new Date(y, m, 0).getDate();
  const today = new Date();

  let cells = [];
  for (let i = startOffset - 1; i >= 0; i--) cells.push({ day: daysInPrevMonth - i, other: true, dateObj: new Date(y, m - 1, daysInPrevMonth - i) });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, other: false, dateObj: new Date(y, m, d) });
  while (cells.length % 7 !== 0) {
    const nextD = cells.length - (startOffset + daysInMonth) + 1;
    cells.push({ day: nextD, other: true, dateObj: new Date(y, m + 1, nextD) });
  }

  const dows = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let html = dows.map(d => `<div class="cal-dow">${d}</div>`).join("");

  html += cells.map(c => {
    const isToday = c.dateObj.toDateString() === today.toDateString();
    const dayPosts = DB.posts.filter(p => p.scheduleTime && new Date(p.scheduleTime).toDateString() === c.dateObj.toDateString());
    const postsHtml = dayPosts.slice(0, 3).map(p => {
      const a = DB.accounts.find(x => x.id === p.accountIds[0]);
      const color = a ? (a.color || PLATFORM_COLORS[a.platform]) : "#999";
      return `<div class="cal-post" style="background:${color}" data-act="openPost" data-arg="${p.id}" title="${escapeHtml(p.caption)}">${escapeHtml(p.caption) || "(no caption)"}</div>`;
    }).join("");
    const more = dayPosts.length > 3 ? `<div style="font-size:10px;color:var(--ink-soft);">+${dayPosts.length - 3} more</div>` : "";
    return `<div class="cal-cell ${c.other ? 'other-month' : ''} ${isToday ? 'today' : ''}"><div class="datenum">${c.day}</div>${postsHtml}${more}</div>`;
  }).join("");

  document.getElementById("calGrid").innerHTML = html;
}

/* ---------- Drafts / queue ---------- */
function renderDrafts() {
  const drafts = DB.posts.filter(p => p.status === "draft").sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const scheduled = DB.posts.filter(p => p.status === "scheduled").sort((a, b) => new Date(a.scheduleTime) - new Date(b.scheduleTime));
  const published = DB.posts.filter(p => p.status === "published").sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
  document.getElementById("draftsList").innerHTML = drafts.length ? drafts.map(postRowHTML).join("") : `<div class="empty">No drafts.</div>`;
  document.getElementById("scheduledList").innerHTML = scheduled.length ? scheduled.map(postRowHTML).join("") : `<div class="empty">Nothing scheduled.</div>`;
  document.getElementById("publishedList").innerHTML = published.length ? published.map(postRowHTML).join("") : `<div class="empty">Nothing published yet.</div>`;
}

/* ---------- Accounts ---------- */






/* ---------- Analytics ---------- */
function renderAnalytics() {
  const maxF = Math.max(1, ...DB.accounts.map(a => +a.followers || 0));
  document.getElementById("followerChart").innerHTML = DB.accounts.length ? DB.accounts.map(a => {
    const h = Math.max(4, Math.round(((+a.followers || 0) / maxF) * 150));
    return `<div class="bar-col"><div class="bar-val">${fmt(a.followers || 0)}</div><div class="bar" style="height:${h}px;background:${a.color || PLATFORM_COLORS[a.platform]}"></div><div class="bar-label">${a.platform}</div></div>`;
  }).join("") : `<div class="empty">Add accounts to see this chart.</div>`;

  const tbody = document.querySelector("#statTable tbody");
  const rows = [...DB.stats].sort((a, b) => new Date(b.date) - new Date(a.date));
  tbody.innerHTML = rows.length ? rows.map(s => {
    const a = DB.accounts.find(x => x.id === s.accountId);
    return `<tr><td>${escapeHtml(s.date)}</td><td>${a ? escapeHtml(a.handle) : "(removed)"}</td><td>${fmt(s.followers)}</td><td>${fmt(s.views)}</td><td>${s.engagement}%</td><td><button class="btn danger small" data-act="deleteStat" data-arg="${s.id}">Delete</button></td></tr>`;
  }).join("") : `<tr><td colspan="6" style="color:var(--ink-soft);">No entries logged yet.</td></tr>`;
}
function openStatModal() {
  document.getElementById("statAccount").innerHTML = DB.accounts.map(a => `<option value="${a.id}">${a.platform} · ${escapeHtml(a.handle)}</option>`).join("");
  document.getElementById("statDate").value = new Date().toISOString().slice(0, 10);
  document.getElementById("statFollowers").value = "";
  document.getElementById("statViews").value = "";
  document.getElementById("statEngagement").value = "";
  document.getElementById("statModalBg").classList.add("active");
}
function closeStatModal() { document.getElementById("statModalBg").classList.remove("active"); }
function saveStat() {
  const accountId = document.getElementById("statAccount").value;
  if (!accountId) { toast("Add an account first."); return; }
  const entry = {
    id: cuid(), accountId,
    date: document.getElementById("statDate").value || new Date().toISOString().slice(0, 10),
    followers: +document.getElementById("statFollowers").value || 0,
    views: +document.getElementById("statViews").value || 0,
    engagement: +document.getElementById("statEngagement").value || 0
  };
  DB.stats.push(entry);
  const a = DB.accounts.find(x => x.id === accountId);
  if (a && entry.followers) a.followers = entry.followers;
  persist(); closeStatModal(); renderAnalytics(); toast("Stats logged.");
}
function deleteStat(id) {
  DB.stats = DB.stats.filter(s => s.id !== id);
  persist(); renderAnalytics();
}

/* ---------- Settings ---------- */



function saveNotes() {
  DB.notes = document.getElementById("apiNotes").value;
  persist(); toast("Notes saved.");
}




/* ---------- Helpers ---------- */
function fmt(n) {
  n = +n || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return n.toString();
}
function fmtDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
function escapeHtml(s) {
  if (!s) return "";
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function refreshCurrentView() {
  const active = document.querySelector(".view.active").id.replace("view-", "");
  go(active);
}
function refreshBackground() {
  const active = document.querySelector(".view.active").id.replace("view-", "");
  if (["dashboard", "drafts", "calendar"].includes(active)) go(active);
}
document.getElementById("postModalBg").addEventListener("click", e => { if (e.target.id === "postModalBg") closePostModal(); });
document.getElementById("statModalBg").addEventListener("click", e => { if (e.target.id === "statModalBg") closeStatModal(); });


/* ================= Zernio-powered features ================= */
const $ = id => document.getElementById(id);
let selectedAccountIds = new Set();
let composeFile = null;
let busy = false;

function platformsReady() { return DB.accounts.length > 0; }

function updateStatus() {
  const el = $("zStatus"); if (!el) return;
  const has = !!getKey();
  el.textContent = has ? "Zernio: key set" : "Zernio: no key";
  el.className = "key-status " + (has ? "ok" : "missing");
}

async function syncNow(silent) {
  if (!getKey()) { if (!silent) toast("Add your Zernio API key in Settings first.", "err"); return; }
  try {
    const n = await syncAccounts();
    if (!silent) toast(n ? n + " account" + (n === 1 ? "" : "s") + " synced." : "No accounts connected yet. Use Connect below.", n ? "ok" : "");
  } catch (e) { if (!silent) toast(e.message, "err"); }
  refreshCurrentView();
}

/* ---------- Accounts ---------- */
function renderAccounts() {
  $("connectGrid").innerHTML = CONNECTABLE.map(p => `<button class="btn secondary" data-act="connectPlatform" data-arg="${p}"><span class="swatch" style="background:${PLATFORM_COLORS[PLATFORM_LABELS[p]]}"></span>${PLATFORM_LABELS[p]}</button>`).join("");
  $("acctGrid").innerHTML = DB.accounts.length ? DB.accounts.map(a => {
    const initials = (a.handle || a.platform).replace("@", "").slice(0, 2).toUpperCase();
    const postsCount = DB.posts.filter(p => p.accountIds.includes(a.id)).length;
    return `<div class="acct-card">
      <div class="top"><div class="acct-avatar" style="background:${a.color}">${escapeHtml(initials)}</div>
        <div><div class="handle">${escapeHtml(a.handle)}</div><div class="plat">${escapeHtml(a.platform)}</div></div></div>
      <div class="acct-stats"><div><b>${fmt(a.followers)}</b>followers</div><div><b>${postsCount}</b>posts</div></div>
      <div class="key-status ok">Connected through Zernio</div>
      <div class="row-actions"><button class="btn danger small" data-act="disconnectAccount" data-arg="${a.id}">Disconnect</button></div>
    </div>`;
  }).join("") : `<div class="empty">No accounts yet. Add your Zernio key in Settings, then connect a platform above.</div>`;
}
async function connectPlatform(p) {
  if (!CONNECTABLE.includes(p)) return;
  if (!getKey()) { toast("Add your Zernio API key in Settings first.", "err"); go("settings"); return; }
  toast("Opening " + PLATFORM_LABELS[p] + " sign-in…");
  try { location.assign(await zConnectUrl(p)); } catch (e) { toast(e.message, "err"); }
}
async function disconnectAccount(id) {
  const a = DB.accounts.find(x => x.id === id); if (!a) return;
  if (!confirm("Disconnect " + a.handle + " from Zernio? Scheduled posts for it will not go out.")) return;
  try { await zDisconnect(a.zid); DB.accounts = DB.accounts.filter(x => x.id !== id); persist(); renderAccounts(); toast("Account disconnected.", "ok"); }
  catch (e) { toast(e.message, "err"); }
}

/* ---------- Compose ---------- */
function renderCompose() {
  selectedAccountIds = new Set(); composeFile = null;
  $("composeAccounts").innerHTML = DB.accounts.length ? DB.accounts.map(a => `
    <label class="platform-pick" id="pick-${a.id}"><input type="checkbox" data-pick="${a.id}">
      <span class="swatch" style="background:${a.color}"></span>${escapeHtml(a.platform)} · ${escapeHtml(a.handle)}</label>`).join("")
    : `<div class="empty">Connect an account first, in the Accounts tab.</div>`;
  ["caption", "mediaUrl", "scheduleTime", "postTitle"].forEach(i => { $(i).value = ""; });
  $("videoFile").value = ""; $("dropText").textContent = "Choose a video file (MP4 or MOV)"; $("drop").classList.remove("has");
  $("uploadBar").hidden = true;
  updateCharCount(); updatePreview();
}
function toggleAccount(id) {
  const el = $("pick-" + id); if (!el) return;
  if (selectedAccountIds.has(id)) { selectedAccountIds.delete(id); el.classList.remove("checked"); }
  else { selectedAccountIds.add(id); el.classList.add("checked"); }
  updateCharCount();
}
function onVideoChosen() {
  const f = $("videoFile").files[0] || null;
  if (f && f.size > 4 * 1024 * 1024 * 1024) { toast("That video is over 4 GB.", "err"); $("videoFile").value = ""; return; }
  composeFile = f;
  $("dropText").textContent = f ? f.name + " (" + (f.size / 1048576).toFixed(1) + " MB)" : "Choose a video file (MP4 or MOV)";
  $("drop").classList.toggle("has", !!f);
  if (f && !$("postTitle").value) $("postTitle").value = f.name.replace(/\.[^.]+$/, "").slice(0, 100);
  updatePreview();
}
function updateCharCount() {
  const len = $("caption").value.length;
  $("charcount").textContent = len + " characters";
  const w = [];
  selectedAccountIds.forEach(id => {
    const a = DB.accounts.find(x => x.id === id); if (!a) return;
    const limit = PLATFORM_LIMITS[a.platform];
    if (limit && len > limit) w.push(`<span class="warn">Over ${escapeHtml(a.platform)}'s ${limit}-character limit by ${len - limit}.</span>`);
  });
  $("limitWarnings").innerHTML = w.join("<br>");
  updatePreview();
}
function buildPost(status) {
  const mediaUrl = $("mediaUrl").value.trim();
  const scheduleTime = $("scheduleTime").value;
  if (mediaUrl && !/^https:\/\/[^\s]+$/i.test(mediaUrl)) { toast("The media link must start with https://", "err"); return null; }
  if (status !== "draft" && !selectedAccountIds.size) { toast("Pick at least one account.", "err"); return null; }
  const picked = [...selectedAccountIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  const hasMedia = !!(composeFile || mediaUrl);
  if (status !== "draft") {
    if (picked.some(a => a.zplatform === "youtube") && !composeFile && !mediaUrl) { toast("YouTube needs a video.", "err"); return null; }
    if (picked.some(a => a.zplatform === "youtube") && !$("postTitle").value.trim()) { toast("Add a title. YouTube requires one.", "err"); return null; }
    if (picked.some(a => ["instagram", "tiktok"].includes(a.zplatform)) && !hasMedia) { toast("Instagram and TikTok need a video or image.", "err"); return null; }
    if (!hasMedia && !$("caption").value.trim()) { toast("Write a caption or add media first.", "err"); return null; }
  }
  return { id: cuid(), caption: $("caption").value.trim(), title: $("postTitle").value.trim().slice(0, 100), visibility: $("visibility").value,
    mediaUrl, accountIds: [...selectedAccountIds], scheduleTime: scheduleTime || null, status, zid: "",
    createdAt: new Date().toISOString(), publishedAt: null, publishResults: [] };
}
function setBusy(on, label) {
  busy = on;
  document.querySelectorAll("#view-compose .btn").forEach(b => { b.disabled = on; });
  const bar = $("uploadBar"); bar.hidden = !on; bar.value = 0;
  if (label) toast(label);
}
async function deliver(p, file) {
  const accts = p.accountIds.map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  if (!accts.length) throw new ZError("None of the selected accounts are connected any more.", "gone");
  let mediaUrl = p.mediaUrl;
  if (file) { setBusy(true, "Uploading video…"); mediaUrl = await zUploadVideo(file, pct => { $("uploadBar").value = pct; }); }
  const body = { content: p.caption, title: p.title || undefined, visibility: p.visibility,
    platforms: accts.map(a => ({ platform: a.zplatform, accountId: a.zid })), profileId: accts[0].profileId || undefined };
  if (mediaUrl) body.mediaItems = [{ type: file || /\.(mp4|mov|m4v|webm)(\?|$)/i.test(mediaUrl) ? "video" : "image", url: mediaUrl }];
  if (p.scheduleTime) { body.scheduledFor = new Date(p.scheduleTime).toISOString(); body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone; }
  else body.publishNow = true;
  const data = await zCreatePost(body);
  p.zid = String((data.post && (data.post._id || data.post.id)) || data._id || data.id || "").slice(0, 80);
  p.publishResults = accts.map(a => ({ accountId: a.id, platform: a.platform, ok: true, message: p.scheduleTime ? "Scheduled at Zernio" : "Sent to Zernio" }));
}
async function submitPost(status) {
  if (busy) return;
  const p = buildPost(status); if (!p) return;
  if (status === "scheduled") {
    if (!p.scheduleTime) return toast("Pick a schedule time first, or use Publish now.", "err");
    if (new Date(p.scheduleTime).getTime() < Date.now() + 60000) return toast("Pick a time at least a minute from now.", "err");
  }
  setBusy(true);
  try {
    await deliver(p, composeFile);
    p.status = status; if (status === "published") p.publishedAt = new Date().toISOString();
    DB.posts.push(p); persist(); setBusy(false);
    toast(status === "scheduled" ? "Scheduled. Zernio will post it even if you close this page." : "Sent. Your post is going out now.", "ok");
    go("dashboard");
  } catch (e) {
    p.status = "draft"; p.publishResults = [{ accountId: "", platform: "", ok: false, message: e.message }];
    DB.posts.push(p); persist(); setBusy(false);
    toast(e.message + " Your text was saved as a draft.", "err");
  }
}
const publishNow = () => submitPost("published");
const scheduleForLater = () => submitPost("scheduled");
function saveDraft() {
  const p = buildPost("draft"); if (!p) return;
  DB.posts.push(p); persist();
  toast(composeFile ? "Draft saved. The video file isn't kept, so choose it again when you publish." : "Draft saved."); go("drafts");
}
async function attemptPublish(id) {
  const p = DB.posts.find(x => x.id === id); if (!p || busy) return;
  if (!p.accountIds.length) return toast("Edit this draft: it has no accounts.", "err");
  if (p.accountIds.some(i => { const a = DB.accounts.find(x => x.id === i); return a && a.zplatform === "youtube"; }) && !p.mediaUrl) return toast("YouTube needs a video. Compose a new post with the file attached.", "err");
  busy = true; toast("Publishing…");
  try { p.scheduleTime = null; await deliver(p, null); p.status = "published"; p.publishedAt = new Date().toISOString(); persist(); toast("Sent.", "ok"); }
  catch (e) { p.publishResults = [{ accountId: "", platform: "", ok: false, message: e.message }]; persist(); toast(e.message, "err"); }
  busy = false; openPost(id); refreshBackground();
}
async function deletePost(id) {
  const p = DB.posts.find(x => x.id === id); if (!p) return;
  if (p.status === "scheduled" && p.zid) { try { await zDeletePost(p.zid); } catch (e) { toast("Couldn't cancel it at Zernio: " + e.message, "err"); return; } }
  DB.posts = DB.posts.filter(x => x.id !== id);
  persist(); closePostModal(); refreshCurrentView(); toast("Post deleted.");
}

/* ---------- Settings ---------- */
function renderSettings() {
  $("apiNotes").value = DB.notes || "";
  $("zKey").value = ""; $("zKey").placeholder = getKey() ? "A key is saved. Paste a new one to replace it." : "Paste your Zernio API key";
  $("zRemember").checked = keyIsRemembered();
  updateStatus();
}
function saveZernioKey() {
  const v = $("zKey").value.trim();
  if (!/^\S{16,200}$/.test(v)) return toast("That doesn't look like a Zernio key. Copy it again from the Zernio dashboard.", "err");
  setKey(v, $("zRemember").checked); $("zKey").value = ""; updateStatus();
  toast("Key saved. Syncing accounts…", "ok"); syncNow(false);
}
async function testZernio() {
  try { const d = await zAccounts(); toast("Connected. " + (d.accounts || []).length + " account(s) found.", "ok"); }
  catch (e) { toast(e.message, "err"); }
}
function clearZernioKey() { clearKey(); updateStatus(); renderSettings(); toast("Key removed from this browser."); }

function exportData() {
  const blob = new Blob([JSON.stringify(DB, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "solink-backup-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click(); URL.revokeObjectURL(url);
  toast("Backup downloaded. It does not include your API key.");
}
function importData(evt) {
  const file = evt.target.files[0]; if (!file) return;
  if (file.size > 5 * 1024 * 1024) return toast("That file is too large to be a SoLink backup.", "err");
  const reader = new FileReader();
  reader.onload = () => {
    try { const raw = JSON.parse(reader.result); if (!raw || !Array.isArray(raw.posts)) throw 0; DB = cleanDB(raw); persist(); toast("Backup imported.", "ok"); refreshCurrentView(); }
    catch (e) { toast("That file doesn't look like a SoLink backup.", "err"); }
  };
  reader.readAsText(file); evt.target.value = "";
}
function resetAll() {
  if (!confirm("Delete all posts, stats and notes stored in this browser? Your Zernio key and Zernio account stay as they are.")) return;
  localStorage.removeItem(DB_KEY); DB = loadDB(); syncNow(true); refreshCurrentView(); toast("Data reset.");
}

/* ---------- Events (no inline handlers, so the page can run under a strict CSP) ---------- */
const ACTIONS = { go, openPost, closePostModal, attemptPublish, deletePost, saveDraft, scheduleForLater, publishNow, calShift, connectPlatform, disconnectAccount,
  syncNow: () => syncNow(false), openStatModal, closeStatModal, saveStat, deleteStat, saveNotes, exportData, resetAll, saveZernioKey, testZernio, clearZernioKey,
  pickVideo: () => $("videoFile").click() };
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if (!el) return;
  const fn = ACTIONS[el.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(el.dataset.arg);
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset && t.dataset.pick) toggleAccount(t.dataset.pick);
  else if (t.id === "importFile") importData(e);
  else if (t.id === "videoFile") onVideoChosen();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") document.querySelectorAll(".modal-bg.active").forEach(m => m.classList.remove("active"));
  if ((e.key === "Enter" || e.key === " ") && e.target.id === "drop") { e.preventDefault(); $("videoFile").click(); }
});
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav button").forEach(b => b.addEventListener("click", () => go(b.dataset.view)));
  $("caption").addEventListener("input", updateCharCount);
  $("mediaUrl").addEventListener("input", updatePreview);
  const q = new URLSearchParams(location.search);
  if (q.has("connected") || q.has("error")) {
    history.replaceState(null, "", location.pathname);
    if (q.has("error")) toast("The connection didn't finish. Try connecting again.", "err");
    else toast("Account connected. Syncing…", "ok");
  }
  updateStatus(); renderDashboard();
  if (q.has("connected") && !q.has("error")) { go("accounts"); syncNow(true); } else syncNow(true);
});
