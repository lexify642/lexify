import {
  LayoutDashboard, FolderKanban, MessagesSquare, Users, FileText, BarChart3, CalendarDays, ListChecks, IndianRupee,
  Library, BookOpenText, LandPlot, Gavel, UserRoundSearch, BookA, ShieldAlert, FileStack, Puzzle, ArrowLeftRight, Scale, PenLine, Files, Sparkles,
  FileUp,
} from "lucide-react";

// Shared between the desktop Sidebar and the mobile BottomNav / Topbar pill row.
export const WORKSPACE_ITEMS = [
  { key: "dashboard", href: "/", icon: LayoutDashboard, label: "Dashboard" },
  { key: "cases", href: "/cases", icon: FolderKanban, label: "Matters" },
  { key: "clients", href: "/clients", icon: Users, label: "Clients" },
  { key: "calendar", href: "/calendar", icon: CalendarDays, label: "Calendar" },
  { key: "task", href: "/tasks", icon: ListChecks, label: "Tasks" },
  { key: "chat", href: "/chat", icon: MessagesSquare, label: "Communication" },
  { key: "documents", href: "/documents", icon: FileText, label: "Documents" },
  { key: "efiling", href: "/efiling", icon: FileUp, label: "E-Filing" },
  { key: "reports", href: "/reports", icon: BarChart3, label: "Reports" },
];

// The connected legal knowledge base (Supabase lx_* tables).
export const RESEARCH_ITEMS = [
  { key: "library", href: "/library", icon: Library, label: "Research Home" },
  { key: "intelligence", href: "/intelligence", icon: Sparkles, label: "Case Intelligence" },
  { key: "acts", href: "/library/acts", icon: BookOpenText, label: "Bare Acts" },
  { key: "judgments", href: "/library/judgments", icon: Gavel, label: "Judgments" },
  { key: "judges", href: "/library/judges", icon: UserRoundSearch, label: "Judges" },
  { key: "converter", href: "/library/converter", icon: ArrowLeftRight, label: "IPC → BNS Converter" },
  { key: "offences", href: "/library/offences", icon: ShieldAlert, label: "Element Library" },
  { key: "dictionary", href: "/library/dictionary", icon: BookA, label: "Law Dictionary" },
  { key: "fees", href: "/library/fees", icon: Scale, label: "Court Fee & Limitation" },
];

export const DRAFTING_ITEMS = [
  { key: "drafting", href: "/drafting", icon: PenLine, label: "Drafting Engine" },
  { key: "lx-templates", href: "/library/templates", icon: FileStack, label: "Template Bank" },
  { key: "lx-clauses", href: "/library/clauses", icon: Puzzle, label: "Clause Bank" },
  { key: "title-search", href: "/title-search", icon: LandPlot, label: "Title Search" },
  { key: "legal-drafts", href: "/legal-drafts", icon: Files, label: "Legal Drafts" },
  { key: "draft-editor", href: "/draft", icon: FileText, label: "Draft Editor" },
  { key: "lexi-ai", href: "/lexi-ai", icon: MessagesSquare, label: "Lexi AI" },
  { key: "calculator", href: "/calculator", icon: IndianRupee, label: "Fee Estimator" },
];

export const NAV_SECTIONS = [
  { key: "workspace", label: "Practice", items: WORKSPACE_ITEMS },
  { key: "research", label: "Research", items: RESEARCH_ITEMS },
  { key: "drafting", label: "Drafting", items: DRAFTING_ITEMS },
];

export function activeKeyForPath(pathname) {
  if (pathname === "/") return "dashboard";
  const lib = pathname.match(/^\/library\/?([a-z-]*)/);
  if (lib) {
    const seg = lib[1];
    if (!seg || seg === "search") return "library";
    if (seg === "acts" || seg === "sections") return "acts";
    if (seg === "templates") return "lx-templates";
    if (seg === "clauses") return "lx-clauses";
    return seg;
  }
  const map = [["/intelligence", "intelligence"], ["/title-search", "title-search"], ["/drafting", "drafting"], ["/cases", "cases"], ["/calendar", "calendar"], ["/appointments", "calendar"], ["/chat", "chat"], ["/tasks", "task"],
    ["/calculator", "calculator"], ["/case-research", "judgments"], ["/clients", "clients"], ["/documents", "documents"], ["/efiling", "efiling"], ["/reports", "reports"],
    ["/legal-drafts", "legal-drafts"], ["/draft/clauses", "lx-clauses"], ["/draft/templates", "lx-templates"], ["/draft", "draft-editor"],
    ["/lexi-ai", "lexi-ai"], ["/admin", "admin"]];
  for (const [p, k] of map) if (pathname.startsWith(p)) return k;
  return null;
}

// Mobile: BottomNav shows these four; everything else goes in the Topbar pill row.
const BOTTOM_NAV_KEYS = ["dashboard", "cases", "calendar", "task"];
export const MOBILE_PILL_ITEMS = NAV_SECTIONS.flatMap((s) => s.items).filter((i) => !BOTTOM_NAV_KEYS.includes(i.key));
