"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, LogOut, LayoutDashboard, LayoutGrid, ChevronRight, X } from "lucide-react";
import { FEATURE_GROUPS, ADMIN_ITEM, featureForPath } from "./navItems";
import { LOGO_URL } from "@/lib/brand";
import { useCurrentUser, useSignOut } from "@/components/auth/AuthProvider";
import { openCommandPalette } from "@/components/library/CommandPalette";

export default function Topbar({ leftSlot, children }) {
  const pathname = usePathname();
  const feature = featureForPath(pathname);
  const onDashboard = pathname === "/";
  const currentUser = useCurrentUser();
  const signOut = useSignOut();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  const initials = (currentUser?.name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  useEffect(() => { setMenu(false); }, [pathname]);
  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (e.key === "Escape") setMenu(false); };
    const out = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    window.addEventListener("keydown", close);
    window.addEventListener("mousedown", out);
    return () => { window.removeEventListener("keydown", close); window.removeEventListener("mousedown", out); };
  }, [menu]);

  return (
    <header className="topbar lx-topbar">
      <Link className="topbar-brand" href="/" aria-label="LEXIFYI dashboard">
        <img className="brand-logo" src={LOGO_URL} alt="" />
        <span>LEXIFYI</span>
      </Link>
      {!onDashboard && (
        <Link href="/" className="lx-dash-btn" title="Back to Dashboard">
          <LayoutDashboard size={15} /> <span>Dashboard</span>
        </Link>
      )}
      {feature && (
        <span className="lx-crumb-now"><ChevronRight size={14} />{feature.label}</span>
      )}
      <div className="lx-top-mid">
        {leftSlot || (
          <button type="button" className="lx-top-search" onClick={openCommandPalette} aria-label="Search">
            <Search size={15} /> <span>Search Acts, sections, terms, templates…</span> <span className="lx-kbd">Ctrl K</span>
          </button>
        )}
      </div>
      <div className="top-actions">
        {children}
        <div className="lx-apps" ref={menuRef}>
          <button type="button" className="lx-apps-btn" onClick={() => setMenu((m) => !m)} aria-expanded={menu} title="All features">
            <LayoutGrid size={16} /> <span>All features</span>
          </button>
          {menu && (
            <div className="lx-apps-pop" role="menu">
              <div className="lx-apps-head"><b>All features</b><button type="button" onClick={() => setMenu(false)} aria-label="Close"><X size={15} /></button></div>
              <div className="lx-apps-cols">
                {FEATURE_GROUPS.map((g) => (
                  <div key={g.key}>
                    <div className="lx-apps-group">{g.label}</div>
                    {g.items.map((i) => (
                      <Link key={i.key} href={i.href} className={`lx-apps-item${feature?.key === i.key ? " on" : ""}`} role="menuitem">
                        <span className="ic" style={{ color: g.tint, background: g.tint + "14" }}><i.icon size={15} /></span>{i.label}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
              {currentUser.role === "admin" && (
                <Link href={ADMIN_ITEM.href} className="lx-apps-admin"><ADMIN_ITEM.icon size={15} /> Admin Panel</Link>
              )}
            </div>
          )}
        </div>
        <span className="topbar-user-name" title={currentUser.email}>
          <span className="lx-avatar">{initials}</span> <span className="nm">{currentUser.name}</span>
        </span>
        <button type="button" className="lx-logout" onClick={signOut} title="Log out" aria-label="Log out">
          <LogOut size={15} />
        </button>
      </div>
    </header>
  );
}
