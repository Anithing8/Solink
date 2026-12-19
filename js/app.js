// app.js — SoLink state, views, charts, live preview, and event delegation.

const $ = id => document.getElementById(id);

const state = {
  selectedIds: new Set(),
  file: null,
  objectUrl: null,
  previewId: null,
  editingId: null,
  busy: false,
  calDate: new Date(),
  calFilter: "all",
  queueTab: "all",
  queueQuery: ""
};

/* ---------- Utilities ---------- */
const esc = s => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function fmt(n) {
  n = +n || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function fmtRel(iso) {
  const mins = Math.round((new Date(iso) - Date.now()) / 60000);
  if (mins < 0) return "overdue";
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.round(mins / 60);
  return hrs < 48 ? `in ${hrs}h` : `in ${Math.round(hrs / 24)}d`;
}

function toLocalInput(date) {
  const d = new Date(date);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function toast(msg, kind = "") {
  const el = document.createElement("div");
  el.className = "toast" + (kind ? " " + kind : "");
  el.textContent = msg;
  $("toastWrap").appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

/* ---------- Theme ---------- */
function applyTheme(theme) {
  setThemePref(theme);
  const btn = $("themeToggleBtn");
  if (!btn) return;
  btn.innerHTML = theme === "dark"
    ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
    : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
const toggleTheme = () => applyTheme((document.documentElement.getAttribute("data-theme") || getThemePref()) === "dark" ? "light" : "dark");

/* ---------- Navigation ---------- */
const VIEW_RENDERERS = {
  dashboard: renderDashboard,
  compose: renderCompose,
  drafts: renderQueue,
  calendar: renderCalendar,
  accounts: renderAccounts,
  analytics: renderAnalytics,
  settings: renderSettings
};

function go(view) {
  if (!$("view-" + view)) return;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === view));
  $("view-" + view).classList.add("active");
  updateChrome();
  VIEW_RENDERERS[view]();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function updateChrome() {
  const hasKey = !!getKey();
  const pill = $("zStatus");
  if (pill) {
    pill.classList.toggle("ok", hasKey);
    $("zStatusText").textContent = hasKey ? "API connected" : "No API key";
  }
  const qCount = DB.posts.filter(p => p.status !== "published").length;
  $("navQueueCount").textContent = qCount;
  $("navQueueCount").hidden = qCount === 0;
  $("navAcctCount").textContent = DB.accounts.length;
  $("navAcctCount").hidden = DB.accounts.length === 0;
}

function refreshActive() {
  const el = document.querySelector(".view.active");
  if (el) go(el.id.replace("view-", ""));
}

/* ---------- Shared Post Row ---------- */
function postRowHTML(p) {
  const accts = p.accountIds.map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  const first = accts[0];
  const color = first ? first.color : "#6B7280";
  const icon = platformSvg(first ? first.zplatform : "", 16);
  const names = accts.map(a => esc(a.platform)).join(", ") || "No channel";

  let statusHtml = `<span class="pill">Draft</span>`;
  let when = "Draft";
  if (p.status === "scheduled") {
    statusHtml = `<span class="pill pending">${fmtRel(p.scheduleTime)}</span>`;
    when = fmtDate(p.scheduleTime);
  } else if (p.status === "published") {
    const failed = (p.publishResults || []).some(r => !r.ok);
    statusHtml = failed ? `<span class="pill fail">Failed</span>` : `<span class="pill ok">Published</span>`;
    when = fmtDate(p.publishedAt || p.scheduleTime);
  }

  return `
    <div class="post-row" data-act="openPost" data-arg="${p.id}">
      <span class="plat-badge" style="background:${color}">${icon}</span>
      <div class="post-main">
        ${p.title ? `<div class="post-title">${esc(p.title)}</div>` : ""}
        <div class="post-cap">${esc(p.caption) || "<em>No caption</em>"}</div>
        <div class="post-meta">${statusHtml} <span>${names}</span> <span>· ${when}</span></div>
      </div>
    </div>`;
}

/* ---------- Overview ---------- */
function renderDashboard() {
  const followers = DB.accounts.reduce((s, a) => s + (+a.followers || 0), 0);
  const scheduled = DB.posts.filter(p => p.status === "scheduled").sort((a, b) => new Date(a.scheduleTime) - new Date(b.scheduleTime));
  const published = DB.posts.filter(p => p.status === "published").sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
  const drafts = DB.posts.filter(p => p.status === "draft");

  $("demoBanner").hidden = !DB.isDemo;

  const hasKey = !!getKey();
  const hasAccts = DB.accounts.length > 0 && !DB.isDemo;
  const setup = $("setupBox");
  if (!hasKey || !hasAccts) {
    setup.hidden = false;
    setup.innerHTML = `
      <div class="setup-head">
        <div>
          <h2>Get started with SoLink</h2>
          <p>Connect Zernio once to publish and schedule across all your channels.</p>
        </div>
        ${!DB.isDemo && !DB.accounts.length ? `<button class="btn secondary sm" data-act="loadDemoData">Preview sample data</button>` : ""}
      </div>
      <div class="setup-steps">
        <div class="step ${hasKey ? "done" : ""}">
          <div class="step-top"><span class="step-num">${hasKey ? "✓" : "1"}</span> Add Zernio key</div>
          <p>${hasKey ? "API key is configured." : "Paste your free Zernio API key in Settings."}</p>
          ${hasKey ? "" : `<div><button class="btn accent sm" data-act="go" data-arg="settings">Open Settings</button></div>`}
        </div>
        <div class="step ${hasAccts ? "done" : ""}">
          <div class="step-top"><span class="step-num">${hasAccts ? "✓" : "2"}</span> Connect channels</div>
          <p>${hasAccts ? `${DB.accounts.length} channel(s) active.` : "Link YouTube, Instagram, TikTok, or X via OAuth."}</p>
          ${hasAccts ? "" : `<div><button class="btn secondary sm" data-act="go" data-arg="accounts">Connect Accounts</button></div>`}
        </div>
        <div class="step">
          <div class="step-top"><span class="step-num">3</span> Publish or schedule</div>
          <p>Upload a video, preview per channel, and ship it.</p>
          <div><button class="btn secondary sm" data-act="newPost">Open Compose</button></div>
        </div>
      </div>`;
  } else {
    setup.hidden = true;
  }

  $("statRow").innerHTML = `
    <div class="kpi">
      <div class="kpi-top"><span class="kpi-label">Total followers</span><span class="kpi-ico"><svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="7" r="4" stroke="currentColor" stroke-width="2"/></svg></span></div>
      <div class="kpi-val">${fmt(followers)}</div>
      <div class="kpi-sub">${DB.accounts.length} connected channel${DB.accounts.length === 1 ? "" : "s"}</div>
    </div>
    <div class="kpi">
      <div class="kpi-top"><span class="kpi-label">Scheduled</span><span class="kpi-ico"><svg width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></div>
      <div class="kpi-val">${scheduled.length}</div>
      <div class="kpi-sub">${scheduled[0] ? "next " + fmtRel(scheduled[0].scheduleTime) : "queue is clear"}</div>
    </div>
    <div class="kpi">
      <div class="kpi-top"><span class="kpi-label">Published</span><span class="kpi-ico"><svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></div>
      <div class="kpi-val">${published.length}</div>
      <div class="kpi-sub">deliveries sent</div>
    </div>
    <div class="kpi">
      <div class="kpi-top"><span class="kpi-label">Drafts</span><span class="kpi-ico"><svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></div>
      <div class="kpi-val">${drafts.length}</div>
      <div class="kpi-sub">ready to finish</div>
    </div>
  `;

  $("upcomingList").innerHTML = scheduled.length
    ? scheduled.slice(0, 5).map(postRowHTML).join("")
    : `<div class="empty"><strong>Nothing scheduled</strong>Create a post to queue your next release.</div>`;

  $("dashAccounts").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => `
      <div class="kv-row">
        <span style="display:flex;align-items:center;gap:10px;min-width:0;">
          <span class="plat-badge" style="background:${a.color};width:26px;height:26px;border-radius:7px;">${platformSvg(a.zplatform, 13)}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>${esc(a.handle)}</b> <span style="color:var(--ink-3);">· ${esc(a.platform)}</span></span>
        </span>
        <b>${fmt(a.followers)}</b>
      </div>`).join("")
    : `<div class="empty"><strong>No channels linked</strong>Connect accounts to get started.</div>`;

  $("recentPosts").innerHTML = published.length
    ? published.slice(0, 5).map(postRowHTML).join("")
    : `<div class="empty"><strong>No published posts yet</strong>Delivered posts will appear here.</div>`;
}

/* ---------- Compose ---------- */
function resetCompose() {
  state.editingId = null;
  state.selectedIds.clear();
  state.file = null;
  state.previewId = null;
  if (state.objectUrl) { URL.revokeObjectURL(state.objectUrl); state.objectUrl = null; }
}

function newPost() { resetCompose(); go("compose"); }
function clearCompose() { resetCompose(); renderCompose(); }
function cancelEdit() { resetCompose(); go("drafts"); }

function editPost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  closePostModal();
  resetCompose();
  state.editingId = p.id;
  go("compose");
  state.selectedIds = new Set(p.accountIds.filter(aid => DB.accounts.some(a => a.id === aid)));
  $("postTitle").value = p.title || "";
  $("visibility").value = p.visibility || "public";
  $("caption").value = p.caption || "";
  $("mediaUrl").value = p.mediaUrl || "";
  $("scheduleTime").value = p.scheduleTime ? toLocalInput(p.scheduleTime) : "";
  syncPickerDom();
  updateComposeMeta();
}

function duplicatePost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  closePostModal();
  resetCompose();
  go("compose");
  state.selectedIds = new Set(p.accountIds.filter(aid => DB.accounts.some(a => a.id === aid)));
  $("postTitle").value = p.title || "";
  $("visibility").value = p.visibility || "public";
  $("caption").value = p.caption || "";
  $("mediaUrl").value = p.mediaUrl || "";
  syncPickerDom();
  updateComposeMeta();
  toast("Post duplicated into Compose.");
}

function composeForAccount(id) {
  resetCompose();
  go("compose");
  if (DB.accounts.some(a => a.id === id)) {
    state.selectedIds.add(id);
    syncPickerDom();
    updateComposeMeta();
  }
}

function composeOnDate(isoDate) {
  closeDayModal();
  resetCompose();
  go("compose");
  $("scheduleTime").value = `${isoDate}T10:00`;
  updatePreview();
}

function renderCompose() {
  const editing = !!state.editingId;
  $("composeHeading").textContent = editing ? "Edit draft" : "Compose";
  $("cancelEditBtn").hidden = !editing;
  $("saveDraftLabel").textContent = editing ? "Update draft" : "Save draft";
  $("composeSelectTools").hidden = DB.accounts.length === 0;

  $("composeAccounts").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => `
      <label class="pick ${state.selectedIds.has(a.id) ? "on" : ""}" id="pick-${a.id}">
        <input type="checkbox" data-pick="${a.id}" ${state.selectedIds.has(a.id) ? "checked" : ""}>
        <span style="color:${a.color};display:inline-flex;">${platformSvg(a.zplatform, 14)}</span>
        <span>${esc(a.handle)}</span>
      </label>`).join("")
    : `<div class="hint">No channels connected. <a href="#" data-act="go" data-arg="accounts" style="color:var(--accent);font-weight:600;">Connect an account</a> first.</div>`;

  $("snippetBar").innerHTML = (DB.snippets || []).map(sn =>
    `<button type="button" class="chip" data-act="insertSnippet" data-arg="${sn.id}">+ ${esc(sn.label)}</button>`
  ).join("");

  if (!editing && !state.file && !$("caption").value && !$("mediaUrl").value && !$("postTitle").value) {
    ["caption", "mediaUrl", "scheduleTime", "postTitle"].forEach(i => { $(i).value = ""; });
  }
  syncFileUI();
  $("uploadProgressWrap").hidden = true;
  updateComposeMeta();
}

function syncPickerDom() {
  DB.accounts.forEach(a => {
    const el = $("pick-" + a.id);
    if (!el) return;
    const on = state.selectedIds.has(a.id);
    el.classList.toggle("on", on);
    const cb = el.querySelector("input");
    if (cb) cb.checked = on;
  });
}

function toggleAccount(id) {
  state.selectedIds.has(id) ? state.selectedIds.delete(id) : state.selectedIds.add(id);
  syncPickerDom();
  updateComposeMeta();
}
function selectAllAccounts() { DB.accounts.forEach(a => state.selectedIds.add(a.id)); syncPickerDom(); updateComposeMeta(); }
function clearAllAccounts() { state.selectedIds.clear(); syncPickerDom(); updateComposeMeta(); }

function syncFileUI() {
  const f = state.file;
  $("drop").classList.toggle("has", !!f);
  $("chosenFileBar").hidden = !f;
  $("dropText").textContent = f ? "Video ready to upload" : "Drop a video here or click to browse";
  $("dropSub").textContent = f ? f.name : "MP4, MOV, WebM up to 4 GB · Uploaded via Zernio";
  if (f) $("chosenFileInfo").textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`;
}

function setVideoFile(f) {
  if (!f) return;
  if (f.size > 4 * 1024 * 1024 * 1024) return toast("Video exceeds 4 GB limit.", "err");
  state.file = f;
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  state.objectUrl = URL.createObjectURL(f);
  if (!$("postTitle").value) $("postTitle").value = f.name.replace(/\.[^.]+$/, "").slice(0, 100);
  syncFileUI();
  updatePreview();
}

function removeVideo() {
  state.file = null;
  $("videoFile").value = "";
  if (state.objectUrl) { URL.revokeObjectURL(state.objectUrl); state.objectUrl = null; }
  syncFileUI();
  updatePreview();
}

function insertSnippet(id) {
  const sn = (DB.snippets || []).find(s => s.id === id);
  if (!sn) return;
  const ta = $("caption");
  const s = ta.selectionStart || ta.value.length;
  ta.value = ta.value.slice(0, s) + sn.text + ta.value.slice(ta.selectionEnd || ta.value.length);
  ta.focus();
  updateComposeMeta();
}

function presetTime(kind) {
  const inp = $("scheduleTime");
  if (kind === "clear") { inp.value = ""; return updatePreview(); }
  const d = new Date();
  if (kind === "1h") d.setHours(d.getHours() + 1, 0, 0, 0);
  else if (kind === "tomorrow9") { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
  else if (kind === "nextmon") { d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(10, 0, 0, 0); }
  inp.value = toLocalInput(d);
  updatePreview();
}

function updateComposeMeta() {
  const cap = $("caption").value;
  const len = cap.length;
  const tags = (cap.match(/#[\w\u00C0-\u024F]+/g) || []).length;
  $("hashtagCount").textContent = `${tags} hashtag${tags === 1 ? "" : "s"}`;

  const picked = [...state.selectedIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  $("ytFieldsWrap").hidden = !picked.some(a => a.zplatform === "youtube");

  let minLimit = Infinity, tightest = "";
  const warns = [];
  picked.forEach(a => {
    const lim = PLATFORM_LIMITS[a.platform];
    if (lim && lim < minLimit) { minLimit = lim; tightest = a.platform; }
    if (lim && len > lim) warns.push(`Over ${esc(a.platform)} limit by ${len - lim} characters.`);
  });

  const cc = $("charcount");
  const fill = $("charMeterFill");
  if (minLimit < Infinity) {
    const pct = Math.min(100, Math.round((len / minLimit) * 100));
    cc.textContent = `${len} / ${minLimit} (${tightest})`;
    cc.classList.toggle("over", len > minLimit);
    fill.style.width = pct + "%";
    fill.className = "meter-fill" + (len > minLimit ? " over" : pct > 80 ? " warn" : "");
  } else {
    cc.textContent = `${len} characters`;
    cc.classList.remove("over");
    fill.style.width = Math.min(100, Math.round((len / 2200) * 100)) + "%";
    fill.className = "meter-fill";
  }

  $("limitWarnings").innerHTML = warns.join("<br>");
  updatePreview();
}

function setPreviewAccount(id) { state.previewId = id; updatePreview(); }

function updatePreview() {
  const cap = $("caption").value;
  const title = $("postTitle").value.trim();
  const url = $("mediaUrl").value.trim();
  const sched = $("scheduleTime").value;
  const picked = [...state.selectedIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);

  if (picked.length) {
    if (!state.previewId || !picked.some(a => a.id === state.previewId)) state.previewId = picked[0].id;
    $("previewTabs").innerHTML = picked.map(a =>
      `<button type="button" class="preview-tab ${a.id === state.previewId ? "active" : ""}" data-act="setPreviewAccount" data-arg="${a.id}">${esc(a.platform)}</button>`
    ).join("");
  } else {
    state.previewId = null;
    $("previewTabs").innerHTML = "";
  }

  const box = $("composePreview");
  if (!cap && !title && !state.file && !url && !picked.length) {
    box.innerHTML = `<div class="empty"><strong>Live preview</strong>Select a channel and start typing to preview your post.</div>`;
    return;
  }

  const acct = picked.find(a => a.id === state.previewId) || { platform: "Channel", zplatform: "youtube", handle: "@handle", color: "#0F766E" };
  const initials = acct.handle.replace("@", "").slice(0, 2).toUpperCase();

  let media = "";
  if (state.objectUrl) {
    media = `<div class="preview-media"><video src="${state.objectUrl}" controls playsinline muted></video></div>`;
  } else if (/^https:\/\/[^\s]+$/i.test(url)) {
    if (/\.(png|jpe?g|gif|webp)(\?|$)/i.test(url)) media = `<div class="preview-media"><img src="${esc(url)}" alt="Media"></div>`;
    else if (/\.(mp4|mov|m4v|webm)(\?|$)/i.test(url)) media = `<div class="preview-media"><video src="${esc(url)}" controls playsinline muted></video></div>`;
  }

  const isYt = acct.zplatform === "youtube";
  box.innerHTML = `
    <div class="preview-card">
      <div class="preview-head">
        <div class="avatar" style="background:${acct.color}">${esc(initials)}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:13.5px;">${esc(acct.handle)}</div>
          <div style="font-size:11.5px;color:var(--ink-3);">${esc(acct.platform)} · ${sched ? "Scheduled " + fmtDate(sched) : "Publishing now"}</div>
        </div>
        <span style="color:${acct.color}">${platformSvg(acct.zplatform, 17)}</span>
      </div>
      ${media}
      <div class="preview-body">
        ${isYt && title ? `<div class="preview-title">${esc(title)}</div>` : ""}
        <div class="preview-text">${esc(cap) || "<em>Caption preview…</em>"}</div>
      </div>
      <div class="preview-foot">
        <span>${isYt ? "Visibility: " + esc($("visibility").value) : "Feed post"}</span>
        <span>${picked.length} channel${picked.length === 1 ? "" : "s"}</span>
      </div>
    </div>`;
}

function buildPost(status) {
  const mediaUrl = $("mediaUrl").value.trim();
  const scheduleTime = $("scheduleTime").value;
  if (mediaUrl && !/^https:\/\/[^\s]+$/i.test(mediaUrl)) return toast("Media URL must start with https://", "err"), null;

  const picked = [...state.selectedIds].map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  if (status !== "draft") {
    if (!picked.length) return toast("Select at least one channel.", "err"), null;
    if (picked.some(a => a.id.startsWith("demo_"))) return toast("Clear sample data and connect a real account to publish.", "err"), null;
    const hasMedia = !!(state.file || mediaUrl);
    if (picked.some(a => a.zplatform === "youtube") && (!hasMedia || !$("postTitle").value.trim())) {
      return toast("YouTube requires a video and a title.", "err"), null;
    }
    if (picked.some(a => ["instagram", "tiktok"].includes(a.zplatform)) && !hasMedia) {
      return toast("Instagram and TikTok require media.", "err"), null;
    }
    if (!hasMedia && !$("caption").value.trim()) return toast("Add a caption or media first.", "err"), null;
  }

  return {
    id: state.editingId || cuid(),
    caption: $("caption").value.trim(),
    title: $("postTitle").value.trim().slice(0, 100),
    visibility: $("visibility").value,
    mediaUrl,
    accountIds: [...state.selectedIds],
    scheduleTime: scheduleTime || null,
    status,
    zid: "",
    createdAt: new Date().toISOString(),
    publishedAt: null,
    publishResults: []
  };
}

function setBusy(on, label) {
  state.busy = on;
  document.querySelectorAll("#view-compose .btn").forEach(b => { b.disabled = on; });
  $("uploadProgressWrap").hidden = !on;
  $("uploadBar").value = 0;
  $("uploadProgressPct").textContent = "0%";
  $("uploadProgressLabel").textContent = label || "Sending…";
}

async function deliver(p, file) {
  const accts = p.accountIds.map(id => DB.accounts.find(a => a.id === id)).filter(Boolean);
  if (!accts.length) throw new ZError("Selected channels are no longer connected.", "gone");
  let mediaUrl = p.mediaUrl;
  if (file) {
    setBusy(true, "Uploading video…");
    mediaUrl = await zUploadVideo(file, pct => {
      $("uploadBar").value = pct;
      $("uploadProgressPct").textContent = pct + "%";
    });
    $("uploadProgressLabel").textContent = "Publishing…";
  }
  const body = {
    content: p.caption,
    title: p.title || undefined,
    visibility: p.visibility,
    platforms: accts.map(a => ({ platform: a.zplatform, accountId: a.zid })),
    profileId: accts[0].profileId || undefined
  };
  if (mediaUrl) {
    body.mediaItems = [{ type: file || /\.(mp4|mov|m4v|webm)(\?|$)/i.test(mediaUrl) ? "video" : "image", url: mediaUrl }];
  }
  if (p.scheduleTime) {
    body.scheduledFor = new Date(p.scheduleTime).toISOString();
    body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } else {
    body.publishNow = true;
  }
  const data = await zCreatePost(body);
  p.zid = String((data.post && (data.post._id || data.post.id)) || data._id || data.id || "").slice(0, 80);
  p.publishResults = accts.map(a => ({ accountId: a.id, platform: a.platform, ok: true, message: p.scheduleTime ? "Scheduled" : "Sent" }));
}

function upsertPost(p) {
  const i = DB.posts.findIndex(x => x.id === p.id);
  if (i >= 0) DB.posts[i] = p;
  else DB.posts.push(p);
}

async function submitPost(status) {
  if (state.busy) return;
  const p = buildPost(status);
  if (!p) return;
  if (status === "scheduled") {
    if (!p.scheduleTime) return toast("Pick a schedule time first.", "err");
    if (new Date(p.scheduleTime).getTime() < Date.now() + 60000) return toast("Pick a time at least 1 minute from now.", "err");
  }
  setBusy(true, state.file ? "Preparing upload…" : "Sending…");
  try {
    await deliver(p, state.file);
    p.status = status;
    if (status === "published") p.publishedAt = new Date().toISOString();
    upsertPost(p);
    persist();
    setBusy(false);
    resetCompose();
    toast(status === "scheduled" ? "Post scheduled." : "Post published.", "ok");
    go("dashboard");
  } catch (e) {
    p.status = "draft";
    p.publishResults = [{ accountId: "", platform: "", ok: false, message: e.message }];
    upsertPost(p);
    persist();
    setBusy(false);
    toast(e.message + " Saved as draft.", "err");
  }
}

const publishNow = () => submitPost("published");
const scheduleForLater = () => submitPost("scheduled");

function saveDraft() {
  const p = buildPost("draft");
  if (!p) return;
  const hadFile = !!state.file;
  upsertPost(p);
  persist();
  resetCompose();
  toast(hadFile ? "Draft saved (re-attach local video before publishing)." : "Draft saved.", "ok");
  go("drafts");
}

/* ---------- Post Modal ---------- */
function openPost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  const accts = p.accountIds.map(aid => DB.accounts.find(a => a.id === aid)).filter(Boolean);
  $("postModalContent").innerHTML = `
    <div class="modal-head">
      <h3>${p.title ? esc(p.title) : "Post details"}</h3>
      <button class="icon-btn" data-act="closePostModal" aria-label="Close">✕</button>
    </div>
    <div class="field">
      <div class="post-meta" style="margin-bottom:12px;">
        <span class="pill ${p.status === "published" ? "ok" : p.status === "scheduled" ? "pending" : ""}">${p.status}</span>
        ${p.scheduleTime ? `<span>${fmtDate(p.scheduleTime)}</span>` : ""}
        <span>${accts.map(a => esc(a.platform)).join(", ") || "No channels"}</span>
      </div>
      <div style="white-space:pre-wrap;font-size:13.5px;padding:12px 14px;background:var(--bg);border:1px solid var(--border);border-radius:8px;">${esc(p.caption) || "(no caption)"}</div>
    </div>
    ${p.mediaUrl ? `<div class="field"><label>Media</label><div class="hint" style="word-break:break-all;">${esc(p.mediaUrl)}</div></div>` : ""}
    <div class="modal-foot">
      ${p.status === "draft" ? `<button class="btn secondary sm" data-act="editPost" data-arg="${p.id}">Edit</button>` : ""}
      <button class="btn secondary sm" data-act="duplicatePost" data-arg="${p.id}">Duplicate</button>
      ${p.status === "draft" ? `<button class="btn accent sm" data-act="attemptPublish" data-arg="${p.id}">Publish now</button>` : ""}
      ${p.status !== "published" ? `<button class="btn danger sm" data-act="deletePost" data-arg="${p.id}">Delete</button>` : ""}
    </div>`;
  $("postModalBg").classList.add("active");
}
const closePostModal = () => $("postModalBg").classList.remove("active");

async function attemptPublish(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p || state.busy) return;
  if (!p.accountIds.length) return toast("Edit draft to select a channel.", "err");
  if (p.accountIds.some(i => i.startsWith("demo_"))) return toast("Sample drafts cannot publish.", "err");
  state.busy = true;
  toast("Publishing…");
  try {
    p.scheduleTime = null;
    await deliver(p, null);
    p.status = "published";
    p.publishedAt = new Date().toISOString();
    persist();
    toast("Published.", "ok");
  } catch (e) {
    p.publishResults = [{ accountId: "", platform: "", ok: false, message: e.message }];
    persist();
    toast(e.message, "err");
  }
  state.busy = false;
  openPost(id);
  refreshActive();
}

async function deletePost(id) {
  const p = DB.posts.find(x => x.id === id);
  if (!p) return;
  if (p.status === "scheduled" && p.zid) {
    try { await zDeletePost(p.zid); } catch (e) { return toast("Cancel failed: " + e.message, "err"); }
  }
  DB.posts = DB.posts.filter(x => x.id !== id);
  persist();
  closePostModal();
  updateChrome();
  refreshActive();
  toast("Post deleted.");
}

/* ---------- Unified Queue ---------- */
function setQueueTab(tab) {
  state.queueTab = tab;
  document.querySelectorAll("#queueTabGroup .tab").forEach(b => b.classList.toggle("active", b.dataset.arg === tab));
  renderQueue();
}

function renderQueue() {
  const q = state.queueQuery.trim().toLowerCase();
  const items = DB.posts
    .filter(p => state.queueTab === "all" || p.status === state.queueTab)
    .filter(p => !q || (p.caption || "").toLowerCase().includes(q) || (p.title || "").toLowerCase().includes(q))
    .sort((a, b) => new Date(b.scheduleTime || b.publishedAt || b.createdAt) - new Date(a.scheduleTime || a.publishedAt || a.createdAt));

  $("queueList").innerHTML = items.length
    ? items.map(postRowHTML).join("")
    : `<div class="empty"><strong>No matching posts</strong>Try another filter or create a new post.</div>`;
}

/* ---------- Calendar ---------- */
function calShift(dir) {
  const d = Number(dir);
  if (d === 0) state.calDate = new Date();
  else state.calDate.setMonth(state.calDate.getMonth() + d);
  renderCalendar();
}

function setCalFilter(f) {
  state.calFilter = f;
  document.querySelectorAll("#calFilterGroup .tab").forEach(b => b.classList.toggle("active", b.dataset.arg === f));
  renderCalendar();
}

function renderCalendar() {
  const y = state.calDate.getFullYear(), m = state.calDate.getMonth();
  $("calMonthLabel").textContent = state.calDate.toLocaleString(undefined, { month: "long", year: "numeric" });
  const start = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const prevDays = new Date(y, m, 0).getDate();
  const today = new Date().toDateString();

  const cells = [];
  for (let i = start - 1; i >= 0; i--) cells.push({ d: prevDays - i, other: true, dt: new Date(y, m - 1, prevDays - i) });
  for (let d = 1; d <= days; d++) cells.push({ d, other: false, dt: new Date(y, m, d) });
  while (cells.length % 7 !== 0) {
    const nd = cells.length - (start + days) + 1;
    cells.push({ d: nd, other: true, dt: new Date(y, m + 1, nd) });
  }

  let html = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<div class="cal-dow">${d}</div>`).join("");
  html += cells.map(c => {
    const iso = `${c.dt.getFullYear()}-${String(c.dt.getMonth() + 1).padStart(2, "0")}-${String(c.dt.getDate()).padStart(2, "0")}`;
    const list = DB.posts.filter(p => {
      if (state.calFilter !== "all" && p.status !== state.calFilter) return false;
      const dt = p.scheduleTime || p.publishedAt;
      return dt && new Date(dt).toDateString() === c.dt.toDateString();
    });
    const items = list.slice(0, 3).map(p => {
      const a = DB.accounts.find(x => x.id === p.accountIds[0]);
      return `<div class="cal-item" style="background:${a ? a.color : "#6B7280"}" data-act="openPost" data-arg="${p.id}">${esc(p.title || p.caption) || "Post"}</div>`;
    }).join("");
    return `<div class="cal-cell ${c.other ? "other" : ""} ${c.dt.toDateString() === today ? "today" : ""}" data-act="openDayModal" data-arg="${iso}"><div class="cal-num">${c.d}</div>${items}</div>`;
  }).join("");
  $("calGrid").innerHTML = html;
}

function openDayModal(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const list = DB.posts.filter(p => {
    const t = p.scheduleTime || p.publishedAt;
    return t && new Date(t).toDateString() === dt.toDateString();
  });
  $("dayModalContent").innerHTML = `
    <div class="modal-head">
      <h3>${dt.toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric" })}</h3>
      <button class="icon-btn" data-act="closeDayModal" aria-label="Close">✕</button>
    </div>
    ${list.length ? `<div class="panel" style="margin:0;">${list.map(postRowHTML).join("")}</div>` : `<div class="empty">No posts scheduled for this day.</div>`}
    <div class="modal-foot">
      <button class="btn accent sm" data-act="composeOnDate" data-arg="${iso}">+ Schedule post</button>
    </div>`;
  $("dayModalBg").classList.add("active");
}
const closeDayModal = () => $("dayModalBg").classList.remove("active");

/* ---------- Accounts ---------- */
async function syncNow(silent) {
  if (!getKey()) return !silent && toast("Add your Zernio API key in Settings first.", "err");
  try {
    const n = await syncAccounts();
    updateChrome();
    if (!silent) toast(n ? `Synced ${n} channel${n === 1 ? "" : "s"}.` : "No channels connected yet.", n ? "ok" : "");
  } catch (e) {
    if (!silent) toast(e.message, "err");
  }
  refreshActive();
}

function renderAccounts() {
  $("connectGrid").innerHTML = CONNECTABLE.map(p =>
    `<button class="btn secondary sm" data-act="connectPlatform" data-arg="${p}"><span style="color:${PLATFORM_COLORS[PLATFORM_LABELS[p]]};display:inline-flex;">${platformSvg(p, 14)}</span> ${PLATFORM_LABELS[p]}</button>`
  ).join("");
  $("acctGrid").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => {
      const count = DB.posts.filter(p => p.accountIds.includes(a.id)).length;
      return `
        <div class="acct-card">
          <div class="acct-top">
            <span class="plat-badge" style="background:${a.color}">${platformSvg(a.zplatform, 16)}</span>
            <div style="min-width:0;">
              <div class="acct-handle">${esc(a.handle)}</div>
              <div class="acct-plat">${esc(a.platform)}</div>
            </div>
          </div>
          <div class="acct-stats">
            <div><b>${fmt(a.followers)}</b>followers</div>
            <div><b>${count}</b>posts</div>
          </div>
          <div class="actions">
            <button class="btn secondary sm" data-act="composeForAccount" data-arg="${a.id}">+ Post</button>
            <button class="btn ghost sm" data-act="disconnectAccount" data-arg="${a.id}">Disconnect</button>
          </div>
        </div>`;
    }).join("")
    : `<div class="panel empty" style="grid-column:1/-1;"><strong>No connected channels</strong>Connect a platform above to start publishing.</div>`;
}

async function connectPlatform(p) {
  if (!CONNECTABLE.includes(p)) return;
  if (!getKey()) { toast("Add your Zernio API key first.", "err"); return go("settings"); }
  toast("Opening " + PLATFORM_LABELS[p] + " OAuth…");
  try { location.assign(await zConnectUrl(p)); } catch (e) { toast(e.message, "err"); }
}

async function disconnectAccount(id) {
  const a = DB.accounts.find(x => x.id === id);
  if (!a) return;
  if (!a.id.startsWith("demo_")) {
    if (!confirm(`Disconnect ${a.handle}?`)) return;
    try { await zDisconnect(a.zid); } catch (e) { return toast(e.message, "err"); }
  }
  DB.accounts = DB.accounts.filter(x => x.id !== id);
  persist();
  updateChrome();
  renderAccounts();
  toast("Channel disconnected.");
}

/* ---------- Analytics ---------- */
function renderAnalytics() {
  const followers = DB.accounts.reduce((s, a) => s + (+a.followers || 0), 0);
  const views = DB.stats.reduce((s, t) => s + (+t.views || 0), 0);
  const eng = DB.stats.length ? (DB.stats.reduce((s, t) => s + (+t.engagement || 0), 0) / DB.stats.length).toFixed(1) : "0.0";
  const top = DB.accounts.slice().sort((a, b) => (+b.followers || 0) - (+a.followers || 0))[0];

  $("analyticsKpiRow").innerHTML = `
    <div class="kpi"><div class="kpi-top"><span class="kpi-label">Total audience</span></div><div class="kpi-val">${fmt(followers)}</div><div class="kpi-sub">combined followers</div></div>
    <div class="kpi"><div class="kpi-top"><span class="kpi-label">Logged views</span></div><div class="kpi-val">${fmt(views)}</div><div class="kpi-sub">${DB.stats.length} snapshots</div></div>
    <div class="kpi"><div class="kpi-top"><span class="kpi-label">Avg engagement</span></div><div class="kpi-val">${eng}%</div><div class="kpi-sub">across entries</div></div>
    <div class="kpi"><div class="kpi-top"><span class="kpi-label">Top channel</span></div><div class="kpi-val" style="font-size:20px;">${top ? esc(top.platform) : "—"}</div><div class="kpi-sub">${top ? esc(top.handle) : "none"}</div></div>
  `;

  const maxF = Math.max(1, ...DB.accounts.map(a => +a.followers || 0));
  $("followerChart").innerHTML = DB.accounts.length
    ? DB.accounts.map(a => `
      <div class="bar-col">
        <div class="bar-v">${fmt(a.followers)}</div>
        <div class="bar" style="height:${Math.max(8, Math.round((a.followers / maxF) * 145))}px;background:${a.color}"></div>
        <div class="bar-l">${esc(a.platform)}</div>
      </div>`).join("")
    : `<div class="empty" style="width:100%;">No accounts to chart.</div>`;

  const sel = $("trendAcctFilter");
  const prev = sel.value || "all";
  sel.innerHTML = `<option value="all">All channels</option>` + DB.accounts.map(a => `<option value="${a.id}">${esc(a.platform)}</option>`).join("");
  if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  renderTrend(sel.value);

  const rows = [...DB.stats].sort((a, b) => new Date(b.date) - new Date(a.date));
  $("statHistorySub").textContent = `${rows.length} entr${rows.length === 1 ? "y" : "ies"}`;
  document.querySelector("#statTable tbody").innerHTML = rows.length
    ? rows.map(s => {
      const a = DB.accounts.find(x => x.id === s.accountId);
      return `<tr><td>${esc(s.date)}</td><td>${a ? esc(a.platform + " · " + a.handle) : "Removed"}</td><td><b>${fmt(s.followers)}</b></td><td>${fmt(s.views)}</td><td>${s.engagement}%</td><td style="text-align:right;"><button class="text-btn" data-act="deleteStat" data-arg="${s.id}">Delete</button></td></tr>`;
    }).join("")
    : `<tr><td colspan="6" class="empty">No snapshots logged yet.</td></tr>`;
}

function renderTrend(filter) {
  const wrap = $("trendChart");
  const list = DB.stats.filter(s => filter === "all" || s.accountId === filter).sort((a, b) => new Date(a.date) - new Date(b.date));
  const map = new Map();
  list.forEach(s => map.set(s.date, filter === "all" ? (map.get(s.date) || 0) + s.followers : s.followers));
  const pts = [...map.entries()].map(([date, val]) => ({ date, val }));
  if (pts.length < 2) return wrap.innerHTML = `<div class="empty">Log 2+ dated snapshots to view growth.</div>`;

  const w = 440, h = 190, pL = 40, pR = 14, pT = 16, pB = 26;
  const min = Math.min(...pts.map(p => p.val)), max = Math.max(...pts.map(p => p.val)), span = Math.max(1, max - min);
  const coords = pts.map((p, i) => ({
    x: pL + (i / (pts.length - 1)) * (w - pL - pR),
    y: pT + (1 - (p.val - min) / span) * (h - pT - pB),
    ...p
  }));
  const d = coords.map((c, i) => `${i ? "L" : "M"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = `${d} L${coords[coords.length - 1].x.toFixed(1)},${h - pB} L${coords[0].x.toFixed(1)},${h - pB} Z`;
  const acct = DB.accounts.find(a => a.id === filter);
  const stroke = acct ? acct.color : "var(--accent)";

  wrap.innerHTML = `
    <svg class="trend-svg" viewBox="0 0 ${w} ${h}">
      <defs>
        <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${pL}" y1="${h - pB}" x2="${w - pR}" y2="${h - pB}" stroke="var(--border)"/>
      <text x="${pL - 6}" y="${pT + 4}" text-anchor="end" font-size="10" fill="var(--ink-3)">${fmt(max)}</text>
      <text x="${pL - 6}" y="${h - pB}" text-anchor="end" font-size="10" fill="var(--ink-3)">${fmt(min)}</text>
      <path d="${area}" fill="url(#tg)"/>
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      ${coords.map(c => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--surface)" stroke="${stroke}" stroke-width="2"><title>${esc(c.date)}: ${fmt(c.val)}</title></circle>`).join("")}
    </svg>`;
}

function openStatModal() {
  if (!DB.accounts.length) return toast("Connect an account first.", "err");
  $("statAccount").innerHTML = DB.accounts.map(a => `<option value="${a.id}">${esc(a.platform)} · ${esc(a.handle)}</option>`).join("");
  $("statDate").value = new Date().toISOString().slice(0, 10);
  ["statFollowers", "statViews", "statEngagement"].forEach(i => { $(i).value = ""; });
  $("statModalBg").classList.add("active");
}
const closeStatModal = () => $("statModalBg").classList.remove("active");

function saveStat() {
  const accountId = $("statAccount").value;
  if (!accountId) return;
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
  toast("Stats saved.", "ok");
}

function deleteStat(id) { DB.stats = DB.stats.filter(s => s.id !== id); persist(); renderAnalytics(); }

function exportStatsCsv() {
  if (!DB.stats.length) return toast("No stats to export.", "err");
  const lines = ["Date,Platform,Handle,Followers,Views,EngagementPct"];
  DB.stats.forEach(s => {
    const a = DB.accounts.find(x => x.id === s.accountId);
    lines.push([s.date, a ? a.platform : "Removed", a ? `"${String(a.handle).replace(/"/g, '""')}"` : "", s.followers, s.views, s.engagement].join(","));
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  a.download = `solink-stats-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- Settings ---------- */
function renderSettings() {
  $("apiNotes").value = DB.notes || "";
  $("zKey").value = "";
  $("zKey").type = "password";
  $("toggleKeyVisBtn").textContent = "Show";
  $("zKey").placeholder = getKey() ? "Key saved (paste to replace)" : "Paste your Zernio API key";
  $("zRemember").checked = keyIsRemembered();
  $("settingsKeyBadge").textContent = getKey() ? (keyIsRemembered() ? "Saved on device" : "Session only") : "Not set";
  $("connTestResult").hidden = true;
  $("apiBaseInput").value = getApiBase();
  $("storageSummary").textContent = `${DB.posts.length} posts · ${DB.accounts.length} channels`;
  $("snippetList").innerHTML = (DB.snippets || []).length
    ? `<div class="panel" style="margin:0;">` + DB.snippets.map(sn => `
      <div class="kv-row" style="padding:10px 14px;">
        <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>${esc(sn.label)}</b> <span style="color:var(--ink-3);">· ${esc(sn.text)}</span></span>
        <button class="text-btn" data-act="deleteSnippet" data-arg="${sn.id}">Remove</button>
      </div>`).join("") + `</div>`
    : "";
}

function toggleKeyVis() {
  const i = $("zKey");
  const show = i.type === "password";
  i.type = show ? "text" : "password";
  $("toggleKeyVisBtn").textContent = show ? "Hide" : "Show";
}

function saveZernioKey() {
  const v = $("zKey").value.trim();
  if (!/^\S{16,200}$/.test(v)) return toast("Invalid API key format.", "err");
  setKey(v, $("zRemember").checked);
  updateChrome();
  renderSettings();
  toast("Key saved.", "ok");
  syncNow(false);
}

async function testZernio() {
  const box = $("connTestResult");
  box.hidden = false;
  box.className = "test-msg";
  box.textContent = "Testing connection…";
  const t0 = performance.now();
  try {
    const d = await zAccounts();
    box.className = "test-msg ok";
    box.textContent = `Connected in ${Math.round(performance.now() - t0)} ms (${(d.accounts || []).length} channels).`;
  } catch (e) {
    box.className = "test-msg err";
    box.textContent = e.message;
  }
}

function clearZernioKey() { clearKey(); updateChrome(); renderSettings(); toast("Key removed."); }

function saveApiBase() {
  const val = $("apiBaseInput").value.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[^\s]+$/i.test(val)) return toast("URL must start with https://", "err");
  try { localStorage.setItem(API_BASE_KEY, val); } catch (e) {}
  toast("Endpoint saved.", "ok");
}
function resetApiBase() { try { localStorage.removeItem(API_BASE_KEY); } catch (e) {} $("apiBaseInput").value = getApiBase(); toast("Reset to default."); }

function addSnippet() {
  const label = $("snippetLabel").value.trim().slice(0, 30);
  const text = $("snippetBody").value.trim().slice(0, 1000);
  if (!label || !text) return toast("Add a name and text.", "err");
  DB.snippets.push({ id: cuid(), label, text });
  persist();
  $("snippetLabel").value = "";
  $("snippetBody").value = "";
  renderSettings();
  toast("Snippet added.", "ok");
}
function deleteSnippet(id) { DB.snippets = DB.snippets.filter(s => s.id !== id); persist(); renderSettings(); }
function saveNotes() { DB.notes = $("apiNotes").value; persist(); toast("Notes saved.", "ok"); }

function exportData() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(DB, null, 2)], { type: "application/json" }));
  a.download = `solink-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("Backup exported.", "ok");
}

function importData(evt) {
  const f = evt.target.files[0];
  if (!f || f.size > 5 * 1024 * 1024) return toast("Invalid backup file.", "err");
  const r = new FileReader();
  r.onload = () => {
    try {
      const raw = JSON.parse(r.result);
      if (!raw || !Array.isArray(raw.posts)) throw new Error();
      DB = cleanDB(raw);
      persist();
      updateChrome();
      refreshActive();
      toast("Backup imported.", "ok");
    } catch { toast("Invalid JSON backup.", "err"); }
  };
  r.readAsText(f);
  evt.target.value = "";
}

function loadDemoData() {
  if ((DB.posts.length || DB.accounts.length) && !DB.isDemo && !confirm("Replace local data with sample data?")) return;
  DB = buildSampleWorkspace();
  persist();
  updateChrome();
  refreshActive();
  toast("Sample data loaded.", "ok");
}

function clearDemoData() {
  localStorage.removeItem(DB_KEY);
  DB = loadDB();
  persist();
  updateChrome();
  refreshActive();
  if (getKey()) syncNow(true);
  toast("Sample data cleared.");
}

function resetAll() {
  if (!confirm("Delete all local workspace data? Your API key will remain.")) return;
  localStorage.removeItem(DB_KEY);
  DB = loadDB();
  updateChrome();
  refreshActive();
  toast("Workspace reset.");
}

/* ---------- Events ---------- */
const ACTIONS = {
  go, newPost, clearCompose, cancelEdit, editPost, duplicatePost, composeForAccount, composeOnDate,
  openPost, closePostModal, openDayModal, closeDayModal, attemptPublish, deletePost,
  saveDraft, scheduleForLater, publishNow, selectAllAccounts, clearAllAccounts, removeVideo,
  insertSnippet, presetTime, setPreviewAccount, calShift, setCalFilter, setQueueTab,
  connectPlatform, disconnectAccount, syncNow: () => syncNow(false),
  openStatModal, closeStatModal, saveStat, deleteStat, exportStatsCsv,
  saveNotes, exportData, loadDemoData, clearDemoData, resetAll,
  toggleKeyVis, saveZernioKey, testZernio, clearZernioKey, saveApiBase, resetApiBase,
  addSnippet, deleteSnippet, toggleTheme, pickVideo: () => $("videoFile").click()
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el || !ACTIONS[el.dataset.act]) return;
  e.preventDefault();
  e.stopPropagation();
  ACTIONS[el.dataset.act](el.dataset.arg);
});

document.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset && t.dataset.pick) toggleAccount(t.dataset.pick);
  else if (t.id === "importFile") importData(e);
  else if (t.id === "videoFile") setVideoFile(t.files[0]);
  else if (t.id === "trendAcctFilter") renderTrend(t.value);
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape") document.querySelectorAll(".modal-bg.active").forEach(m => m.classList.remove("active"));
  if ((e.key === "Enter" || e.key === " ") && e.target.id === "drop") { e.preventDefault(); $("videoFile").click(); }
});

["postModalBg", "statModalBg", "dayModalBg"].forEach(id => {
  $(id).addEventListener("click", e => { if (e.target.id === id) $(id).classList.remove("active"); });
});

document.addEventListener("DOMContentLoaded", () => {
  applyTheme(getThemePref());
  document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => go(b.dataset.view)));

  $("caption").addEventListener("input", updateComposeMeta);
  ["postTitle", "mediaUrl"].forEach(i => $(i).addEventListener("input", updatePreview));
  ["visibility", "scheduleTime"].forEach(i => $(i).addEventListener("change", updatePreview));
  $("queueSearch").addEventListener("input", e => { state.queueQuery = e.target.value; renderQueue(); });

  const drop = $("drop");
  ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("drag"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("drag"); }));
  drop.addEventListener("drop", e => {
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (f && (!f.type || f.type.startsWith("video/"))) setVideoFile(f);
    else if (f) toast("Drop a video file (MP4, MOV, WebM).", "err");
  });

  const q = new URLSearchParams(location.search);
  if (q.has("connected") || q.has("error")) {
    history.replaceState(null, "", location.pathname);
    toast(q.has("error") ? "Connection failed." : "Channel connected. Syncing…", q.has("error") ? "err" : "ok");
  }

  updateChrome();
  renderDashboard();
  if (q.has("connected") && !q.has("error")) { go("accounts"); syncNow(true); }
  else if (getKey()) syncNow(true);
});
