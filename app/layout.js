import "./globals.css";
import "./theme.css";
import "./case-intel.css";
import "./drafting.css";
import "./title-search.css";
import "./shell.css";
import "./workspace.css";
import "./dashboard.css";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/+$/, "");

export const metadata = {
  metadataBase: new URL(SITE),
  title: "LEXIFYI",
  description: "Legal practice management workspace",
  // Proves site ownership to Google Search Console and Bing Webmaster Tools
  // (Bing's index also feeds ChatGPT search and Copilot). Paste the codes
  // they give you into these environment variables.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-IN">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
