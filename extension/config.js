// Lexifyi Filing Assistant — shared configuration (content scripts + side panel).
// Portal origins the extension recognises. Must match manifest.json
// "content_scripts.matches". Each entry maps to a portal key used by
// Lexifyi (lib/efiling/portals.js).
(function (root) {
  const LEX_CONFIG = {
    portals: [
      { key: "ecourts", label: "eCourts e-Filing", origin: "https://efiling.ecourts.gov.in", pathPrefix: "/" },
      // Development only: the synthetic practice portal served by a local
      // Lexifyi (npm run dev) at /efiling-test/portal.html.
      { key: "synthetic", label: "Practice portal (local)", origin: "http://localhost:3000", pathPrefix: "/efiling-test/" },
    ],
    // Sent with every API call so the server can ask for an upgrade (HTTP 426).
    apiVersion: 1,
    chunkSize: 2 * 1024 * 1024,
  };

  function portalForUrl(href) {
    let u;
    try {
      u = new URL(href);
    } catch {
      return null;
    }
    return LEX_CONFIG.portals.find((p) => u.origin === p.origin && u.pathname.startsWith(p.pathPrefix)) || null;
  }

  root.LEX_CONFIG = LEX_CONFIG;
  root.lexPortalForUrl = portalForUrl;
  if (typeof module !== "undefined" && module.exports) module.exports = { LEX_CONFIG, portalForUrl };
})(typeof globalThis !== "undefined" ? globalThis : this);
