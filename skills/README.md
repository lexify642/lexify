# Open-source skills used by Lexifyi

These folders are copies of open-source agent skills that Lexifyi features build on. Each keeps its
own licence file; keep them with any copy and credit the authors.

| Folder | Source | Licence | Used by |
|---|---|---|---|
| `wolfgang-rush/indian-property-drafting/` | https://github.com/Wolfgangrush/indian-property-drafting-litigation (commit f3b00e1) — only the Title Investigation Report skill, the shared property base and common rules, and the Maharashtra and Gujarat state settings | MIT, (c) 2026 Rushikesh R. Mahajan (Wolfgang Rush) | Title Search → Report → *Title Investigation Report (15-part)* (`lib/titleSearch/tir.js`) and the optional AI drafting route (`app/api/title-search/tir-ai`) |
| `property-deep-dive/countries/in/playbook.md` | https://github.com/soreavis/property-deep-dive (commit 5521d73) — India playbook only | MIT, (c) 2026 Julian Soreavis | Reference checklist kept for advocates and future features (foreign-buyer / NRI rules, stamp duty, RERA, POA sales); not yet used in code |

Not included: the "real-estate-orchestrator" agent listed on sharedcontext.ai — its page names no
licence or source repository, so it cannot be copied. Lexifyi has its own approval step instead: a
Title Investigation Report stays marked DRAFT until the reporting advocate ticks the checks and
approves it.

Everything these skills say about law (sections, case names, practice periods) must be checked by the
advocate before a report is issued. They produce drafts for advocate review, not legal advice.
