import Link from "next/link";
import { LOGO_URL } from "@/lib/brand";
import { SITE_NAME, SITE_TAGLINE, siteUrl, abs } from "@/lib/public/site";
import { JsonLd } from "@/components/public/PublicUi";
import "./public.css";

// The public website: everything here is readable without a login, so
// Google, Bing and AI search tools (ChatGPT, Perplexity, Gemini, Claude) can
// index it. The staff workspace lives under app/(app) and stays private.
export const metadata = {
  title: { default: `${SITE_NAME}: ${SITE_TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description: "Free bare acts of India section by section (BNS, BNSS, BSA, IPC, CrPC, CPC, Constitution), legal draft formats with drafting guides, and clear answers to everyday legal questions.",
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true, "max-snippet": -1, "max-image-preview": "large" },
};

export default function PublicLayout({ children }) {
  return (
    <div className="pb">
      <header className="pb-top">
        <div className="pb-wrap pb-top-in">
          <Link href="/" className="pb-brand"><span className="pb-logo"><img src={LOGO_URL} alt="" /></span>{SITE_NAME}</Link>
          <nav className="pb-nav">
            <Link href="/bare-acts">Bare Acts</Link>
            <Link href="/blog/category/drafting">Legal Drafts</Link>
            <Link href="/blog/category/law-questions">Law Q&amp;A</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/login" className="pb-btn sm">Sign in</Link>
          </nav>
        </div>
      </header>
      <main className="pb-wrap pb-main">{children}</main>
      <footer className="pb-foot">
        <div className="pb-wrap pb-foot-in">
          <div><b>{SITE_NAME}</b><p>{SITE_TAGLINE}.</p></div>
          <div className="pb-foot-links">
            <Link href="/bare-acts">All bare acts</Link>
            <Link href="/blog/category/drafting">Legal draft formats</Link>
            <Link href="/blog/category/bare-acts">Sections explained</Link>
            <Link href="/blog/category/law-questions">Law questions</Link>
          </div>
        </div>
      </footer>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "Organization", "@id": `${siteUrl()}/#org`, name: SITE_NAME, url: abs("/"), logo: LOGO_URL },
            { "@type": "WebSite", "@id": `${siteUrl()}/#site`, name: SITE_NAME, url: abs("/"), publisher: { "@id": `${siteUrl()}/#org` }, inLanguage: "en-IN" },
          ],
        }}
      />
    </div>
  );
}
