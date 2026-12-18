"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Newspaper, BookOpenText, ShieldAlert, BookA, Puzzle, FileStack, PenLine, Scale, Timer, Users, ArrowUpRight, Database } from "lucide-react";

const CARDS = [
  { href: "/admin/c/blog", t: "lx_blog_posts", label: "Blog", icon: Newspaper },
  { href: "/admin/c/acts", t: "lx_acts", label: "Bare Acts", icon: BookOpenText },
  { href: "/admin/c/elements", t: "lx_offences", label: "Element Library", icon: ShieldAlert },
  { href: "/admin/c/dictionary", t: "lx_terms", label: "Law Dictionary", icon: BookA },
  { href: "/admin/c/clauses", t: "lx_clauses", label: "Clause Bank", icon: Puzzle },
  { href: "/admin/templates", t: "lx_templates", label: "Template Bank", icon: FileStack },
  { href: "/admin/engines", t: null, label: "Drafting Engines", icon: PenLine, n: 76 },
  { href: "/admin/c/fees", t: "lx_fee_bands", label: "Court Fee", icon: Scale },
  { href: "/admin/c/limitation", t: "lx_limitation", label: "Limitation", icon: Timer },
  { href: "/admin/data", t: null, label: "All tables", icon: Database },
];

export default function AdminOverview() {
  const [info, setInfo] = useState(null);
  const [pending, setPending] = useState(0);
  useEffect(() => {
    fetch("/api/admin/db").then((r) => r.json()).then((j) => setInfo(Object.fromEntries((j.data?.tables || []).map((t) => [t.name, t.approxRows])))).catch(() => setInfo({}));
    fetch("/api/admin/users?page=1&pageSize=100").then((r) => r.json()).then((j) => setPending((j.data || []).filter((u) => u.approval_status === "pending").length)).catch(() => {});
  }, []);
  return (
    <div className="ad-page">
      <div className="ad-head"><div><h1>Admin panel</h1><p>Everything on the website comes from here. Choose what to manage.</p></div></div>
      {pending > 0 && (
        <Link href="/admin/users" className="ad-banner"><Users size={18} /> <b>{pending}</b> sign-in request{pending > 1 ? "s are" : " is"} waiting for your approval <ArrowUpRight size={15} /></Link>
      )}
      <div className="ad-tiles">
        {CARDS.map((c) => (
          <Link key={c.href} href={c.href} className="ad-tile">
            <span className="ic"><c.icon size={20} /></span>
            <b>{c.label}</b>
            <span>{c.t ? (info ? `${(info[c.t] || 0).toLocaleString("en-IN")} records` : "…") : c.n ? `${c.n} engines` : "Every table in the database"}</span>
            <ArrowUpRight size={15} className="go" />
          </Link>
        ))}
        <Link href="/admin/users" className="ad-tile">
          <span className="ic"><Users size={20} /></span><b>Users &amp; Approvals</b><span>{pending ? `${pending} waiting` : "Roles and sign-in access"}</span><ArrowUpRight size={15} className="go" />
        </Link>
      </div>
    </div>
  );
}
