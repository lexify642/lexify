"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, X, ChevronDown, Briefcase, BookOpen, PenTool } from "lucide-react";
import { FEATURE_GROUPS, ADMIN_ITEM, DASHBOARD_ITEM, activeKeyForPath } from "./navItems";
import { LOGO_URL } from "@/lib/brand";
import { useCurrentUser, useSignOut } from "@/components/auth/AuthProvider";
import { ROLE_LABELS } from "@/lib/roles";

export const SIDEBAR_EVENT = "lx:sidebar";

// Opens the sidebar on phones (it is always shown on wider screens).
export function openSidebar() {
  window.dispatchEvent(new CustomEvent(SIDEBAR_EVENT));
}


function NavLink({ item, active }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} className={`sb-link${active ? " on" : ""}`} aria-current={active ? "page" : undefined}>
      <span className="sb-ic"><Icon size={17} strokeWidth={active ? 2.2 : 1.9} /></span>
      <span className="sb-tx">{item.label}</span>
    </Link>
  );
}

const GROUP_ICON = { practice: Briefcase, research: BookOpen, drafting: PenTool };

const CLOSED_KEY = "lx-sidebar-closed";
function readClosed() {
  try { return JSON.parse(localStorage.getItem(CLOSED_KEY) || "[]"); } catch { return []; }
}

// One dropdown per group. Every group starts open so all features are visible; a click
// folds it away, and the choice is remembered on this browser. The group holding the
// page you are on always stays open.
function Group({ group, items, active, closed, onToggle }) {
  const holdsActive = items.some((i) => i.key === active);
  const open = holdsActive || !closed;
  const Icon = GROUP_ICON[group.key];
  return (
    <div className={`sb-group${open ? " open" : ""}`}>
      <button type="button" className={`sb-group-btn${holdsActive ? " has-on" : ""}`} onClick={() => !holdsActive && onToggle(group.key)} aria-expanded={open}>
        <span className="sb-ic"><Icon size={17} /></span>
        <span className="sb-tx">{group.label}</span>
        <ChevronDown size={16} className="sb-caret" />
      </button>
      {open && (
        <div className="sb-sub">
          {items.map((i) => <NavLink key={i.key} item={i} active={active === i.key} />)}
        </div>
      )}
    </div>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const active = activeKeyForPath(pathname);
  const user = useCurrentUser();
  const signOut = useSignOut();
  // Remember which page the menu was opened on, so moving to another page closes it.
  const [openOn, setOpenOn] = useState(null);
  const open = openOn === pathname;
  const setOpen = (v) => setOpenOn(v ? pathname : null);
  const [closedGroups, setClosedGroups] = useState([]);
  useEffect(() => { setClosedGroups(readClosed()); }, []); // eslint-disable-line react-hooks/set-state-in-effect -- read the saved choice after mount
  function toggleGroup(key) {
    setClosedGroups((cur) => {
      const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
      try { localStorage.setItem(CLOSED_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });
  }
  const initials = (user?.name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const handle = (user?.email || "").split("@")[0];

  useEffect(() => {
    const show = () => setOpenOn(window.location.pathname);
    const esc = (e) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener(SIDEBAR_EVENT, show);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener(SIDEBAR_EVENT, show); window.removeEventListener("keydown", esc); };
  }, []);

  return (
    <>
      <div className={`sb-scrim${open ? " show" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`sb${open ? " open" : ""}`} aria-label="Main navigation">
        <div className="sb-brand">
          <Link href="/" className="sb-home" aria-label="LEXIFYI dashboard"><img src={LOGO_URL} alt="" /><span>LEXIFYI</span></Link>
          <button type="button" className="sb-close" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>

        <Link href="/" className={`sb-profile${active === "dashboard" ? " on" : ""}`} title="Dashboard">
          <span className="sb-avatar">{initials}</span>
          <span className="sb-who">
            <b title={user?.name}>{user?.name}</b>
            <small>{ROLE_LABELS[user?.role] || (handle ? `@${handle}` : "")}</small>
          </span>
        </Link>

        <nav className="sb-nav">
          <NavLink item={DASHBOARD_ITEM} active={active === "dashboard"} />
          {FEATURE_GROUPS.map((g) => (
            <Group key={g.key} group={g} active={active} closed={closedGroups.includes(g.key)} onToggle={toggleGroup}
              items={g.key === "practice" && user?.role === "admin" ? [...g.items, ADMIN_ITEM] : g.items} />
          ))}
        </nav>

        <div className="sb-foot">
          <button type="button" className="sb-link sb-logout" onClick={signOut}>
            <span className="sb-ic"><LogOut size={17} /></span>
            <span className="sb-tx">Log Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
