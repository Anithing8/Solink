// config.js — default API endpoint and optional local override.
window.SOLINK_API_BASE = "https://zernio.com/api/v1";

function getApiBase() {
  try {
    const custom = localStorage.getItem("solink_api_base");
    if (custom && /^https:\/\/[^\s]+$/i.test(custom)) return custom.replace(/\/+$/, "");
  } catch (e) {}
  return String(window.SOLINK_API_BASE || "https://zernio.com/api/v1").replace(/\/+$/, "");
}
