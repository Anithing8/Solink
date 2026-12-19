// app.js — SoLink Studio UI: navigation, command palette, live previews, charts, and Zernio orchestration.

const $ = id => document.getElementById(id);

let selectedAccountIds = new Set();
let composeFile = null;
let composeObjectUrl = null;
let previewAccountId = null;
let previewFrame = "card"; // "card" | "phone"
let editingPostId = null;
let busy = false;

let calCursor = new Date();
let calFilter = "all";
let queueTab = "all";
let queueQuery = "";

/* ---------- Theme ---------- */
function applyTheme(theme) {
  setThemePref(theme);
  const btn = $("themeToggleBtn");
  if (btn) {
    btn.title = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    btn.innerHTML = theme === "dark"
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || getThemePref();
  applyTheme(cur === "dark" ? "light" : "dark");
}

/* ---------- Command Palette ---------- */
const CMD_ITEMS = [
  { label: "New Post", hint: "Compose", act: "newPost" },
  { label: "Go to Dashboard", hint: "View", act: "go", arg: "dashboard" },
  { label: "Go to Compose", hint: "View", act: "go", arg: "compose" },
  { label: "Go to Calendar", hint: "View", act: "go", arg: "calendar" },
  { label: "Go to Drafts & Queue", hint: "View", act: "go", arg: "drafts" },
  { label: "Go to Accounts", hint: "View", act: "go", arg: "accounts" },
  { label: "Go to Analytics", hint: "View", act: "go", arg: "analytics" },
  { label: "Go to Settings", hint: "View", act: "go", arg: "settings" },
  { label: "Sync Accounts from Zernio", hint: "Action", act: "syncNow" },
  { label: "Log Channel Stats", hint: "Analytics", act: "openStatModal" },
  { label: "Toggle Light / Dark Theme", hint: "Theme", act: "toggleTheme" },
  { label: "Export Workspace Backup (.json)", hint: "Data", act: "exportData" }
];

function openCmd() {
  $("cmdSearch").value = "";
  renderCmdList("");
  $("cmdModalBg").classList.add("active");
  setTimeout(() => $("cmdSearch").focus(), 20);
}
function closeCmd() { $("cmdModalBg").classList.remove("active"); }

function renderCmdList(query) {
  const q = query.trim().toLowerCase();
  const items = CMD_ITEMS.filter(c => !q || c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
  $("cmdList").innerHTML = items.length
    ? items.map(c => `
      <button type="button" class="cmd-item" data-act="runCmd" data-cmd-act="${c.act}" data-cmd-arg="${c.arg || ""}">
        <span>${escapeHtml(c.label)}</span>
        <small>${escapeHtml(c.hint)}</small>
      </button>`).join("")
    : `<div class="empty" style="margin:8px;">No matching commands.</div>`;
}

/* ---------- Navigation ---------- */
function go(view) {
  const targetView = $("view-" + view);
  if (!targetView) return;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll("[data-view]").forEach(b => b.classList.remove("active"));
  targetView.classList.add("active");
  document.querySelectorAll(`[data-view="${view}"]`).forEach(b => b.classList.add("active"));

  updateNavBadges();
  if (view === "dashboard") renderDashboard();
  if (view === "compose") renderCompose();
  if (view === "calendar") renderCalendar();
  if (view === "drafts") renderDrafts();
  if (view === "accounts") renderAccounts();
  if (view === "analytics") renderAnalytics();
  if (view === "settings") renderSettings();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function updateNavBadges() {
  const pendingCount = DB.posts.filter(p => p.status === "draft" || p.status === "scheduled").length;
  const qBadge = $("navQueueCount");
  if (qBadge) {
    qBadge.textContent = pendingCount;
    qBadge.hidden = pendingCount === 0;
  }
  const aBadge = $("navAcctCount");
  if (aBadge) {
    aBadge.textContent = DB.accounts.length;
    aBadge.hidden = DB.accounts.length === 0;
  }
}

function updateStatus() {
  const has = !!getKey();
  const statusEl = $("zStatus");
  const statusText = $("zStatusText");
  if (statusEl && statusText) {
    statusText.textContent = has ? "Zernio: connected" : "Zernio: no key";
    statusEl.className = "key-status " + (has ? "ok" : "missing");
  }
  const mob = $("zStatusMobile");
  if (mob) {
    mob.textContent = has ? "Key OK" : "No Key";
    mob.className = "status-dot-pill " + (has ? "ok" : "missing");
  }
}

/* ---------- Toasts & Formatting ---------- */
function toast(msg, kind) {
  const t = document.createElement("div");
  t.className = "toast" + (kind ? " " + kind : "");
  t.textContent = msg;
  $("toastWrap").appendChild(t);
  setTimeout(() => t.remove(), 4400);
}

function fmt(n) {
  n = +n || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return n.toString();
}
function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
function fmtRelTime(iso) {
  const diff = new Date(iso).getTime() - Date.now();
  const mins = Math.round(diff / 60000);
  if (mins < 0) return "Overdue";
  if (mins < 60) return `In ${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `In ${hrs}h`;
  return `In ${Math.round(hrs / 24)}d`;
}
function toLocalInputValue(date) {
  const d = new Date(date);
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
}
function escapeHtml(s) {
  if (!s) return "";
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const hr = new Date().getHours();
  const greet = hr < 12 ? "Good morning · Command Center" : hr < 18 ? "Good afternoon · Command Center" : "Good evening · Command Center";
  const gEl = $("dashGreeting");
  if (gEl) gEl.textContent = greet;

  const totalFollowers = DB.accounts.reduce((s, a) => s + (+a.followers || 0), 0);
  const scheduledPosts = DB.posts.filter(p => p.status === "scheduled");
  const publishedPosts = DB.posts.filter(p => p.status === "published");
  const draftPosts = DB.posts.filter(p => p.status === "draft");

  $("demoBanner").hidden = !DB.isDemo;

  const hasKey = !!getKey();
  const hasAccts = DB.accounts.length > 0 && !DB.isDemo;
  const hasPosts = DB.posts.length > 0 && !DB.isDemo;
  const onb = $("onboardingCard");
  if (!hasKey || !hasAccts) {
    onb.hidden = false;
    onb.innerHTML = `
      <div class="onboarding-head">
        <div>
          <h2>Launch your Social Command Center</h2>
          <p>Connect Zernio once to publish videos and schedule posts across YouTube, Instagram, TikTok, and X.</p>
        </div>
        ${!DB.isDemo && DB.accounts.length === 0 ? `<button class="btn secondary small" data-act="loadDemoData">Preview with sample data</button>` : ""}
      </div>
      <div class="onboarding-steps">
        <div class="onb-step ${hasKey ? "done" : ""}">
          <div class="onb-step-top"><span class="onb-num">${hasKey ? "✓" : "1"}</span><span>Add Zernio API key</span></div>
          <p>${hasKey ? "Your API key is ready in this browser." : "Create a free Zernio key and paste it in Settings."}</p>
          ${hasKey ? "" : `<div><button class="btn accent small" data-act="go" data-arg="settings">Open Settings</button></div>`}
        </div>
        <div class="onb-step ${hasAccts ? "done" : ""}">
          <div class="onb-step-top"><span class="onb-num">${hasAccts ? "✓" : "2"}</span><span>Connect social channels</span></div>
          <p>${hasAccts ? `${DB.accounts.length} channel(s) synced and active.` : "Sign in securely via Zernio OAuth on each platform."}</p>
          ${hasAccts ? "" : `<div><button class="btn secondary small" data-act="go" data-arg="accounts">Connect Accounts</button></div>`}
        </div>
        <div class="onb-step ${hasPosts ? "done" : ""}">
          <div class="onb-step-top"><span class="onb-num">${hasPosts ? "✓" : "3"}</span><span>Compose &amp; schedule</span></div>
          <p>Upload a video, tailor captions per channel, and publish or queue.</p>
          <div><button class="btn secondary small" data-act="newPost">Open Compose</button></div>
        </div>
      </div>
    `;
  } else {
    onb.hidden = true;
  }

  $("statRow").innerHTML = `
    <div class="stat">
      <div class="stat-top"><span class="label">Total followers</span><span class="stat-ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="7" r="4" stroke="currentColor" stroke-width="2"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" stroke-width="2"/></svg></span></div>
      <div class="value">${fmt(totalFollowers)}</div>
      <div class="delta">across ${DB.accounts.length} connected channel${DB.accounts.length === 1 ? "" : "s"}</div>
    </div>
    <div class="stat">
      <div class="stat-top"><span class="label">Scheduled queue</span><span class="stat-ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></div>
      <div class="value">${scheduledPosts.length}</div>
      <div class="delta">${scheduledPosts.length ? "next " + fmtRelTime(scheduledPosts.slice().sort((a, b) => new Date(a.scheduleTime) - new Date(b.scheduleTime))[0].scheduleTime).toLowerCase() : "queue is clear"}</div>
    </div>
    <div class="stat">
      <div class="stat-top"><span class="label">Published</span><span class="stat-ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></div>
      <div class="value">${publishedPosts.length}</div>
      <div class="delta">deliveries completed</div>
    </div>
    <div class="stat">
      <div class="stat-top"><span class="label">Drafts</span><span class="stat-ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></div>
      <div class="value">${draftPosts.length}</div>
      <div class="delta">ready to refine</div>
    </div>
  `;

  const upcoming = scheduledPosts.slice().sort((a, b) => new Date(a.scheduleTime) - new Date(b.scheduleTime)).slice(0, 5);
  $("upcomingCount").textContent = `${scheduledPosts.length} scheduled`;
  $("upcomingList").innerHTML = upcoming.length
    ? upcoming.map(p => postRowHTML(p, { compact: true })).join("")
    : `<div class="empty"><strong>Your queue is empty</strong>Schedule a video post to automate your drops.</div>`;

  $("dashAcctSub").textContent = DB.accounts.length ? `${DB.accounts.length} active` : "None connected";
  $("dashAccounts").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => `
      <div class="kv">
        <span style="display:flex;align-items:center;gap:10px;min-width:0;">
          <span class="connect-swatch" style="background:${a.color}">${platformSvg(a.zplatform, 13)}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            <b>${escapeHtml(a.handle)}</b> <span style="color:var(--ink-soft);">· ${escapeHtml(a.platform)}</span>
          </span>
        </span>
        <b>${fmt(a.followers || 0)}</b>
      </div>`).join("")
    : `<div class="empty"><strong>No channels linked</strong>Connect YouTube, Instagram, or TikTok in Accounts.</div>`;

  const recent = publishedPosts.slice().sort((a, b) => new Date(b.publishedAt || b.scheduleTime || 0) - new Date(a.publishedAt || a.scheduleTime || 0)).slice(0, 5);
  $("recentPosts").innerHTML = recent.length
    ? recent.map(p => postRowHTML(p)).join("")
    : `<div class="empty"><strong>No published posts yet</strong>Once you publish from Compose, delivery logs appear here.</div>`;
}

function postRowHTML(p, opts = {}) {
  const accts = p.accountIds.map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  const firstAcct = accts[0];
  const badgeColor = firstAcct ? (firstAcct.color || PLATFORM_COLORS[firstAcct.platform]) : "#6366F1";
  const badgeIcon = firstAcct ? platformSvg(firstAcct.zplatform, 18) : platformSvg("", 18);
  const tags = accts.map(a => `<span class="tag" style="background:${a.color || PLATFORM_COLORS[a.platform]}">${platformSvg(a.zplatform, 11)} ${escapeHtml(a.platform)}</span>`).join("");

  let when = "Draft";
  let extraPill = "";
  if (p.status === "scheduled") {
    when = "Scheduled · " + fmtDate(p.scheduleTime);
    extraPill = `<span class="status-pill pending">${fmtRelTime(p.scheduleTime)}</span>`;
  } else if (p.status === "published") {
    when = "Published · " + fmtDate(p.publishedAt || p.scheduleTime);
    const failed = (p.publishResults || []).some(r => !r.ok);
    extraPill = failed ? `<span class="status-pill fail">Needs attention</span>` : `<span class="status-pill ok">Sent</span>`;
  }

  const mediaPill = p.mediaUrl ? `<span class="status-pill" style="background:var(--paper-subtle);color:var(--ink-soft);">Media attached</span>` : "";

  return `
    <div class="post-row" data-act="openPost" data-arg="${p.id}">
      <div class="post-thumb-badge" style="background:${badgeColor}">${badgeIcon}</div>
      <div class="post-body">
        ${p.title ? `<div class="post-title-line">${escapeHtml(p.title)}</div>` : ""}
        <div class="cap">${escapeHtml(p.caption) || "<em style='color:var(--ink-soft)'>(no caption)</em>"}</div>
        <div class="post-meta">${tags} <span>${when}</span> ${extraPill} ${mediaPill}</div>
      </div>
      ${opts.compact ? "" : `
        <div class="post-row-actions">
          ${p.status === "draft" ? `<button class="btn ghost small" data-act="editPost" data-arg="${p.id}" title="Edit draft">Edit</button>` : ""}
        </div>`}
    </div>`;
}

/* ---------- Post Detail Modal ---------- */
function openPost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  const accts = p.accountIds.map(aid => DB.accounts.find(a => a.id === aid)).filter(Boolean);
  const resultsHtml = (p.publishResults || []).map(r => `
    <div class="kv">
      <span>${escapeHtml(r.platform || "Delivery")}</span>
      <span class="status-pill ${r.ok ? "ok" : "fail"}">${r.ok ? "Sent" : "Failed"}</span>
    </div>
    ${!r.ok && r.message ? `<div style="font-size:12px;color:var(--bad);margin:4px 0 8px;">${escapeHtml(r.message)}</div>` : ""}
  `).join("");

  $("postModalContent").innerHTML = `
    <div class="modal-head">
      <h3>${p.title ? escapeHtml(p.title) : "Post details"}</h3>
      <button class="icon-btn" data-act="closePostModal" aria-label="Close modal">✕</button>
    </div>
    <div class="field">
      <label>Status</label>
      <div style="font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <span class="status-pill ${p.status === "published" ? "ok" : p.status === "scheduled" ? "pending" : ""}" style="${p.status === "draft" ? "background:var(--paper-subtle);color:var(--ink);" : ""}">${p.status.toUpperCase()}</span>
        ${p.scheduleTime ? `<span>${fmtDate(p.scheduleTime)}</span>` : ""}
        ${p.visibility ? `<span style="color:var(--ink-soft);">· YouTube: ${escapeHtml(p.visibility)}</span>` : ""}
      </div>
    </div>
    <div class="field">
      <label>Caption</label>
      <div style="font-size:13.5px;white-space:pre-wrap;line-height:1.55;background:var(--paper);padding:12px;border-radius:10px;border:1px solid var(--line);">${escapeHtml(p.caption) || "(none)"}</div>
    </div>
    ${p.mediaUrl ? `<div class="field"><label>Media link</label><div style="font-size:12.5px;word-break:break-all;color:var(--ink-soft);">${escapeHtml(p.mediaUrl)}</div></div>` : ""}
    <div class="field">
      <label>Target channels</label>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${accts.length ? accts.map(a => `<span class="tag" style="background:${a.color || PLATFORM_COLORS[a.platform]}">${platformSvg(a.zplatform, 11)} ${escapeHtml(a.platform)} · ${escapeHtml(a.handle)}</span>`).join("") : `<span style="font-size:12.5px;color:var(--ink-soft);">No channels selected</span>`}
      </div>
    </div>
    ${resultsHtml ? `<div class="field"><label>Delivery results</label>${resultsHtml}</div>` : ""}
    <div class="modal-actions">
      ${p.status === "draft" ? `<button class="btn secondary small" data-act="editPost" data-arg="${p.id}">Edit in Compose</button>` : ""}
      <button class="btn secondary small" data-act="duplicatePost" data-arg="${p.id}">Duplicate</button>
      ${p.status === "draft" ? `<button class="btn accent small" data-act="attemptPublish" data-arg="${p.id}">Publish now</button>` : ""}
      ${p.status !== "published" ? `<button class="btn danger small" data-act="deletePost" data-arg="${p.id}">Delete</button>` : ""}
      <button class="btn ghost small" data-act="closePostModal">Close</button>
    </div>
  `;
  $("postModalBg").classList.add("active");
}
function closePostModal() { $("postModalBg").classList.remove("active"); }

/* ---------- Compose Studio ---------- */
function revokeLocalPreview() {
  if (composeObjectUrl) {
    URL.revokeObjectURL(composeObjectUrl);
    composeObjectUrl = null;
  }
}

function resetComposeState() {
  editingPostId = null;
  selectedAccountIds = new Set();
  composeFile = null;
  previewAccountId = null;
  revokeLocalPreview();
}

function newPost() {
  resetComposeState();
  go("compose");
}

function clearCompose() {
  resetComposeState();
  renderCompose();
}

function cancelEdit() {
  resetComposeState();
  go("drafts");
}

function editPost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  closePostModal();
  resetComposeState();
  editingPostId = p.id;
  go("compose");
  selectedAccountIds = new Set(p.accountIds.filter(aid => DB.accounts.some(a => a.id === aid)));
  $("postTitle").value = p.title || "";
  $("visibility").value = p.visibility || "public";
  $("caption").value = p.caption || "";
  $("mediaUrl").value = p.mediaUrl || "";
  $("scheduleTime").value = p.scheduleTime ? toLocalInputValue(p.scheduleTime) : "";
  syncAccountPickerDom();
  updateComposeMeta();
}

function duplicatePost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  closePostModal();
  resetComposeState();
  go("compose");
  selectedAccountIds = new Set(p.accountIds.filter(aid => DB.accounts.some(a => a.id === aid)));
  $("postTitle").value = p.title || "";
  $("visibility").value = p.visibility || "public";
  $("caption").value = p.caption || "";
  $("mediaUrl").value = p.mediaUrl || "";
  syncAccountPickerDom();
  updateComposeMeta();
  toast("Post duplicated into Compose.");
}

function composeForAccount(id) {
  resetComposeState();
  go("compose");
  if (DB.accounts.some(a => a.id === id)) {
    selectedAccountIds.add(id);
    syncAccountPickerDom();
    updateComposeMeta();
  }
}

function composeOnDate(isoDate) {
  closeDayModal();
  resetComposeState();
  go("compose");
  $("scheduleTime").value = `${isoDate}T10:00`;
  updatePreview();
}

function setPreviewFrame(frame) {
  previewFrame = frame;
  document.querySelectorAll("#previewFrameGroup .seg-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.arg === frame);
  });
  updatePreview();
}

function renderCompose() {
  const isEditing = !!editingPostId;
  $("composeHeading").textContent = isEditing ? "Edit draft" : "Compose";
  $("cancelEditBtn").hidden = !isEditing;
  $("saveDraftLabel").textContent = isEditing ? "Update draft" : "Save draft";

  $("composeSelectTools").hidden = DB.accounts.length === 0;
  $("composeAccounts").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => `
      <label class="platform-pick ${selectedAccountIds.has(a.id) ? "checked" : ""}" id="pick-${a.id}">
        <input type="checkbox" data-pick="${a.id}" ${selectedAccountIds.has(a.id) ? "checked" : ""}>
        <span class="plat-ico" style="color:${a.color}">${platformSvg(a.zplatform, 15)}</span>
        <span>${escapeHtml(a.platform)} · ${escapeHtml(a.handle)}</span>
      </label>`).join("")
    : `<div class="empty">No channels connected yet. <a href="#" data-act="go" data-arg="accounts" style="color:var(--accent);font-weight:600;">Connect an account</a> first.</div>`;

  $("snippetBar").innerHTML = (DB.snippets || []).length
    ? `<span style="font-size:11.5px;color:var(--ink-soft);">Insert:</span>` +
      DB.snippets.map(sn => `<button type="button" class="chip-btn" data-act="insertSnippet" data-arg="${sn.id}">+ ${escapeHtml(sn.label)}</button>`).join("")
    : "";

  if (!isEditing && !composeFile && !$("caption").value && !$("mediaUrl").value && !$("postTitle").value) {
    ["caption", "mediaUrl", "scheduleTime", "postTitle"].forEach(i => { $(i).value = ""; });
  }
  syncFileDropUI();
  $("uploadProgressWrap").hidden = true;
  updateComposeMeta();
}

function syncAccountPickerDom() {
  DB.accounts.forEach(a => {
    const el = $("pick-" + a.id);
    if (!el) return;
    const on = selectedAccountIds.has(a.id);
    el.classList.toggle("checked", on);
    const cb = el.querySelector("input");
    if (cb) cb.checked = on;
  });
}

function selectAllAccounts() {
  DB.accounts.forEach(a => selectedAccountIds.add(a.id));
  syncAccountPickerDom();
  updateComposeMeta();
}

function clearAllAccounts() {
  selectedAccountIds.clear();
  syncAccountPickerDom();
  updateComposeMeta();
}

function toggleAccount(id) {
  if (selectedAccountIds.has(id)) selectedAccountIds.delete(id);
  else selectedAccountIds.add(id);
  syncAccountPickerDom();
  updateComposeMeta();
}

function syncFileDropUI() {
  const f = composeFile;
  $("drop").classList.toggle("has", !!f);
  $("chosenFileBar").hidden = !f;
  if (f) {
    $("dropText").textContent = "Video ready to upload";
    $("dropSub").textContent = f.name;
    $("chosenFileInfo").textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`;
  } else {
    $("dropText").textContent = "Drop a video here or click to browse";
    $("dropSub").textContent = "MP4, MOV, WebM up to 4 GB · Uploaded directly via Zernio presigned URL";
  }
}

function handlePickedVideoFile(f) {
  if (!f) return;
  if (f.size > 4 * 1024 * 1024 * 1024) {
    toast("That video exceeds the 4 GB limit.", "err");
    $("videoFile").value = "";
    return;
  }
  composeFile = f;
  revokeLocalPreview();
  composeObjectUrl = URL.createObjectURL(f);
  if (!$("postTitle").value) {
    $("postTitle").value = f.name.replace(/\.[^.]+$/, "").slice(0, 100);
  }
  syncFileDropUI();
  updatePreview();
}

function onVideoChosen() {
  const f = $("videoFile").files[0] || null;
  handlePickedVideoFile(f);
}

function removeVideo() {
  composeFile = null;
  $("videoFile").value = "";
  revokeLocalPreview();
  syncFileDropUI();
  updatePreview();
}

function insertSnippet(id) {
  const sn = (DB.snippets || []).find(s => s.id === id);
  if (!sn) return;
  const ta = $("caption");
  const start = ta.selectionStart || ta.value.length;
  const end = ta.selectionEnd || ta.value.length;
  ta.value = ta.value.slice(0, start) + sn.text + ta.value.slice(end);
  ta.focus();
  updateComposeMeta();
}

function presetTime(kind) {
  const input = $("scheduleTime");
  if (kind === "clear") { input.value = ""; updatePreview(); return; }
  const d = new Date();
  if (kind === "1h") {
    d.setHours(d.getHours() + 1, 0, 0, 0);
  } else if (kind === "tomorrow9") {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
  } else if (kind === "nextmon") {
    const day = d.getDay();
    const diff = (8 - day) % 7 || 7;
    d.setDate(d.getDate() + diff);
    d.setHours(10, 0, 0, 0);
  }
  input.value = toLocalInputValue(d);
  updatePreview();
}

function updateComposeMeta() {
  const cap = $("caption").value;
  const len = cap.length;
  const hashtags = (cap.match(/#[\w\u00C0-\u024F]+/g) || []).length;
  $("hashtagCount").textContent = `${hashtags} hashtag${hashtags === 1 ? "" : "s"}`;

  const picked = [...selectedAccountIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  const ytSelected = picked.some(a => a.zplatform === "youtube");
  $("ytTitleReq").classList.toggle("active", ytSelected);
  $("ytTitleReq").textContent = ytSelected ? "Required for YouTube" : "YouTube";

  let minLimit = Infinity;
  let tightestPlat = "";
  const warnings = [];
  picked.forEach(a => {
    const limit = PLATFORM_LIMITS[a.platform];
    if (limit && limit < minLimit) { minLimit = limit; tightestPlat = a.platform; }
    if (limit && len > limit) {
      warnings.push(`<span class="warn">Over ${escapeHtml(a.platform)}'s ${limit}-char limit by ${len - limit} characters.</span>`);
    }
  });

  if (minLimit < Infinity) {
    const pct = Math.min(100, Math.round((len / minLimit) * 100));
    $("charcount").textContent = `${len} / ${minLimit} (${tightestPlat})`;
    $("charcount").classList.toggle("over", len > minLimit);
    const fill = $("charMeterFill");
    fill.style.width = pct + "%";
    fill.className = "char-meter-fill" + (len > minLimit ? " over" : pct > 80 ? " warn" : "");
  } else {
    $("charcount").textContent = `${len} characters`;
    $("charcount").classList.remove("over");
    $("charMeterFill").style.width = Math.min(100, Math.round((len / 2200) * 100)) + "%";
    $("charMeterFill").className = "char-meter-fill";
  }

  $("limitWarnings").innerHTML = warnings.join("");
  updatePreview();
}

function setPreviewAccount(id) {
  previewAccountId = id;
  updatePreview();
}

function updatePreview() {
  const cap = $("caption").value;
  const title = $("postTitle").value.trim();
  const mediaUrl = $("mediaUrl").value.trim();
  const sched = $("scheduleTime").value;
  const picked = [...selectedAccountIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);

  const tabsEl = $("previewTabs");
  if (picked.length > 0) {
    if (!previewAccountId || !picked.some(a => a.id === previewAccountId)) {
      previewAccountId = picked[0].id;
    }
    tabsEl.innerHTML = picked.map(a => `
      <button type="button" class="preview-tab ${a.id === previewAccountId ? "active" : ""}" data-act="setPreviewAccount" data-arg="${a.id}">
        ${escapeHtml(a.platform)}
      </button>`).join("");
  } else {
    previewAccountId = null;
    tabsEl.innerHTML = "";
  }

  const box = $("composePreview");
  if (!cap && !title && !composeFile && !mediaUrl && picked.length === 0) {
    box.innerHTML = `<div class="empty"><strong>Live preview</strong>Select a channel and type a caption or attach a video to preview how your post will appear.</div>`;
    return;
  }

  const activeAcct = picked.find(a => a.id === previewAccountId) || {
    platform: "Social Channel",
    zplatform: "youtube",
    handle: "@yourhandle",
    color: "#6366F1"
  };
  const initials = (activeAcct.handle || activeAcct.platform).replace("@", "").slice(0, 2).toUpperCase();

  let mediaHtml = "";
  if (composeObjectUrl) {
    mediaHtml = `<div class="mockup-media"><video src="${composeObjectUrl}" controls playsinline muted></video></div>`;
  } else if (/^https:\/\/[^\s]+$/i.test(mediaUrl)) {
    if (/\.(png|jpe?g|gif|webp)(\?|$)/i.test(mediaUrl)) {
      mediaHtml = `<div class="mockup-media"><img src="${escapeHtml(mediaUrl)}" alt="Post media preview"></div>`;
    } else if (/\.(mp4|mov|m4v|webm)(\?|$)/i.test(mediaUrl)) {
      mediaHtml = `<div class="mockup-media"><video src="${escapeHtml(mediaUrl)}" controls playsinline muted></video></div>`;
    } else {
      mediaHtml = `<div class="mockup-media"><div class="mockup-media-placeholder">Remote media linked:<br><span style="color:#fff;">${escapeHtml(mediaUrl)}</span></div></div>`;
    }
  }

  const isYt = activeAcct.zplatform === "youtube";
  const cardHtml = `
    <div class="mockup-card">
      <div class="mockup-head">
        <div class="mockup-avatar" style="background:${activeAcct.color}">${escapeHtml(initials)}</div>
        <div style="flex:1;min-width:0;">
          <div class="mockup-author">${escapeHtml(activeAcct.handle)}</div>
          <div class="mockup-sub">${escapeHtml(activeAcct.platform)} · ${sched ? "Scheduled " + fmtDate(sched) : "Publishing immediately"}</div>
        </div>
        <span style="color:${activeAcct.color}">${platformSvg(activeAcct.zplatform, 18)}</span>
      </div>
      ${mediaHtml}
      <div class="mockup-body">
        ${(isYt || title) && title ? `<div class="mockup-title">${escapeHtml(title)}</div>` : ""}
        <div class="mockup-caption">${escapeHtml(cap) || "<em style='color:var(--ink-soft)'>Caption preview appears here…</em>"}</div>
      </div>
      <div class="mockup-social-bar">
        <span>♡ Like</span>
        <span>💬 Comment</span>
        <span>↗ Share</span>
      </div>
      <div class="mockup-foot">
        <span>${isYt ? "Visibility: " + escapeHtml($("visibility").value) : "Standard feed post"}</span>
        <span>${picked.length} channel${picked.length === 1 ? "" : "s"}</span>
      </div>
    </div>
  `;

  box.innerHTML = previewFrame === "phone"
    ? `<div class="mockup-frame-phone">${cardHtml}</div>`
    : cardHtml;
}

function buildPost(status) {
  const mediaUrl = $("mediaUrl").value.trim();
  const scheduleTime = $("scheduleTime").value;
  if (mediaUrl && !/^https:\/\/[^\s]+$/i.test(mediaUrl)) {
    toast("Media URL must start with https://", "err");
    return null;
  }
  if (status !== "draft" && !selectedAccountIds.size) {
    toast("Pick at least one channel to post to.", "err");
    return null;
  }
  const picked = [...selectedAccountIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  if (status !== "draft" && picked.some(a => a.id.startsWith("demo_"))) {
    toast("Sample channels cannot publish. Clear sample data and connect a real Zernio account.", "err");
    return null;
  }
  const hasMedia = !!(composeFile || mediaUrl);
  if (status !== "draft") {
    if (picked.some(a => a.zplatform === "youtube") && !hasMedia) {
      toast("YouTube requires a video file or https:// video URL.", "err");
      return null;
    }
    if (picked.some(a => a.zplatform === "youtube") && !$("postTitle").value.trim()) {
      toast("Add a video title — YouTube requires one.", "err");
      return null;
    }
    if (picked.some(a => ["instagram", "tiktok"].includes(a.zplatform)) && !hasMedia) {
      toast("Instagram and TikTok require a video or image.", "err");
      return null;
    }
    if (!hasMedia && !$("caption").value.trim()) {
      toast("Write a caption or attach media first.", "err");
      return null;
    }
  }

  return {
    id: editingPostId || cuid(),
    caption: $("caption").value.trim(),
    title: $("postTitle").value.trim().slice(0, 100),
    visibility: $("visibility").value,
    mediaUrl,
    accountIds: [...selectedAccountIds],
    scheduleTime: scheduleTime || null,
    status,
    zid: "",
    createdAt: new Date().toISOString(),
    publishedAt: null,
    publishResults: []
  };
}

function setBusy(on, label) {
  busy = on;
  document.querySelectorAll("#view-compose .btn").forEach(b => { b.disabled = on; });
  const wrap = $("uploadProgressWrap");
  wrap.hidden = !on;
  $("uploadBar").value = 0;
  $("uploadProgressPct").textContent = "0%";
  $("uploadProgressLabel").textContent = label || "Sending to Zernio…";
}

async function deliver(p, file) {
  const accts = p.accountIds.map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  if (!accts.length) throw new ZError("None of the selected channels are connected anymore.", "gone");
  let mediaUrl = p.mediaUrl;
  if (file) {
    setBusy(true, "Uploading video to Zernio…");
    mediaUrl = await zUploadVideo(file, pct => {
      $("uploadBar").value = pct;
      $("uploadProgressPct").textContent = pct + "%";
    });
    $("uploadProgressLabel").textContent = "Publishing via Zernio…";
  }
  const body = {
    content: p.caption,
    title: p.title || undefined,
    visibility: p.visibility,
    platforms: accts.map(a => ({ platform: a.zplatform, accountId: a.zid })),
    profileId: accts[0].profileId || undefined
  };
  if (mediaUrl) {
    body.mediaItems = [{
      type: file || /\.(mp4|mov|m4v|webm)(\?|$)/i.test(mediaUrl) ? "video" : "image",
      url: mediaUrl
    }];
  }
  if (p.scheduleTime) {
    body.scheduledFor = new Date(p.scheduleTime).toISOString();
    body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } else {
    body.publishNow = true;
  }
  const data = await zCreatePost(body);
  p.zid = String((data.post && (data.post._id || data.post.id)) || data._id || data.id || "").slice(0, 80);
  p.publishResults = accts.map(a => ({
    accountId: a.id,
    platform: a.platform,
    ok: true,
    message: p.scheduleTime ? "Scheduled at Zernio" : "Sent to Zernio"
  }));
}

function upsertPost(p) {
  const idx = DB.posts.findIndex(x => x.id === p.id);
  if (idx >= 0) DB.posts[idx] = p;
  else DB.posts.push(p);
}

async function submitPost(status) {
  if (busy) return;
  const p = buildPost(status);
  if (!p) return;
  if (status === "scheduled") {
    if (!p.scheduleTime) return toast("Pick a schedule time first, or click Publish now.", "err");
    if (new Date(p.scheduleTime).getTime() < Date.now() + 60000) return toast("Pick a time at least a minute from now.", "err");
  }
  setBusy(true, composeFile ? "Preparing upload…" : "Sending to Zernio…");
  try {
    await deliver(p, composeFile);
    p.status = status;
    if (status === "published") p.publishedAt = new Date().toISOString();
    upsertPost(p);
    persist();
    setBusy(false);
    resetComposeState();
    toast(status === "scheduled" ? "Scheduled! Zernio will publish even if you close this tab." : "Sent! Your post is going out now.", "ok");
    go("dashboard");
  } catch (e) {
    p.status = "draft";
    p.publishResults = [{ accountId: "", platform: "", ok: false, message: e.message }];
    upsertPost(p);
    persist();
    setBusy(false);
    toast(e.message + " Saved as a draft.", "err");
  }
}

const publishNow = () => submitPost("published");
const scheduleForLater = () => submitPost("scheduled");

function saveDraft() {
  const p = buildPost("draft");
  if (!p) return;
  const wasEditing = !!editingPostId;
  upsertPost(p);
  persist();
  const hadFile = !!composeFile;
  resetComposeState();
  toast(
    hadFile
      ? "Draft saved. Local video files aren't stored in browser storage, so re-attach when ready."
      : wasEditing ? "Draft updated." : "Draft saved.",
    "ok"
  );
  go("drafts");
}

async function attemptPublish(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p || busy) return;
  if (!p.accountIds.length) return toast("Edit this draft to select at least one channel.", "err");
  if (p.accountIds.some(i => i.startsWith("demo_"))) return toast("Sample drafts cannot be published. Connect real channels first.", "err");
  if (p.accountIds.some(i => { const a = DB.accounts.find(x => x.id === i); return a && a.zplatform === "youtube"; }) && !p.mediaUrl) {
    return toast("YouTube requires a video. Edit in Compose to attach a file.", "err");
  }
  busy = true;
  toast("Publishing to Zernio…");
  try {
    p.scheduleTime = null;
    await deliver(p, null);
    p.status = "published";
    p.publishedAt = new Date().toISOString();
    persist();
    toast("Published!", "ok");
  } catch (e) {
    p.publishResults = [{ accountId: "", platform: "", ok: false, message: e.message }];
    persist();
    toast(e.message, "err");
  }
  busy = false;
  openPost(id);
  refreshBackground();
}

async function deletePost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  if (p.status === "scheduled" && p.zid) {
    try { await zDeletePost(p.zid); }
    catch (e) { toast("Couldn't cancel at Zernio: " + e.message, "err"); return; }
  }
  DB.posts = DB.posts.filter(x => x.id !== id);
  persist();
  closePostModal();
  updateNavBadges();
  refreshCurrentView();
  toast("Post deleted.");
}

/* ---------- Calendar ---------- */
function calShift(dir) {
  const d = Number(dir);
  if (d === 0) calCursor = new Date();
  else calCursor.setMonth(calCursor.getMonth() + d);
  renderCalendar();
}

function setCalFilter(filter) {
  calFilter = filter;
  document.querySelectorAll("#calFilterGroup .seg-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.arg === filter);
  });
  renderCalendar();
}

function renderCalendar() {
  const y = calCursor.getFullYear(), m = calCursor.getMonth();
  $("calMonthLabel").textContent = calCursor.toLocaleString(undefined, { month: "long", year: "numeric" });
  const firstDay = new Date(y, m, 1);
  const startOffset = firstDay.getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const daysInPrevMonth = new Date(y, m, 0).getDate();
  const today = new Date();

  const cells = [];
  for (let i = startOffset - 1; i >= 0; i--) {
    cells.push({ day: daysInPrevMonth - i, other: true, dateObj: new Date(y, m - 1, daysInPrevMonth - i) });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, other: false, dateObj: new Date(y, m, d) });
  }
  while (cells.length % 7 !== 0) {
    const nextD = cells.length - (startOffset + daysInMonth) + 1;
    cells.push({ day: nextD, other: true, dateObj: new Date(y, m + 1, nextD) });
  }

  const dows = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let html = dows.map(d => `<div class="cal-dow">${d}</div>`).join("");

  html += cells.map(c => {
    const isToday = c.dateObj.toDateString() === today.toDateString();
    const isoDate = `${c.dateObj.getFullYear()}-${String(c.dateObj.getMonth() + 1).padStart(2, "0")}-${String(c.dateObj.getDate()).padStart(2, "0")}`;
    const dayPosts = DB.posts.filter(p => {
      if (calFilter !== "all" && p.status !== calFilter) return false;
      const dt = p.scheduleTime || p.publishedAt;
      return dt && new Date(dt).toDateString() === c.dateObj.toDateString();
    });

    const postsHtml = dayPosts.slice(0, 3).map(p => {
      const a = DB.accounts.find(x => x.id === p.accountIds[0]);
      const color = a ? (a.color || PLATFORM_COLORS[a.platform]) : "#6366F1";
      const timeStr = new Date(p.scheduleTime || p.publishedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      return `<div class="cal-post" style="background:${color}" data-act="openPost" data-arg="${p.id}" title="${escapeHtml(p.title || p.caption)}">${timeStr} ${escapeHtml(p.title || p.caption) || "(post)"}</div>`;
    }).join("");
    const more = dayPosts.length > 3 ? `<div style="font-size:10.5px;color:var(--ink-soft);font-weight:600;">+${dayPosts.length - 3} more</div>` : "";
    return `
      <div class="cal-cell ${c.other ? "other-month" : ""} ${isToday ? "today" : ""}" data-act="openDayModal" data-arg="${isoDate}">
        <div class="cal-cell-top">
          <span class="datenum">${c.day}</span>
          <span class="cal-add-hint">+</span>
        </div>
        ${postsHtml}${more}
      </div>`;
  }).join("");

  $("calGrid").innerHTML = html;
}

function openDayModal(isoDate) {
  const parts = isoDate.split("-").map(Number);
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const dayPosts = DB.posts.filter(p => {
    const dt = p.scheduleTime || p.publishedAt;
    return dt && new Date(dt).toDateString() === target.toDateString();
  });
  $("dayModalContent").innerHTML = `
    <div class="modal-head">
      <h3>${target.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
      <button class="icon-btn" data-act="closeDayModal" aria-label="Close modal">✕</button>
    </div>
    ${dayPosts.length ? dayPosts.map(p => postRowHTML(p)).join("") : `<div class="empty">No posts scheduled on this day yet.</div>`}
    <div class="modal-actions">
      <button class="btn ghost small" data-act="closeDayModal">Close</button>
      <button class="btn accent small" data-act="composeOnDate" data-arg="${isoDate}">+ Schedule post for this day</button>
    </div>
  `;
  $("dayModalBg").classList.add("active");
}
function closeDayModal() { $("dayModalBg").classList.remove("active"); }

/* ---------- Drafts & Queue ---------- */
function setQueueTab(tab) {
  queueTab = tab;
  document.querySelectorAll("#queueTabGroup .seg-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.arg === tab);
  });
  renderDrafts();
}

function renderDrafts() {
  const q = queueQuery.trim().toLowerCase();
  const matches = p => {
    if (!q) return true;
    const platNames = p.accountIds.map(id => {
      const a = DB.accounts.find(x => x.id === id);
      return a ? `${a.platform} ${a.handle}` : "";
    }).join(" ").toLowerCase();
    return (p.caption || "").toLowerCase().includes(q) || (p.title || "").toLowerCase().includes(q) || platNames.includes(q);
  };

  const drafts = DB.posts.filter(p => p.status === "draft" && matches(p)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const scheduled = DB.posts.filter(p => p.status === "scheduled" && matches(p)).sort((a, b) => new Date(a.scheduleTime) - new Date(b.scheduleTime));
  const published = DB.posts.filter(p => p.status === "published" && matches(p)).sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));

  $("secDrafts").hidden = queueTab !== "all" && queueTab !== "draft";
  $("secScheduled").hidden = queueTab !== "all" && queueTab !== "scheduled";
  $("secPublished").hidden = queueTab !== "all" && queueTab !== "published";

  $("draftsCount").textContent = `${drafts.length} item${drafts.length === 1 ? "" : "s"}`;
  $("scheduledCount").textContent = `${scheduled.length} item${scheduled.length === 1 ? "" : "s"}`;
  $("publishedCount").textContent = `${published.length} item${published.length === 1 ? "" : "s"}`;

  $("draftsList").innerHTML = drafts.length ? drafts.map(p => postRowHTML(p)).join("") : `<div class="empty">No matching drafts.</div>`;
  $("scheduledList").innerHTML = scheduled.length ? scheduled.map(p => postRowHTML(p)).join("") : `<div class="empty">Nothing scheduled.</div>`;
  $("publishedList").innerHTML = published.length ? published.map(p => postRowHTML(p)).join("") : `<div class="empty">Nothing published yet.</div>`;
}

/* ---------- Accounts ---------- */
async function syncNow(silent) {
  if (!getKey()) {
    if (!silent) toast("Add your Zernio API key in Settings first.", "err");
    return;
  }
  try {
    const n = await syncAccounts();
    updateNavBadges();
    if (!silent) toast(n ? `${n} channel${n === 1 ? "" : "s"} synced.` : "No channels connected yet. Connect a platform below.", n ? "ok" : "");
  } catch (e) {
    if (!silent) toast(e.message, "err");
  }
  refreshCurrentView();
}

function renderAccounts() {
  $("connectGrid").innerHTML = CONNECTABLE.map(p => {
    const label = PLATFORM_LABELS[p];
    const color = PLATFORM_COLORS[label];
    return `
      <button class="connect-btn" data-act="connectPlatform" data-arg="${p}">
        <span class="connect-swatch" style="background:${color}">${platformSvg(p, 14)}</span>
        <span>Connect ${label}</span>
      </button>`;
  }).join("");

  $("acctTotalSub").textContent = `${DB.accounts.length} channel${DB.accounts.length === 1 ? "" : "s"}`;
  $("acctGrid").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => {
      const initials = (a.handle || a.platform).replace("@", "").slice(0, 2).toUpperCase();
      const postsCount = DB.posts.filter(p => p.accountIds.includes(a.id)).length;
      return `
        <div class="acct-card">
          <div class="acct-card-strip" style="background:${a.color}"></div>
          <div class="top">
            <div class="acct-avatar" style="background:${a.color}">${escapeHtml(initials)}</div>
            <div style="flex:1;min-width:0;">
              <div class="handle" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(a.handle)}</div>
              <div class="plat">${escapeHtml(a.platform)}</div>
            </div>
            <span style="color:${a.color}">${platformSvg(a.zplatform, 18)}</span>
          </div>
          <div class="acct-stats">
            <div><b>${fmt(a.followers)}</b>followers</div>
            <div><b>${postsCount}</b>posts</div>
          </div>
          <div class="row-actions">
            <button class="btn secondary small" data-act="composeForAccount" data-arg="${a.id}">+ Post</button>
            <button class="btn danger small" data-act="disconnectAccount" data-arg="${a.id}">Disconnect</button>
          </div>
        </div>`;
    }).join("")
    : `<div class="empty" style="grid-column:1 / -1;"><strong>No connected channels</strong>Add your Zernio key in Settings, then click any platform button above to connect.</div>`;
}

async function connectPlatform(p) {
  if (!CONNECTABLE.includes(p)) return;
  if (!getKey()) {
    toast("Add your Zernio API key in Settings first.", "err");
    go("settings");
    return;
  }
  toast("Opening " + PLATFORM_LABELS[p] + " OAuth sign-in…");
  try {
    location.assign(await zConnectUrl(p));
  } catch (e) {
    toast(e.message, "err");
  }
}

async function disconnectAccount(id) {
  const a = DB.accounts.find(x => x.id === id);
  if (!a) return;
  if (a.id.startsWith("demo_")) {
    DB.accounts = DB.accounts.filter(x => x.id !== id);
    persist(); updateNavBadges(); renderAccounts(); toast("Sample channel removed.");
    return;
  }
  if (!confirm(`Disconnect ${a.handle} from Zernio? Scheduled posts for this channel will not go out.`)) return;
  try {
    await zDisconnect(a.zid);
    DB.accounts = DB.accounts.filter(x => x.id !== id);
    persist();
    updateNavBadges();
    renderAccounts();
    toast("Account disconnected.", "ok");
  } catch (e) {
    toast(e.message, "err");
  }
}

/* ---------- Analytics ---------- */
function renderAnalytics() {
  const totalFollowers = DB.accounts.reduce((s, a) => s + (+a.followers || 0), 0);
  const totalViews = DB.stats.reduce((s, t) => s + (+t.views || 0), 0);
  const avgEng = DB.stats.length
    ? (DB.stats.reduce((s, t) => s + (+t.engagement || 0), 0) / DB.stats.length).toFixed(1)
    : "0.0";
  const topAcct = DB.accounts.slice().sort((a, b) => (+b.followers || 0) - (+a.followers || 0))[0];

  $("analyticsKpiRow").innerHTML = `
    <div class="stat"><div class="stat-top"><span class="label">Total audience</span></div><div class="value">${fmt(totalFollowers)}</div><div class="delta">combined followers</div></div>
    <div class="stat"><div class="stat-top"><span class="label">Logged views</span></div><div class="value">${fmt(totalViews)}</div><div class="delta">${DB.stats.length} snapshot${DB.stats.length === 1 ? "" : "s"}</div></div>
    <div class="stat"><div class="stat-top"><span class="label">Avg engagement</span></div><div class="value">${avgEng}%</div><div class="delta">across logged entries</div></div>
    <div class="stat"><div class="stat-top"><span class="label">Top channel</span></div><div class="value" style="font-size:22px;">${topAcct ? escapeHtml(topAcct.platform) : "—"}</div><div class="delta">${topAcct ? escapeHtml(topAcct.handle) : "no channels"}</div></div>
  `;

  const maxF = Math.max(1, ...DB.accounts.map(a => +a.followers || 0));
  $("followerChart").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => {
      const h = Math.max(10, Math.round(((+a.followers || 0) / maxF) * 150));
      const color = a.color || PLATFORM_COLORS[a.platform] || "#6366F1";
      return `
        <div class="bar-col">
          <div class="bar-val">${fmt(a.followers || 0)}</div>
          <div class="bar" style="height:${h}px;background:${color};"></div>
          <div class="bar-label">${escapeHtml(a.platform)}</div>
        </div>`;
    }).join("")
    : `<div class="empty" style="width:100%;">Connect channels or log stats to visualize follower distribution.</div>`;

  const filterSel = $("trendAcctFilter");
  const prevFilter = filterSel.value || "all";
  filterSel.innerHTML = `<option value="all">All channels</option>` +
    DB.accounts.map(a => `<option value="${a.id}">${escapeHtml(a.platform)} · ${escapeHtml(a.handle)}</option>`).join("");
  if ([...filterSel.options].some(o => o.value === prevFilter)) filterSel.value = prevFilter;

  renderTrendChart(filterSel.value);

  const tbody = document.querySelector("#statTable tbody");
  const rows = [...DB.stats].sort((a, b) => new Date(b.date) - new Date(a.date));
  $("statHistorySub").textContent = `${rows.length} entr${rows.length === 1 ? "y" : "ies"}`;
  tbody.innerHTML = rows.length
    ? rows.map(s => {
      const a = DB.accounts.find(x => x.id === s.accountId);
      return `
        <tr>
          <td>${escapeHtml(s.date)}</td>
          <td>${a ? `<span class="tag" style="background:${a.color}">${escapeHtml(a.platform)}</span> ${escapeHtml(a.handle)}` : "(removed)"}</td>
          <td><b>${fmt(s.followers)}</b></td>
          <td>${fmt(s.views)}</td>
          <td>${s.engagement}%</td>
          <td style="text-align:right;"><button class="btn danger small" data-act="deleteStat" data-arg="${s.id}">Delete</button></td>
        </tr>`;
    }).join("")
    : `<tr><td colspan="6" style="color:var(--ink-soft);text-align:center;padding:24px;">No stat snapshots logged yet. Click "+ Log stats" to start tracking.</td></tr>`;
}

function renderTrendChart(accountFilter) {
  const wrap = $("trendChart");
  const filtered = DB.stats
    .filter(s => accountFilter === "all" || s.accountId === accountFilter)
    .slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (filtered.length < 2) {
    wrap.innerHTML = `<div class="empty" style="width:100%;">Log at least 2 dated snapshots ${accountFilter === "all" ? "" : "for this channel "}to view a growth trend line.</div>`;
    return;
  }

  const byDate = new Map();
  filtered.forEach(s => {
    const prev = byDate.get(s.date) || 0;
    byDate.set(s.date, accountFilter === "all" ? prev + s.followers : s.followers);
  });
  const pts = [...byDate.entries()].map(([date, val]) => ({ date, val }));
  if (pts.length < 2) {
    wrap.innerHTML = `<div class="empty" style="width:100%;">Log snapshots across 2 or more distinct dates to draw the curve.</div>`;
    return;
  }

  const w = 480, h = 190, padL = 42, padR = 16, padT = 16, padB = 28;
  const minV = Math.min(...pts.map(p => p.val));
  const maxV = Math.max(...pts.map(p => p.val));
  const span = Math.max(1, maxV - minV);

  const coords = pts.map((p, idx) => {
    const x = padL + (idx / (pts.length - 1)) * (w - padL - padR);
    const y = padT + (1 - (p.val - minV) / span) * (h - padT - padB);
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${h - padB} L${coords[0].x.toFixed(1)},${h - padB} Z`;

  const acct = DB.accounts.find(a => a.id === accountFilter);
  const stroke = acct ? acct.color : "var(--accent)";

  wrap.innerHTML = `
    <svg class="trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Followers growth chart">
      <defs>
        <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT}" x2="${w - padR}" y2="${padT}" stroke="var(--line)" stroke-dasharray="3 3"/>
      <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="var(--line)"/>
      <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" fill="var(--ink-soft)">${fmt(maxV)}</text>
      <text x="${padL - 6}" y="${h - padB}" text-anchor="end" font-size="10" fill="var(--ink-soft)">${fmt(minV)}</text>
      <path d="${areaPath}" fill="url(#trendGrad)"/>
      <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${coords.map(c => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="var(--paper-raised)" stroke="${stroke}" stroke-width="2.2"><title>${escapeHtml(c.date)}: ${fmt(c.val)}</title></circle>`).join("")}
      <text x="${coords[0].x.toFixed(1)}" y="${h - 8}" text-anchor="start" font-size="10" fill="var(--ink-soft)">${escapeHtml(coords[0].date.slice(5))}</text>
      <text x="${coords[coords.length - 1].x.toFixed(1)}" y="${h - 8}" text-anchor="end" font-size="10" fill="var(--ink-soft)">${escapeHtml(coords[coords.length - 1].date.slice(5))}</text>
    </svg>
  `;
}

function openStatModal() {
  if (!DB.accounts.length) {
    toast("Connect or load an account first before logging stats.", "err");
    return;
  }
  $("statAccount").innerHTML = DB.accounts.map(a => `<option value="${a.id}">${escapeHtml(a.platform)} · ${escapeHtml(a.handle)}</option>`).join("");
  $("statDate").value = new Date().toISOString().slice(0, 10);
  $("statFollowers").value = "";
  $("statViews").value = "";
  $("statEngagement").value = "";
  $("statModalBg").classList.add("active");
}
function closeStatModal() { $("statModalBg").classList.remove("active"); }

function saveStat() {
  const accountId = $("statAccount").value;
  if (!accountId) return toast("Select an account.", "err");
  const entry = {
    id: cuid(),
    accountId,
    date: $("statDate").value || new Date().toISOString().slice(0, 10),
    followers: Math.max(0, +$("statFollowers").value || 0),
    views: Math.max(0, +$("statViews").value || 0),
    engagement: Math.max(0, +$("statEngagement").value || 0)
  };
  DB.stats.push(entry);
  const a = DB.accounts.find(x => x.id === accountId);
  if (a && entry.followers > 0) a.followers = entry.followers;
  persist();
  closeStatModal();
  renderAnalytics();
  toast("Stats snapshot logged.", "ok");
}

function deleteStat(id) {
  DB.stats = DB.stats.filter(s => s.id !== id);
  persist();
  renderAnalytics();
  toast("Entry removed.");
}

function exportStatsCsv() {
  if (!DB.stats.length) return toast("No stats to export yet.", "err");
  const header = ["Date", "Platform", "Handle", "Followers", "Views", "EngagementPct"];
  const lines = [header.join(",")];
  DB.stats.forEach(s => {
    const a = DB.accounts.find(x => x.id === s.accountId);
    const row = [
      s.date,
      a ? a.platform : "Removed",
      a ? `"${String(a.handle).replace(/"/g, '""')}"` : "",
      s.followers,
      s.views,
      s.engagement
    ];
    lines.push(row.join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `solink-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  toast("Analytics CSV exported.", "ok");
}

/* ---------- Settings ---------- */
function renderSettings() {
  $("apiNotes").value = DB.notes || "";
  $("zKey").value = "";
  $("zKey").type = "password";
  $("toggleKeyVisBtn").textContent = "Show";
  $("zKey").placeholder = getKey() ? "A key is saved (paste a new one to replace)" : "Paste your Zernio API key";
  $("zRemember").checked = keyIsRemembered();
  $("settingsKeyBadge").textContent = getKey() ? (keyIsRemembered() ? "Saved on device" : "Active for this tab") : "Not configured";
  $("connTestResult").hidden = true;

  let customBase = "";
  try { customBase = localStorage.getItem(API_BASE_KEY) || ""; } catch (e) {}
  $("apiBaseInput").value = customBase || getApiBase();

  $("storageSummary").textContent = `${DB.posts.length} posts · ${DB.accounts.length} channels · ${DB.stats.length} stat logs`;
  renderSnippetsList();
  updateStatus();
}

function toggleKeyVis() {
  const inp = $("zKey");
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  $("toggleKeyVisBtn").textContent = show ? "Hide" : "Show";
}

function saveZernioKey() {
  const v = $("zKey").value.trim();
  if (!/^\S{16,200}$/.test(v)) {
    return toast("That doesn't look like a valid Zernio key. Copy it again from Zernio.", "err");
  }
  setKey(v, $("zRemember").checked);
  $("zKey").value = "";
  updateStatus();
  renderSettings();
  toast("Key saved. Syncing channels…", "ok");
  syncNow(false);
}

async function testZernio() {
  const box = $("connTestResult");
  box.hidden = false;
  box.className = "conn-test-box";
  box.textContent = "Testing connection to Zernio…";
  const t0 = performance.now();
  try {
    const d = await zAccounts();
    const ms = Math.round(performance.now() - t0);
    const count = (d.accounts || []).length;
    box.className = "conn-test-box ok";
    box.textContent = `Connected in ${ms} ms · ${count} active channel${count === 1 ? "" : "s"} found.`;
  } catch (e) {
    box.className = "conn-test-box err";
    box.textContent = e.message;
  }
}

function clearZernioKey() {
  clearKey();
  updateStatus();
  renderSettings();
  toast("API key removed from this browser.");
}

function saveApiBase() {
  const val = $("apiBaseInput").value.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[^\s]+$/i.test(val)) {
    return toast("Endpoint URL must start with https://", "err");
  }
  try { localStorage.setItem(API_BASE_KEY, val); } catch (e) {}
  toast("API endpoint updated.", "ok");
}

function resetApiBase() {
  try { localStorage.removeItem(API_BASE_KEY); } catch (e) {}
  $("apiBaseInput").value = getApiBase();
  toast("Reset to default Zernio endpoint.");
}

function renderSnippetsList() {
  const list = DB.snippets || [];
  $("snippetList").innerHTML = list.length
    ? list.map(sn => `
      <div class="snippet-item">
        <div style="min-width:0;">
          <div class="snippet-item-title">${escapeHtml(sn.label)}</div>
          <div class="snippet-item-text">${escapeHtml(sn.text)}</div>
        </div>
        <button class="btn danger small" data-act="deleteSnippet" data-arg="${sn.id}">Remove</button>
      </div>`).join("")
    : `<div class="hint" style="margin-top:10px;">No saved snippets yet.</div>`;
}

function addSnippet() {
  const label = $("snippetLabel").value.trim().slice(0, 30);
  const text = $("snippetBody").value.trim().slice(0, 1000);
  if (!label || !text) return toast("Add both a snippet name and text.", "err");
  DB.snippets = DB.snippets || [];
  DB.snippets.push({ id: cuid(), label, text });
  persist();
  $("snippetLabel").value = "";
  $("snippetBody").value = "";
  renderSnippetsList();
  toast("Snippet added for Compose.", "ok");
}

function deleteSnippet(id) {
  DB.snippets = (DB.snippets || []).filter(s => s.id !== id);
  persist();
  renderSnippetsList();
  toast("Snippet removed.");
}

function saveNotes() {
  DB.notes = $("apiNotes").value;
  persist();
  toast("Notes saved.", "ok");
}

function exportData() {
  const payload = { ...DB };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "solink-backup-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  URL.revokeObjectURL(url);
  toast("Backup downloaded (API key excluded).", "ok");
}

function importData(evt) {
  const file = evt.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) return toast("That file is too large to be a SoLink backup.", "err");
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const raw = JSON.parse(reader.result);
      if (!raw || !Array.isArray(raw.posts)) throw new Error("invalid");
      DB = cleanDB(raw);
      persist();
      updateNavBadges();
      toast("Backup imported.", "ok");
      refreshCurrentView();
    } catch (e) {
      toast("That file doesn't look like a valid SoLink backup.", "err");
    }
  };
  reader.readAsText(file);
  evt.target.value = "";
}

function loadDemoData() {
  if ((DB.posts.length > 0 || DB.accounts.length > 0) && !DB.isDemo) {
    if (!confirm("Replace current local workspace data with sample preview data? Your Zernio key will not be touched.")) return;
  }
  DB = buildSampleWorkspace();
  persist();
  updateNavBadges();
  refreshCurrentView();
  toast("Sample workspace loaded. Explore Dashboard, Compose, Calendar, and Analytics!", "ok");
}

function clearDemoData() {
  localStorage.removeItem(DB_KEY);
  DB = loadDB();
  persist();
  updateNavBadges();
  refreshCurrentView();
  if (getKey()) syncNow(true);
  toast("Sample data cleared.");
}

function resetAll() {
  if (!confirm("Delete all posts, stats, snippets, and notes stored in this browser? Your Zernio key stays untouched.")) return;
  localStorage.removeItem(DB_KEY);
  DB = loadDB();
  updateNavBadges();
  syncNow(true);
  refreshCurrentView();
  toast("Local workspace reset.");
}

/* ---------- View Refresh Helpers ---------- */
function refreshCurrentView() {
  const active = document.querySelector(".view.active");
  if (!active) return;
  go(active.id.replace("view-", ""));
}
function refreshBackground() {
  const active = document.querySelector(".view.active");
  if (!active) return;
  const id = active.id.replace("view-", "");
  if (["dashboard", "drafts", "calendar"].includes(id)) go(id);
}

/* ---------- Event Delegation (100% CSP-Safe, Zero Inline Handlers) ---------- */
const ACTIONS = {
  go,
  openCmd,
  closeCmd,
  newPost,
  clearCompose,
  cancelEdit,
  editPost,
  duplicatePost,
  composeForAccount,
  composeOnDate,
  openPost,
  closePostModal,
  openDayModal,
  closeDayModal,
  attemptPublish,
  deletePost,
  saveDraft,
  scheduleForLater,
  publishNow,
  selectAllAccounts,
  clearAllAccounts,
  removeVideo,
  insertSnippet,
  presetTime,
  setPreviewAccount,
  setPreviewFrame,
  calShift,
  setCalFilter,
  setQueueTab,
  connectPlatform,
  disconnectAccount,
  syncNow: () => syncNow(false),
  openStatModal,
  closeStatModal,
  saveStat,
  deleteStat,
  exportStatsCsv,
  saveNotes,
  exportData,
  loadDemoData,
  clearDemoData,
  resetAll,
  toggleKeyVis,
  saveZernioKey,
  testZernio,
  clearZernioKey,
  saveApiBase,
  resetApiBase,
  addSnippet,
  deleteSnippet,
  toggleTheme,
  pickVideo: () => $("videoFile").click()
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  if (el.dataset.act === "runCmd") {
    e.preventDefault();
    closeCmd();
    const fn = ACTIONS[el.dataset.cmdAct];
    if (fn) fn(el.dataset.cmdArg);
    return;
  }
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  e.stopPropagation();
  fn(el.dataset.arg);
});

document.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset && t.dataset.pick) toggleAccount(t.dataset.pick);
  else if (t.id === "importFile") importData(e);
  else if (t.id === "videoFile") onVideoChosen();
  else if (t.id === "trendAcctFilter") renderTrendChart(t.value);
});

document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if ($("cmdModalBg").classList.contains("active")) closeCmd();
    else openCmd();
    return;
  }
  if (e.key === "Escape") {
    document.querySelectorAll(".modal-bg.active").forEach(m => m.classList.remove("active"));
  }
  if ((e.key === "Enter" || e.key === " ") && e.target.id === "drop") {
    e.preventDefault();
    $("videoFile").click();
  }
});

["postModalBg", "statModalBg", "dayModalBg", "cmdModalBg"].forEach(id => {
  const el = $(id);
  if (el) el.addEventListener("click", e => { if (e.target.id === id) el.classList.remove("active"); });
});

document.addEventListener("DOMContentLoaded", () => {
  applyTheme(getThemePref());

  document.querySelectorAll("[data-view]").forEach(b => {
    b.addEventListener("click", () => go(b.dataset.view));
  });

  $("cmdSearch").addEventListener("input", e => renderCmdList(e.target.value));
  $("caption").addEventListener("input", updateComposeMeta);
  $("postTitle").addEventListener("input", updatePreview);
  $("visibility").addEventListener("change", updatePreview);
  $("mediaUrl").addEventListener("input", updatePreview);
  $("scheduleTime").addEventListener("change", updatePreview);

  const qSearch = $("queueSearch");
  if (qSearch) {
    qSearch.addEventListener("input", e => {
      queueQuery = e.target.value;
      renderDrafts();
    });
  }

  const drop = $("drop");
  if (drop) {
    ["dragenter", "dragover"].forEach(ev => {
      drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("dragover"); });
    });
    ["dragleave", "drop"].forEach(ev => {
      drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("dragover"); });
    });
    drop.addEventListener("drop", e => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && (!f.type || f.type.startsWith("video/"))) {
        handlePickedVideoFile(f);
      } else if (f) {
        toast("Please drop a video file (MP4, MOV, WebM).", "err");
      }
    });
  }

  const q = new URLSearchParams(location.search);
  if (q.has("connected") || q.has("error")) {
    history.replaceState(null, "", location.pathname);
    if (q.has("error")) toast("The connection didn't finish. Try connecting again.", "err");
    else toast("Channel connected. Syncing…", "ok");
  }

  updateStatus();
  updateNavBadges();
  renderDashboard();

  if (q.has("connected") && !q.has("error")) {
    go("accounts");
    syncNow(true);
  } else if (getKey()) {
    syncNow(true);
  }
});
