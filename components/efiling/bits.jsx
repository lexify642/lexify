"use client";

import { AlertTriangle, Bell, Info } from "lucide-react";
import { statusMeta } from "@/lib/efiling/portals";

export function StatusBadge({ status }) {
  const m = statusMeta(status);
  return <span className={`lx-badge ${m.tone}`}>{m.label}</span>;
}

export function Field({ label, required, children, wide, hint }) {
  return (
    <label className={`ef-field${wide ? " wide" : ""}`}>
      <span>
        {label}
        {required && <span className="req">*</span>}
      </span>
      {children}
      {hint && <span style={{ fontSize: 11.5 }}>{hint}</span>}
    </label>
  );
}

// Renders one config-driven input (see PARTY_FIELDS etc. in lib/efiling/pack.js).
export function ConfigInput({ field, value, onChange, disabled }) {
  if (field.type === "select") {
    return (
      <select className="lx-select" value={value ?? ""} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {field.options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    );
  }
  if (field.type === "textarea") {
    return <textarea className="lx-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} disabled={disabled} rows={2} />;
  }
  if (field.type === "checkbox") {
    return (
      <span className="ef-check">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} disabled={disabled} /> Yes
      </span>
    );
  }
  return (
    <input
      className="lx-input"
      type={field.type === "date" ? "date" : "text"}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    />
  );
}

export function Reminders({ items }) {
  if (!items?.length) return null;
  return (
    <div>
      {items.map((r, i) => (
        <div key={i} className={`ef-reminder ${r.level}`}>
          {r.level === "urgent" ? <AlertTriangle size={16} /> : r.level === "due" ? <Bell size={16} /> : <Info size={16} />}
          <span>{r.text}</span>
        </div>
      ))}
    </div>
  );
}
