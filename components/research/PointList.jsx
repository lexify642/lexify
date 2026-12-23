import Link from "next/link";
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { hrefFor } from "@/lib/library/links";

const ICON = { ok: CheckCircle2, miss: CircleAlert, warn: TriangleAlert, info: Info };

/** Findings as an open list: icon, short title, reason, then the wording it came from. */
export default function PointList({ items }) {
  return (
    <ul className="lx-list">
      {items.map((x, i) => {
        const Icon = ICON[x.level] || Info;
        return (
          <li key={i} className="rs-find">
            <Icon size={17} className={x.level} aria-hidden />
            <div>
              {x.label && <b>{x.label}</b>}
              {(x.why || x.text) && <p>{x.why || x.text}{x.caseId && <> <Link className="lx-link" style={{ color: "var(--blue)" }} href={hrefFor.judgment(x.caseId)}>{x.caseName || "See the case"}</Link></>}{x.sectionId && <> <Link style={{ color: "var(--blue)" }} href={hrefFor.section(x.sectionId)}>Read the section</Link></>}</p>}
              {x.quote && <blockquote className="rs-quote">{x.quote}</blockquote>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
