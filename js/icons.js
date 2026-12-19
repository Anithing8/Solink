// icons.js — crisp inline SVG platform icons & UI helpers (100% CSP-safe, zero external assets).

function platformSvg(zplatform, size = 15) {
  const p = String(zplatform || "").toLowerCase();
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"`;
  switch (p) {
    case "youtube":
      return `<svg ${s}><rect x="2" y="5" width="20" height="14" rx="4" stroke="currentColor" stroke-width="2"/><path d="M10 9l5 3-5 3V9z" fill="currentColor"/></svg>`;
    case "instagram":
      return `<svg ${s}><rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"/></svg>`;
    case "twitter":
    case "x":
      return `<svg ${s}><path d="M4 4l16 16M20 4L4 20" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case "tiktok":
      return `<svg ${s}><path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5c.4 0 .8.07 1.15.2M14 4c.8 2.4 2.7 4 5 4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case "linkedin":
      return `<svg ${s}><rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" stroke-width="2"/><path d="M8 11v6M8 8v.1M12 17v-6c0-1.1.9-2 2-2s2 .9 2 2v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    case "facebook":
      return `<svg ${s}><path d="M14 4h3v4h-3v12h-4V8H7V4h3V3a4 4 0 0 1 4-4z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 3)"/></svg>`;
    case "threads":
      return `<svg ${s}><path d="M12 21a9 9 0 1 0-9-9c0 3.4 1.9 6.3 5 7.7M15.5 11.5c0-2.2-1.6-3.5-3.5-3.5s-3.5 1.3-3.5 3.5 1.5 3.5 3.5 3.5c2 0 3.5-1.2 3.5-3.5v2.5c0 1.4 1 2 2 2s2-.8 2-2.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`;
    case "pinterest":
      return `<svg ${s}><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M10 19l1.8-7.5M9.5 12.5c0-2 1.3-3.5 3-3.5 1.7 0 2.7 1.2 2.7 2.8 0 1.8-1.1 3.2-2.5 3.2-.8 0-1.3-.4-1.5-1" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`;
    default:
      return `<svg ${s}><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2"/><path d="M8 12h8M12 8v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
}
