"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, X } from "lucide-react";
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

export default function Sidebar() {
  const pathname = usePathname();
  const active = activeKeyForPath(pathname);
  const user = useCurrentUser();
  const signOut = useSignOut();
  // Remember which page the menu was opened on, so moving to another page closes it.
  const [openOn, setOpenOn] = useState(null);
  const open = openOn === pathname;
  const setOpen = (v) => setOpenOn(v ? pathname : null);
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
          <img src={LOGO_URL} alt="" />
          <span>LEXIFYI</span>
          <button type="button" className="sb-close" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>

        <div className="sb-profile">
          <span className="sb-avatar">{initials}</span>
          <span className="sb-who">
            <b title={user?.name}>{user?.name}</b>
            <small>{ROLE_LABELS[user?.role] || (handle ? `@${handle}` : "")}</small>
          </span>
        </div>

        <nav className="sb-nav">
          <NavLink item={DASHBOARD_ITEM} active={active === "dashboard"} />
          {FEATURE_GROUPS.map((g) => (
            <div key={g.key} className="sb-group">
              <div className="sb-group-label">{g.label}</div>
              {g.items.map((i) => <NavLink key={i.key} item={i} active={active === i.key} />)}
            </div>
          ))}
        </nav>

        <div className="sb-foot">
          {user?.role === "admin" && <NavLink item={{ ...ADMIN_ITEM, label: "Admin Panel" }} active={active === "admin"} />}
          <button type="button" className="sb-link sb-logout" onClick={signOut}>
            <span className="sb-ic"><LogOut size={17} /></span>
            <span className="sb-tx">Log Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
