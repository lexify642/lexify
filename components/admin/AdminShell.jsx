"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Newspaper, BookOpenText, ShieldAlert, BookA, Puzzle, FileStack, PenLine, Scale, Timer, Users, Database, ArrowLeft, LogOut } from "lucide-react";
import { LOGO_URL } from "@/lib/brand";
import { useCurrentUser, useSignOut } from "@/components/auth/AuthProvider";

const NAV = [
  { group: null, items: [{ href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true }] },
  { group: "Content", items: [
    { href: "/admin/c/blog", label: "Blog", icon: Newspaper },
    { href: "/admin/c/acts", label: "Bare Acts", icon: BookOpenText },
    { href: "/admin/c/elements", label: "Element Library", icon: ShieldAlert },
    { href: "/admin/c/dictionary", label: "Law Dictionary", icon: BookA },
    { href: "/admin/c/clauses", label: "Clause Bank", icon: Puzzle },
    { href: "/admin/templates", label: "Template Bank", icon: FileStack },
    { href: "/admin/engines", label: "Drafting Engines", icon: PenLine },
    { href: "/admin/c/fees", label: "Court Fee", icon: Scale },
    { href: "/admin/c/limitation", label: "Limitation", icon: Timer },
  ] },
  { group: "People", items: [{ href: "/admin/users", label: "Users & Approvals", icon: Users }] },
  { group: "Data", items: [{ href: "/admin/data", label: "All tables", icon: Database }] },
];

// Separate admin interface (no website top bar): white sidebar + wide content, like a CMS.
export default function AdminShell({ children }) {
  const path = usePathname();
  const me = useCurrentUser();
  const signOut = useSignOut();
  return (
    <div className="ad-shell">
      <aside className="ad-side">
        <Link href="/admin" className="ad-brand"><span className="ad-logo"><img src={LOGO_URL} alt="" /></span><span><b>LEXIFYI</b><small>Admin panel</small></span></Link>
        <nav>
          {NAV.map((g, i) => (
            <div key={i} className="ad-group">
              {g.group && <div className="ad-group-lab">{g.group}</div>}
              {g.items.map((it) => {
                const on = it.exact ? path === it.href : path.startsWith(it.href);
                return <Link key={it.href} href={it.href} className={`ad-link${on ? " on" : ""}`}><it.icon size={16} /> {it.label}</Link>;
              })}
            </div>
          ))}
        </nav>
        <div className="ad-side-foot">
          <Link href="/" className="ad-link"><ArrowLeft size={16} /> Back to website</Link>
          <button type="button" className="ad-link" onClick={signOut}><LogOut size={16} /> Sign out <small>{me?.name}</small></button>
        </div>
      </aside>
      <main className="ad-main">{children}</main>
    </div>
  );
}
