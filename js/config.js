// config.js — default API endpoint and optional in-browser proxy override.
// Leave default to talk to Zernio directly. If your browser blocks direct calls (CORS),
// deploy proxy/worker.js on Cloudflare (free) and either set it here or in Settings.
window.SOLINK_API_BASE = "https://zernio.com/api/v1";

function getApiBase() {
  try {
    const custom = localStorage.getItem("solink_api_base");
    if (custom && /^https:\/\/[^\s]+$/i.test(custom)) {
      return custom.replace(/\/+$/, "");
    }
  } catch (e) {}
  return String(window.SOLINK_API_BASE || "https://zernio.com/api/v1").replace(/\/+$/, "");
}
