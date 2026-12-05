"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, X, Search, UserPlus, Loader2, ShieldCheck } from "lucide-react";
import { fetchJson } from "@/lib/fetchJson";
import { useCurrentUser } from "@/components/auth/AuthProvider";
import { ROLE_OPTIONS, ROLE_LABELS } from "@/lib/roles";

const TABS = [["pending", "Waiting for approval"], ["active", "Active"], ["inactive", "Not active / rejected"], ["all", "All"]];

// Login approvals and roles. New emails that try to sign in arrive here as "Waiting for approval";
// the Admin role is what gives access to this admin panel.
export default function AdminUsersPage() {
  const me = useCurrentUser();
  const [users, setUsers] = useState(null);
  const [tab, setTab] = useState("pending");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [roleFor, setRoleFor] = useState({});
  const [invite, setInvite] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await fetchJson(`/api/admin/users?page=1&pageSize=100${q ? `&q=${encodeURIComponent(q)}` : ""}`);
      setUsers(data);
    } catch (e) { setErr(e.message); setUsers([]); }
  }, [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  async function patch(u, body) {
    setErr("");
    try {
      await fetchJson(`/api/admin/users/${u.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      load();
    } catch (e) { setErr(e.message); }
  }
  async function sendInvite(e) {
    e.preventDefault();
    try {
      await fetchJson("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(invite) });
      setInvite(null); load();
    } catch (x) { setErr(x.message); }
  }

  const list = (users || []).filter((u) => {
    const st = u.approval_status || "approved";
    if (tab === "pending") return st === "pending";
    if (tab === "active") return u.is_active;
    if (tab === "inactive") return !u.is_active && st !== "pending";
    return true;
  });
  const pending = (users || []).filter((u) => u.approval_status === "pending").length;

  return (
    <div className="ad-page">
      <div className="ad-head">
        <div><h1>Users &amp; Approvals</h1><p>Approve who can sign in, and choose each person&apos;s role. Only <b>Admin</b> can open this admin panel.</p></div>
        <div className="ad-head-acts"><button className="ad-btn" onClick={() => setInvite({ email: "", fullName: "", role: "staff" })}><UserPlus size={16} /> Add user</button></div>
      </div>
      <div className="ad-tabs">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}{k === "pending" && pending > 0 && <span className="ad-pill">{pending}</span>}</button>)}
      </div>
      <div className="ad-search"><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email…" /></div>
      {err && <div className="ad-alert">{err}</div>}
      {users === null ? <p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p> : !list.length ? <p className="ad-muted">{tab === "pending" ? "No one is waiting for approval." : "No users here."}</p> : (
        <div className="ad-list">
          {list.map((u) => {
            const st = u.approval_status || "approved";
            const role = roleFor[u.id] || u.role;
            const self = u.id === me.id;
            return (
              <div key={u.id} className="ad-item">
                <span className="ad-thumb">{(u.full_name || u.email).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                <div className="ad-item-main">
                  <div className="ad-item-title">{u.full_name || "—"} {u.role === "admin" && <ShieldCheck size={15} className="ad-gold" />}</div>
                  <div className="ad-item-sub"><span>{u.email}</span><span>{st === "pending" ? `Requested ${u.requested_at ? new Date(u.requested_at).toLocaleString("en-IN") : ""}` : `Since ${new Date(u.created_at).toLocaleDateString("en-IN")}`}</span></div>
                </div>
                <select className="ad-select" value={role} disabled={self} onChange={(e) => (st === "pending" ? setRoleFor({ ...roleFor, [u.id]: e.target.value }) : patch(u, { role: e.target.value }))}>
                  {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}{r === "admin" ? " (admin panel)" : ""}</option>)}
                </select>
                {st === "pending" ? (
                  <>
                    <button className="ad-btn ghost danger" onClick={() => patch(u, { approvalStatus: "rejected" })}><X size={15} /> Reject</button>
                    <button className="ad-btn" onClick={() => patch(u, { approvalStatus: "approved", role })}><Check size={15} /> Approve</button>
                  </>
                ) : (
                  <label className="ad-switch" title={self ? "You cannot deactivate yourself" : ""}>
                    <input type="checkbox" checked={!!u.is_active} disabled={self} onChange={(e) => patch(u, e.target.checked ? { approvalStatus: "approved", isActive: true } : { isActive: false })} />
                    <span />{u.is_active ? "Can sign in" : "Blocked"}
                  </label>
                )}
              </div>
            );
          })}
        </div>
      )}
      {invite && (
        <div className="dm-modal-back" onClick={() => setInvite(null)} role="presentation">
          <form className="dm-modal" onClick={(e) => e.stopPropagation()} onSubmit={sendInvite} style={{ maxWidth: 520 }}>
            <header><h3>Add a user</h3><button type="button" className="lx-btn ghost sm" onClick={() => setInvite(null)}><X size={14} /></button></header>
            <div className="dm-form" style={{ gridTemplateColumns: "1fr" }}>
              <label className="dm-field"><span>Full name</span><input className="lx-input" required value={invite.fullName} onChange={(e) => setInvite({ ...invite, fullName: e.target.value })} /></label>
              <label className="dm-field"><span>Email</span><input className="lx-input" type="email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} /></label>
              <label className="dm-field"><span>Role</span><select className="lx-select" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>{ROLE_OPTIONS.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></label>
            </div>
            <footer><button className="lx-btn">Add user</button></footer>
          </form>
        </div>
      )}
    </div>
  );
}
