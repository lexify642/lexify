import {
  LayoutDashboard, FolderKanban, MessagesSquare, Users, FileText, CalendarDays, ListChecks, FileUp,
  BookOpenText, BookA, ShieldAlert, FileStack, Puzzle, Scale, PenLine, Sparkles, UserRoundSearch, LandPlot,
  Library, ClipboardCheck, ShieldCheck, Gavel, MessageCircleQuestion, Handshake, FileSearch,
} from "lucide-react";

// Every feature of the workspace, in the order the sidebar lists them.
export const FEATURE_GROUPS = [
  {
    key: "practice", label: "Practice", tint: "#4f46e5",
    items: [
      { key: "cases", href: "/cases", icon: FolderKanban, label: "Matters", desc: "Each matter is a briefcase: interview, health check, drafts, documents, hearings, fees and filings." },
      { key: "clients", href: "/clients", icon: Users, label: "Clients", desc: "Client directory with every matter, payment and message in one place." },
      { key: "calendar", href: "/calendar", icon: CalendarDays, label: "Calendar", desc: "Hearings, appointments and limitation dates." },
      { key: "task", href: "/tasks", icon: ListChecks, label: "Tasks", desc: "Assign, track and close work across the team." },
      { key: "chat", href: "/chat", icon: MessagesSquare, label: "Communication", desc: "Team and client conversations, linked to matters." },
      { key: "documents", href: "/documents", icon: FileText, label: "Documents", desc: "Every uploaded file, tagged to a matter, client or task." },
      { key: "efiling", href: "/efiling", icon: FileUp, label: "E-Filing", desc: "Prepare, file and track e-filings and defects." },
    ],
  },
  {
    key: "research", label: "Research & Analysis", tint: "#7b3fe4",
    items: [
      { key: "research", href: "/library", icon: Library, label: "Legal Research", desc: "Search everything, case law of the Supreme Court and all High Courts, Ask, Case Intelligence, Bare Acts and offences." },
      { key: "arbitration", href: "/library/arbitration", icon: Handshake, label: "Arbitration", desc: "Deadlines under the 1996 Act, an arbitration clause builder and cases by question." },
      { key: "title-search", href: "/title-search", icon: LandPlot, label: "Title Search", desc: "Official-portal search, Index-II / 7/12 reading, chain of title and the title report." },
      { key: "dictionary", href: "/library/dictionary", icon: BookA, label: "Law Dictionary", desc: "Legal terms and maxims with Hindi, Marathi and Gujarati equivalents." },
      { key: "fees", href: "/library/fees", icon: Scale, label: "Court Fee & Limitation", desc: "Court-fee slabs, limitation periods, linked to the matter and client." },
      { key: "judges", href: "/library/judges", icon: UserRoundSearch, label: "Judge Analytics", desc: "Benches and outcome patterns of Supreme Court judges." },
    ],
  },
  {
    key: "drafting", label: "Drafting", tint: "#b8892d",
    items: [
      { key: "drafting", href: "/drafting", icon: PenLine, label: "Drafting Engine", desc: "Guided drafts plus a full Word editor, with clause alternatives for every paragraph." },
      { key: "legal-drafts", href: "/legal-drafts", icon: FileStack, label: "Template Bank", desc: "Thousands of templates in 4 languages — open any of them in the Drafting Engine." },
      { key: "lx-clauses", href: "/library/clauses", icon: Puzzle, label: "Clause Bank", desc: "Search clauses by language, category and risk; swap them into any draft." },
      { key: "document-review", href: "/drafting/check", icon: FileSearch, label: "Document Review", desc: "Finds missing clauses, risky wording and the timeline in any contract or document." },
      { key: "reviews", href: "/drafting/reviews", icon: ClipboardCheck, label: "Draft Reviews", desc: "Drafts sent for review, comments and approvals." },
    ],
  },
];

export const ADMIN_ITEM = { key: "admin", href: "/admin", icon: ShieldCheck, label: "Admin Panel", desc: "Add, edit and delete every table in the database, by Excel or by form." };
export const DASHBOARD_ITEM = { key: "dashboard", href: "/", icon: LayoutDashboard, label: "Dashboard" };

// Case Intelligence, Research Home, Bare Acts and the Element Library are one feature —
// "Legal Research" — with these tabs.
export const RESEARCH_TABS = [
  { key: "search", href: "/library", icon: Library, label: "Search everything" },
  { key: "case-law", href: "/library/case-law", icon: Gavel, label: "Case Law" },
  { key: "ask", href: "/library/ask", icon: MessageCircleQuestion, label: "Ask" },
  { key: "intelligence", href: "/intelligence", icon: Sparkles, label: "Case Intelligence" },
  { key: "acts", href: "/library/acts", icon: BookOpenText, label: "Bare Acts" },
  { key: "offences", href: "/library/offences", icon: ShieldAlert, label: "Offences & Elements" },
];

export function researchTabForPath(pathname) {
  if (pathname.startsWith("/intelligence")) return "intelligence";
  if (pathname.startsWith("/library/case-law") || pathname.startsWith("/library/judgments")) return "case-law";
  if (pathname.startsWith("/library/ask")) return "ask";
  if (pathname.startsWith("/library/acts") || pathname.startsWith("/library/sections")) return "acts";
  if (pathname.startsWith("/library/offences")) return "offences";
  if (pathname === "/library" || pathname.startsWith("/library/search")) return "search";
  return null;
}

export const ALL_FEATURES = FEATURE_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.key, tint: g.tint })));

export function activeKeyForPath(pathname) {
  if (pathname === "/") return "dashboard";
  const lib = pathname.match(/^\/library\/?([a-z-]*)/);
  if (lib) {
    const seg = lib[1];
    if (!seg || ["search", "case-law", "judgments", "ask", "acts", "sections", "offences"].includes(seg)) return "research";
    if (seg === "clauses") return "lx-clauses";
    return seg;
  }
  const map = [["/intelligence", "research"], ["/title-search", "title-search"], ["/drafting/reviews", "reviews"], ["/drafting/check", "document-review"], ["/drafting", "drafting"], ["/cases", "cases"],
    ["/calendar", "calendar"], ["/appointments", "calendar"], ["/chat", "chat"], ["/tasks", "task"], ["/clients", "clients"], ["/documents", "documents"],
    ["/efiling", "efiling"], ["/legal-drafts", "legal-drafts"], ["/admin", "admin"]];
  for (const [p, k] of map) if (pathname.startsWith(p)) return k;
  return null;
}

export function featureForPath(pathname) {
  const k = activeKeyForPath(pathname);
  if (k === "admin") return ADMIN_ITEM;
  return ALL_FEATURES.find((f) => f.key === k) || null;
}
