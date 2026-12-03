"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { PARTY_FIELDS, CASE_FIELDS, COURT_FIELDS, ADVOCATE_FIELDS, emptyParty } from "@/lib/efiling/pack";
import { Card } from "@/components/library/ui";
import { ConfigInput, Field } from "./bits";

function Section({ title, fields, value, onChange, disabled }) {
  return (
    <Card title={title}>
      <div className="ef-form">
        {fields.map((f) => (
          <Field key={f.key} label={f.label} required={f.required} wide={f.type === "textarea"}>
            <ConfigInput field={f} value={value[f.key]} disabled={disabled} onChange={(v) => onChange({ ...value, [f.key]: v })} />
          </Field>
        ))}
      </div>
    </Card>
  );
}

function move(list, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const next = list.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function PartyList({ title, role, parties, onChange, disabled }) {
  const update = (i, party) => onChange(parties.map((p, idx) => (idx === i ? party : p)));
  return (
    <Card title={title} count={parties.length}>
      {parties.map((p, i) => (
        <div className="ef-party" key={i}>
          <div className="ef-party-head">
            <b>
              {role} {i + 1}
              {p.name ? ` · ${p.name}` : ""}
            </b>
            <div className="ef-actions">
              <button type="button" className="lx-btn ghost sm" onClick={() => onChange(move(parties, i, -1))} disabled={disabled || i === 0} aria-label="Move up">
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className="lx-btn ghost sm"
                onClick={() => onChange(move(parties, i, 1))}
                disabled={disabled || i === parties.length - 1}
                aria-label="Move down"
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                className="lx-btn ghost sm"
                onClick={() => onChange(parties.filter((_, idx) => idx !== i))}
                disabled={disabled || parties.length === 1}
                aria-label={`Remove ${role} ${i + 1}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          <div className="ef-form">
            {PARTY_FIELDS.filter((f) => f.key !== "designation" || p.kind === "organisation").map((f) => (
              <Field key={f.key} label={f.label} required={f.required} wide={f.type === "textarea"}>
                <ConfigInput field={f} value={p[f.key]} disabled={disabled} onChange={(v) => update(i, { ...p, [f.key]: v })} />
              </Field>
            ))}
          </div>
        </div>
      ))}
      <button type="button" className="lx-btn ghost sm" onClick={() => onChange([...parties, emptyParty()])} disabled={disabled}>
        <Plus size={14} /> Add {role.toLowerCase()}
      </button>
    </Card>
  );
}

function ActsList({ acts, onChange, disabled }) {
  return (
    <Card title="Acts & sections" count={acts.length}>
      {acts.length === 0 && <p className="lx-muted" style={{ marginTop: 0 }}>No Act added yet.</p>}
      {acts.map((a, i) => (
        <div key={i} className="ef-actions" style={{ marginBottom: 8 }}>
          <input
            className="lx-input grow"
            placeholder="Act (as listed on the portal), e.g. Code of Civil Procedure, 1908"
            value={a.act}
            disabled={disabled}
            onChange={(e) => onChange(acts.map((x, idx) => (idx === i ? { ...x, act: e.target.value } : x)))}
          />
          <input
            className="lx-input"
            style={{ width: 160 }}
            placeholder="Section(s)"
            value={a.section}
            disabled={disabled}
            onChange={(e) => onChange(acts.map((x, idx) => (idx === i ? { ...x, section: e.target.value } : x)))}
          />
          <button type="button" className="lx-btn ghost sm" onClick={() => onChange(acts.filter((_, idx) => idx !== i))} disabled={disabled} aria-label="Remove Act">
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <button type="button" className="lx-btn ghost sm" onClick={() => onChange([...acts, { act: "", section: "" }])} disabled={disabled}>
        <Plus size={14} /> Add Act
      </button>
    </Card>
  );
}

/**
 * Editor for filing_pack. Controlled: `pack` in, `onChange(nextPack)` out.
 */
export default function PackEditor({ pack, onChange, disabled }) {
  const set = (key) => (value) => onChange({ ...pack, [key]: value });
  return (
    <div className="lx-grid" style={{ gap: 16 }}>
      <p className="lx-note info" style={{ margin: 0 }}>
        Pre-filled from the matter. Edit names and spellings exactly as they should appear on the portal — this copy is used only for this filing and never
        changes the matter. Don&apos;t enter Aadhaar numbers here; type them on the portal yourself.
      </p>
      <Section title="Court" fields={COURT_FIELDS} value={pack.court} onChange={set("court")} disabled={disabled} />
      <Section title="Case details" fields={CASE_FIELDS} value={pack.case} onChange={set("case")} disabled={disabled} />
      <PartyList title="Petitioners / plaintiffs" role="Petitioner" parties={pack.petitioners} onChange={set("petitioners")} disabled={disabled} />
      <PartyList title="Respondents / defendants" role="Respondent" parties={pack.respondents} onChange={set("respondents")} disabled={disabled} />
      <ActsList acts={pack.acts} onChange={set("acts")} disabled={disabled} />
      <Section title="Advocate" fields={ADVOCATE_FIELDS} value={pack.advocate} onChange={set("advocate")} disabled={disabled} />
    </div>
  );
}
