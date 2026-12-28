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
    // Maharashtra land-record portals for Title Search (landrecords.js). The advocate logs in,
    // solves the CAPTCHA and pays there; the extension only fills location fields and hands the
    // downloaded record back to Lexifyi. Must match manifest.json and lib/titleSearch/portals.js.
    landPortals: [
      { key: "satbara", label: "Mahabhumi Bhulekh (7/12 free view)", hosts: ["bhulekh.mahabhumi.gov.in", "mahabhulekh.maharashtra.gov.in"] },
      { key: "dsatbara", label: "Digitally signed 7/12 (Mahabhumi)", hosts: ["digitalsatbara.mahabhumi.gov.in"] },
      { key: "igr_free", label: "IGR Index-II free search", hosts: ["freesearchigrservice.maharashtra.gov.in"] },
      { key: "igr_paid", label: "IGR eSearch (paid)", hosts: ["esearchigr.maharashtra.gov.in"] },
    ],
    // Lexifyi web origins allowed to ask the extension to open a portal (besides the paired baseUrl).
    appOrigins: ["https://lexifyi.com", "https://www.lexifyi.com", "http://localhost:3000"],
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

  function landPortalForUrl(href) {
    let u;
    try {
      u = new URL(href);
    } catch {
      return null;
    }
    if (u.protocol !== "https:") return null;
    return LEX_CONFIG.landPortals.find((p) => p.hosts.includes(u.hostname)) || null;
  }

  root.LEX_CONFIG = LEX_CONFIG;
  root.lexLandPortalForUrl = landPortalForUrl;
  root.lexPortalForUrl = portalForUrl;
  if (typeof module !== "undefined" && module.exports) module.exports = { LEX_CONFIG, portalForUrl, landPortalForUrl };
})(typeof globalThis !== "undefined" ? globalThis : this);
