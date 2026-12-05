"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileStack, ArrowUpRight, Eye, PenLine } from "lucide-react";
import { getJson, editHref, TemplatePreviewModal } from "./templateBankShared";
import { useRouter, useSearchParams } from "next/navigation";
import {
  LANGUAGES,
  NATIVE_LANGUAGE_NAMES,
  PRACTICE_AREAS,
  categoryName,
  categoryDescription,
  translatePracticeArea,
  t,
} from "@/data/legalDrafts";
import { useLegalDrafts } from "./LegalDraftsContext";
import LegalDraftCard from "./LegalDraftCard";

const LANGUAGE_IDS = LANGUAGES.map((l) => l.id);

export default function LegalDraftsDirectoryWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { categories } = useLegalDrafts();
  const urlLanguage = searchParams.get("language");
  const initialLanguage = LANGUAGE_IDS.includes(urlLanguage) ? urlLanguage : "english";

  const [language, setLanguage] = useState(initialLanguage);
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [types, setTypes] = useState(null);
  const [hits, setHits] = useState([]);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    let live = true;
    setTypes(null);
    getJson(`/api/template-bank?lang=${language}`).then((j) => live && setTypes(j.data)).catch(() => live && setTypes([]));
    return () => { live = false; };
  }, [language]);

  useEffect(() => {
    const term = search.trim();
    if (term.length < 3) { setHits([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      getJson(`/api/template-bank?lang=${language}&q=${encodeURIComponent(term)}`).then((j) => live && setHits(j.data || [])).catch(() => {});
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [search, language]);
  const [practiceArea, setPracticeArea] = useState("");

  // Single source of truth for the selected language, persisted to the URL
  // (same useSearchParams/router.replace pattern already used by
  // CaseResearchWorkspace) so it survives navigating into a category page.
  function handleLanguageChange(next) {
    setLanguage(next);
    router.replace(`/legal-drafts${next !== "english" ? `?language=${next}` : ""}`, { scroll: false });
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return categories.filter((c) => {
      if (!c.languages.includes(language)) return false;
      if (practiceArea && c.practiceArea !== practiceArea) return false;
      if (term) {
        const name = categoryName(c, language).toLowerCase();
        const desc = categoryDescription(c, language).toLowerCase();
        if (!(name.includes(term) || desc.includes(term))) return false;
      }
      return true;
    });
  }, [categories, language, search, practiceArea]);

  const nativeLanguageLabel = NATIVE_LANGUAGE_NAMES[language];

  return (
    <div className="page">
      <div className="heading-row">
        <div>
          <h1 className="page-title">{t(language, "pageTitle")}</h1>
          <p className="page-subtitle">{t(language, "pageSubtitle")}</p>
        </div>
      </div>

      <div className="language-select">
        {LANGUAGES.map((l) => (
          <button
            key={l.id}
            type="button"
            className={`language-btn${language === l.id ? " active" : ""}`}
            onClick={() => handleLanguageChange(l.id)}
          >
            {l.label}
          </button>
        ))}
      </div>

      <section className="card">
        <div className="library-controls">
          <div className="search">
            <span>⌕</span>
            <input placeholder={t(language, "searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select value={practiceArea} onChange={(e) => setPracticeArea(e.target.value)} aria-label={t(language, "practiceArea")}>
            <option value="">{t(language, "allPracticeAreas")}</option>
            {PRACTICE_AREAS.map((p) => (
              <option key={p} value={p}>
                {translatePracticeArea(p, language)}
              </option>
            ))}
          </select>
        </div>
        <p className="library-summary">{t(language, "countLabel", filtered.length, nativeLanguageLabel)}</p>
      </section>

      {hits.length > 0 && (
        <section className="tb-section">
          <div className="tb-section-head"><h2>Templates matching “{search.trim()}”</h2><Link className="link" href={`/legal-drafts/type/all?language=${language}&q=${encodeURIComponent(search.trim())}`}>See all →</Link></div>
          <div className="tb-list">
            {hits.slice(0, 8).map((r) => (
              <div key={r.template_id} className="tb-row">
                <div className="tb-row-main"><b>{r.name}</b><span>{[r.builder_document || r.document_type, r.law_area].filter(Boolean).join(" · ")}</span></div>
                <button className="lx-btn ghost sm" onClick={() => setPreview(r.template_id)}><Eye size={14} /> Preview</button>
                <Link className="lx-btn sm" href={editHref(r.template_id)}><PenLine size={14} /> Edit template</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="tb-section-head"><h2>Formats</h2><span className="lx-muted">Ready documents you can preview, download or open in the Drafting Engine</span></div>
      {filtered.length ? (
        <div className="legal-draft-grid">
          {filtered.map((c) => (
            <LegalDraftCard category={c} language={language} key={c.id} />
          ))}
        </div>
      ) : (
        <div className="no-cases">
          <b>{t(language, "noResultsTitle")}</b>
          <span>{t(language, "noResultsBody")}</span>
        </div>
      )}

      <div className="tb-section-head" style={{ marginTop: 28 }}><h2>Templates by document type</h2><span className="lx-muted">{types ? `${types.reduce((a, x) => a + x.n, 0).toLocaleString("en-IN")} clause-built templates` : "Loading…"}</span></div>
      <div className="tb-type-grid">
        {(types || []).map((ty) => (
          <Link key={ty.doc_type} className="tb-type" href={`/legal-drafts/type/${encodeURIComponent(ty.doc_type)}?language=${language}`}>
            <span className="ic"><FileStack size={17} /></span>
            <span className="tx"><b>{ty.doc_type}</b><span>{ty.n} template{ty.n === 1 ? "" : "s"}{ty.law_area ? ` · ${ty.law_area}` : ""}</span></span>
            <ArrowUpRight size={14} className="go" />
          </Link>
        ))}
      </div>
      <TemplatePreviewModal id={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
