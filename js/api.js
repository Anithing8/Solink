// api.js — Zernio API client (https://docs.zernio.com)

class ZError extends Error {
  constructor(msg, code) {
    super(msg);
    this.code = code;
  }
}

async function zfetch(path, opts = {}) {
  const key = getKey();
  if (!key) throw new ZError("Add your Zernio API key in Settings first.", "nokey");

  const base = getApiBase();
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
        ? "Request timed out. Try again."
        : "Couldn't reach Zernio. If your network is fine, configure proxy/worker.js in Settings.",
      "network"
    );
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallback = {
      401: "Invalid API key. Check it in Settings.",
      403: "Your Zernio plan or key permissions don't allow this.",
      429: "Rate limit hit. Wait a moment and retry."
    }[res.status] || `Zernio error (HTTP ${res.status})`;
    throw new ZError(String(data.error || data.message || fallback).slice(0, 300), res.status);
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
  const d = await zfetch(`/connect/${encodeURIComponent(platform)}?profileId=${encodeURIComponent(profileId)}&redirect_url=${encodeURIComponent(back)}`);
  if (!/^https:\/\//i.test(d.authUrl || "")) throw new ZError("Invalid OAuth URL returned.", "bad");
  return d.authUrl;
}

async function zUploadVideo(file, onProgress) {
  const type = file.type || "video/mp4";
  const p = await zfetch("/media/presign", {
    method: "POST",
    body: { filename: file.name.slice(0, 120), contentType: type }
  });
  if (!/^https:\/\//i.test(p.uploadUrl || "") || !/^https:\/\//i.test(p.publicUrl || "")) {
    throw new ZError("Unexpected upload URL returned.", "bad");
  }
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", p.uploadUrl);
    x.setRequestHeader("Content-Type", type);
    x.upload.onprogress = e => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    x.onload = () => (x.status < 300 ? resolve() : reject(new ZError(`Upload failed (HTTP ${x.status}).`, "upload")));
    x.onerror = () => reject(new ZError("Upload interrupted. Try again or paste a public video URL.", "upload"));
    x.send(file);
  });
  return p.publicUrl;
}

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
      color: PLATFORM_COLORS[platform] || "#0F766E"
    };
  });
  DB.isDemo = false;
  DB.accounts = cleanDB({ accounts: next }).accounts;
  persist();
  return next.length;
}
