// OPTIONAL. Only needed if your browser blocks direct calls to Zernio (CORS).
// Deploy on Cloudflare Workers (free). It does NOT store your key: it forwards
// the Authorization header your browser sends, and only to zernio.com.
// Set ALLOWED_ORIGIN (Worker > Settings > Variables) to https://YOURNAME.github.io
const UPSTREAM = "https://zernio.com";
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const ok = origin === env.ALLOWED_ORIGIN;
    const cors = { "Access-Control-Allow-Origin": ok ? origin : "null", "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Vary": "Origin" };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    if (!ok || !url.pathname.startsWith("/api/v1/")) return new Response("Forbidden", { status: 403, headers: cors });
    const up = await fetch(UPSTREAM + url.pathname + url.search, {
      method: req.method, body: ["GET", "HEAD"].includes(req.method) ? undefined : req.body,
      headers: { Authorization: req.headers.get("Authorization") || "", "Content-Type": "application/json" } });
    return new Response(up.body, { status: up.status, headers: { ...cors, "Content-Type": up.headers.get("Content-Type") || "application/json" } });
  }
};
