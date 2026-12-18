import { sectionChunks } from "@/lib/public/sitemapChunks";
import { abs } from "@/lib/public/site";

// Search engines and AI search / answer engines are all welcome on the public
// pages. The staff workspace sits behind a login anyway; Disallow keeps
// crawlers from wasting time on its redirects.
const PRIVATE = ["/api/", "/login", "/admin", "/cases", "/clients", "/chat", "/tasks", "/calendar", "/documents", "/draft", "/drafting", "/efiling", "/library", "/legal-drafts", "/intelligence", "/case-research", "/title-search", "/lexi-ai", "/reports", "/appointments", "/calculator", "/welcome"];
const PUBLIC = ["/", "/blog", "/bare-acts", "/llms.txt"];

// AI crawlers named explicitly, so the rules stay open even if a host or CDN
// adds a default block for "AI bots".
const AI_BOTS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User",           // OpenAI / ChatGPT search
  "ClaudeBot", "Claude-SearchBot", "Claude-User",      // Anthropic / Claude
  "PerplexityBot", "Perplexity-User",                  // Perplexity
  "Google-Extended", "GoogleOther",                    // Gemini / Google AI
  "Applebot", "Applebot-Extended",                     // Apple Intelligence / Siri
  "Bingbot", "MicrosoftPreview",                       // Bing + Copilot
  "meta-externalagent", "Amazonbot", "DuckAssistBot", "YouBot", "cohere-ai", "CCBot",
];

export const revalidate = 86400;

export default async function robots() {
  const chunks = await sectionChunks().catch(() => [[]]);
  return {
    rules: [
      { userAgent: "*", allow: PUBLIC, disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: PUBLIC, disallow: PRIVATE },
    ],
    sitemap: [abs("/sitemap.xml"), ...chunks.map((_, i) => abs(`/bare-acts-sections/sitemap/${i}.xml`))],
    host: abs("/"),
  };
}
