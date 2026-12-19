// api.js — talks to the Zernio API (https://docs.zernio.com) with your key.

class ZError extends Error {
  constructor(msg, code) {
    super(msg);
    this.code = code;
  }
}

async function zfetch(path, opts = {}) {
  const key = getKey();
  if (!key) throw new ZError("Add your Zernio API key in Settings first.", "nokey");
  const base = typeof getApiBase === "function" ? getApiBase() : String(window.SOLINK_API_BASE || "https://zernio.com/api/v1").replace(/\/+$/, "");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  let res;
  try {
    res = await fetch(base + path, {
      method: opts.method || "GET",
      signal: ctl.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json"
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
  } catch (e) {
    throw new ZError(
      e.name === "AbortError"
        ? "Zernio took too long to answer. Try again."
        : "Couldn't reach Zernio. If your connection is fine, your browser may be blocking direct calls (CORS). Deploy proxy/worker.js and set its URL in Settings.",
      "network"
    );
  } finally {
    clearTimeout(timer);
  }

  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const map = {
      401: "Zernio rejected the key. Check it in Settings.",
      403: "Your Zernio plan or key permissions don't allow this.",
      429: "Too many requests. Wait a minute and retry."
    };
    throw new ZError(String(data.error || data.message || map[res.status] || "Zernio error (HTTP " + res.status + ")").slice(0, 300), res.status);
  }
  return data;
}

const zAccounts = () => zfetch("/accounts");
const zCreatePost = body => zfetch("/posts", { method: "POST", body });
const zDeletePost = id => zfetch("/posts/" + encodeURIComponent(id), { method: "DELETE" });
const zDisconnect = id => zfetch("/accounts/" + encodeURIComponent(id), { method: "DELETE" });

async function zProfileId() {
  const d = await zfetch("/profiles");
  let p = (d.profiles || []).find(x => x.isDefault) || (d.profiles || [])[0];
  if (!p) {
    const c = await zfetch("/profiles", { method: "POST", body: { name: "SoLink" } });
    p = c.profile || c;
  }
  return p._id || p.id;
}

async function zConnectUrl(platform) {
  const profileId = await zProfileId();
  const back = location.origin + location.pathname + "?connected=" + platform;
  const d = await zfetch("/connect/" + encodeURIComponent(platform) + "?profileId=" + encodeURIComponent(profileId) + "&redirect_url=" + encodeURIComponent(back));
  if (!/^https:\/\//i.test(d.authUrl || "")) throw new ZError("Zernio didn't return a valid sign-in link.", "bad");
  return d.authUrl;
}

// Presigned upload: Zernio gives a one-time URL, the browser PUTs the file straight to it.
async function zUploadVideo(file, onProgress) {
  const type = file.type || "video/mp4";
  const p = await zfetch("/media/presign", {
    method: "POST",
    body: { filename: file.name.slice(0, 120), contentType: type }
  });
  if (!/^https:\/\//i.test(p.uploadUrl || "") || !/^https:\/\//i.test(p.publicUrl || "")) {
    throw new ZError("Zernio returned an unexpected upload link.", "bad");
  }
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", p.uploadUrl);
    x.setRequestHeader("Content-Type", type);
    x.upload.onprogress = e => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    x.onload = () => (x.status < 300 ? resolve() : reject(new ZError("Video upload failed (HTTP " + x.status + ").", "upload")));
    x.onerror = () => reject(new ZError("Video upload was blocked or interrupted. Try again, or paste a public video URL instead.", "upload"));
    x.send(file);
  });
  return p.publicUrl;
}

// Pull connected accounts from Zernio into the local cache.
async function syncAccounts() {
  const d = await zAccounts();
  const list = (d.accounts || []).filter(a => a && a._id && a.isActive !== false);
  const next = list.map(a => {
    const zplatform = String(a.platform || "").toLowerCase();
    const platform = PLATFORM_LABELS[zplatform] || zplatform;
    const old = DB.accounts.find(x => x.zid === a._id);
    return {
      id: old ? old.id : cuid(),
      zid: String(a._id),
      zplatform,
      profileId: String(a.profileId || ""),
      platform,
      handle: String(a.displayName || a.username || platform).slice(0, 100),
      followers: +(a.followersCount || a.followers || (old && old.followers) || 0),
      color: PLATFORM_COLORS[platform] || "#6366F1"
    };
  });
  DB.isDemo = false;
  DB.accounts = cleanDB({ accounts: next }).accounts;
  persist();
  return next.length;
}
