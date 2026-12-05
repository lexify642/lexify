// Server- and client-safe pieces of the Template Bank (no hooks, no "use client").
export const editHref = (id, extra = "") => `/drafting?mode=word&template=${encodeURIComponent(id)}${extra}`;

export function TemplateBody({ template }) {
  if (!template) return null;
  return (
    <article className="tb-doc">
      {template.clauses.map((c) => (
        <p key={c.clause_id} className={/title|heading/i.test(c.type || "") ? "tb-title" : ""}>{c.text}</p>
      ))}
      {!template.clauses.length && <p className="lx-muted">This template has no clause text yet.</p>}
    </article>
  );
}
