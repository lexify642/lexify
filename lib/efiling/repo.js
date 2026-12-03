import "server-only";
import { buildChecklist } from "./checklist.js";
import { remindersForFiling, sortReminders } from "./reminders.js";
import { mapPortalLabel, statusMeta, STATUS_KEYS } from "./portals.js";
import { normalizePack } from "./pack.js";

// Data access shared by the web API (/api/efiling/*, cookie session + RLS)
// and the extension API (/api/ext/v1/*, service role after bearer auth).
// Every function takes the Supabase client to use as its first argument.
//
// Embeds name their foreign key explicitly (table!constraint): efiling_documents
// links filings, attachments and defects, so PostgREST would otherwise see
// several possible join paths and refuse the query as ambiguous.

export const BUCKET = "firm-files";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

const MATTER_COLUMNS = "id, display_no, number, parties, court, city, stage, registered_on, case_details, client_id";
const ATTACHMENT_COLUMNS = "id, name, size, mime_category, storage_path, uploaded_at, uploaded_by_name";

export function serializeDocument(row, signedUrl = null) {
  const a = row.attachment || {};
  return {
    id: row.id,
    attachmentId: row.attachment_id,
    docGroup: row.doc_group,
    label: row.label || "",
    sortOrder: row.sort_order,
    required: row.required,
    attachState: row.attach_state,
    attachedAt: row.attached_at,
    defectId: row.defect_id,
    name: a.name || "(file removed)",
    size: a.size || 0,
    mimeCategory: a.mime_category || "other",
    uploadedAt: a.uploaded_at || null,
    url: signedUrl,
  };
}

export function serializeEvent(row) {
  return {
    id: row.id,
    status: row.status,
    statusLabel: statusMeta(row.status).label,
    portalLabel: row.portal_label || "",
    source: row.source,
    note: row.note || "",
    by: row.created_by_name || "",
    at: row.created_at,
  };
}

export function serializeDefect(row) {
  return {
    id: row.id,
    description: row.description,
    portalRef: row.portal_ref || "",
    status: row.status,
    cureNote: row.cure_note || "",
    source: row.source,
    createdAt: row.created_at,
    curedAt: row.cured_at,
  };
}

export function serializeFiling(row, extra = {}) {
  const matter = extra.matter || row.matter || null;
  const base = {
    id: row.id,
    title: row.title || "",
    portal: row.portal,
    courtEstablishment: row.court_establishment || "",
    caseType: row.case_type || "",
    filingSide: row.filing_side,
    status: row.status,
    statusLabel: statusMeta(row.status).label,
    statusTone: statusMeta(row.status).tone,
    pack: normalizePack(row.filing_pack),
    efilingNo: row.efiling_no || "",
    portalStatusLabel: row.portal_status_label || "",
    submittedAt: row.submitted_at,
    lastSyncedAt: row.last_synced_at,
    ackAttachmentId: row.ack_attachment_id,
    deficitFeeAmount: row.deficit_fee_amount,
    deficitFeeDue: row.deficit_fee_due,
    defectDueDate: row.defect_due_date,
    cnr: row.cnr || "",
    registrationNo: row.registration_no || "",
    registeredOn: row.registered_on,
    notes: row.notes || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    matter: matter
      ? {
          id: matter.id,
          caseNo: matter.display_no,
          number: matter.number || "",
          parties: matter.parties,
          court: matter.court || "",
          city: matter.city || "",
        }
      : null,
    openDefects: extra.openDefects ?? undefined,
  };
  return base;
}

export async function findMatterByCaseNo(client, caseNo) {
  const { data, error } = await client.from("matters").select(MATTER_COLUMNS).eq("display_no", caseNo).maybeSingle();
  if (error) throw error;
  return data;
}

async function signPaths(client, paths) {
  const map = new Map();
  const list = paths.filter(Boolean);
  if (!list.length) return map;
  const { data, error } = await client.storage.from(BUCKET).createSignedUrls(list, SIGNED_URL_TTL_SECONDS);
  if (error) {
    console.error("[efiling] sign urls", error);
    return map;
  }
  (data || []).forEach((s) => s.signedUrl && map.set(s.path, s.signedUrl));
  return map;
}

/** Full bundle for one filing: filing + matter + docs + events + defects + checklist + reminders. */
export async function loadFilingBundle(client, filingId, { signUrls = true } = {}) {
  const { data: row, error } = await client
    .from("efiling_filings")
    .select(`*, matter:matters!efiling_filings_matter_id_fkey(${MATTER_COLUMNS})`)
    .eq("id", filingId)
    .maybeSingle();
  if (error) throw error;
  if (!row) return null;

  const [docsRes, eventsRes, defectsRes, ackRes] = await Promise.all([
    client
      .from("efiling_documents")
      .select(`*, attachment:attachments!efiling_documents_attachment_id_fkey(${ATTACHMENT_COLUMNS})`)
      .eq("filing_id", filingId)
      .order("sort_order", { ascending: true }),
    client.from("efiling_status_events").select("*").eq("filing_id", filingId).order("created_at", { ascending: false }).limit(200),
    client.from("efiling_defects").select("*").eq("filing_id", filingId).order("created_at", { ascending: true }),
    row.ack_attachment_id
      ? client.from("attachments").select(ATTACHMENT_COLUMNS).eq("id", row.ack_attachment_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (docsRes.error) throw docsRes.error;
  if (eventsRes.error) throw eventsRes.error;
  if (defectsRes.error) throw defectsRes.error;

  const docRows = docsRes.data || [];
  const ack = ackRes.data || null;
  const urls = signUrls
    ? await signPaths(client, [...docRows.map((d) => d.attachment?.storage_path), ack?.storage_path])
    : new Map();

  const documents = docRows.map((d) => serializeDocument(d, urls.get(d.attachment?.storage_path) || null));
  const defects = (defectsRes.data || []).map(serializeDefect);
  const openDefects = defects.filter((d) => d.status === "open").length;
  const filing = serializeFiling(row, { openDefects });
  const checklist = buildChecklist({ pack: filing.pack, documents, portal: filing.portal });
  const reminders = sortReminders(remindersForFiling({ ...filing, ready: checklist.ready }));

  return {
    filing,
    matterRow: row.matter,
    documents,
    events: (eventsRes.data || []).map(serializeEvent),
    defects,
    checklist,
    reminders,
    ack: ack
      ? { id: ack.id, name: ack.name, size: ack.size, url: urls.get(ack.storage_path) || null, uploadedAt: ack.uploaded_at }
      : null,
  };
}

/** Lightweight list for dashboards / pickers. */
export async function listFilings(client, { caseNo = null, openOnly = false, search = "" } = {}) {
  let query = client
    .from("efiling_filings")
    .select(`*, matter:matters!efiling_filings_matter_id_fkey(${MATTER_COLUMNS}), defects:efiling_defects!efiling_defects_filing_id_fkey(status)`)
    .order("updated_at", { ascending: false })
    .limit(500);
  if (caseNo) {
    const matter = await findMatterByCaseNo(client, caseNo);
    if (!matter) return [];
    query = query.eq("matter_id", matter.id);
  }
  if (openOnly) query = query.not("status", "in", "(registered,rejected,withdrawn)");
  const { data, error } = await query;
  if (error) throw error;
  let rows = data || [];
  const q = String(search || "").trim().toLowerCase();
  if (q) {
    rows = rows.filter((r) =>
      [r.matter?.display_no, r.matter?.parties, r.matter?.number, r.efiling_no, r.title, r.court_establishment]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }
  return rows.map((r) => {
    const openDefects = (r.defects || []).filter((d) => d.status === "open").length;
    const filing = serializeFiling(r, { openDefects });
    delete filing.pack; // keep list payloads small
    return { ...filing, reminders: sortReminders(remindersForFiling(filing)) };
  });
}

/**
 * Records a status event and (optionally) moves the filing to `status`.
 * - `status` null → event only (e.g. unrecognised portal label).
 * - Moving to "submitted" stamps submitted_at.
 * - source "extension" stamps last_synced_at.
 */
export async function recordStatus(client, filing, { status = null, portalLabel = null, source = "manual", note = null, profile, patch = {} }) {
  if (status && !STATUS_KEYS.includes(status)) {
    const err = new Error("Unknown status.");
    err.status = 400;
    throw err;
  }
  const previousStatus = filing.status;
  const now = new Date().toISOString();
  const update = { ...patch, updated_by: profile?.id ?? null };
  if (status) update.status = status;
  if (status === "submitted" && !filing.submittedAt && !filing.submitted_at) update.submitted_at = now;
  if (portalLabel) update.portal_status_label = portalLabel;
  if (source === "extension") update.last_synced_at = now;

  const { error: upErr } = await client.from("efiling_filings").update(update).eq("id", filing.id);
  if (upErr) throw upErr;

  const changed = status && status !== previousStatus;
  if (changed || portalLabel || note) {
    const { error: evErr } = await client.from("efiling_status_events").insert({
      filing_id: filing.id,
      status: status || previousStatus,
      portal_label: portalLabel,
      source,
      note,
      created_by: profile?.id ?? null,
      created_by_name: profile ? profile.full_name || profile.email : null,
    });
    if (evErr) throw evErr;
  }
  return { changed: Boolean(changed) };
}

/**
 * Applies a batch of rows read from the portal's filing list (sync on
 * visit). Only rows whose e-filing number matches a Lexifyi filing are
 * touched; everything else is ignored and never stored.
 */
export async function applyStatusSync(client, { rows, profile }) {
  const clean = (Array.isArray(rows) ? rows : [])
    .map((r) => ({ efilingNo: String(r?.efilingNo || "").trim(), portalStatus: String(r?.portalStatus || "").trim().slice(0, 300) }))
    .filter((r) => r.efilingNo && r.portalStatus)
    .slice(0, 500);
  if (!clean.length) return { matched: 0, changed: 0, unrecognised: [] };

  const { data: filings, error } = await client
    .from("efiling_filings")
    .select("id, status, portal, efiling_no, portal_status_label, submitted_at")
    .in(
      "efiling_no",
      clean.map((r) => r.efilingNo)
    );
  if (error) throw error;

  let matched = 0;
  let changed = 0;
  const unrecognised = [];
  for (const f of filings || []) {
    const row = clean.find((r) => r.efilingNo === f.efiling_no);
    if (!row) continue;
    matched++;
    const mapped = mapPortalLabel(f.portal, row.portalStatus);
    if (!mapped) unrecognised.push({ efilingNo: f.efiling_no, portalStatus: row.portalStatus });
    const labelChanged = row.portalStatus !== f.portal_status_label;
    // Never move a filing "backwards" out of a closed state automatically.
    const allowed = mapped && !(["registered", "rejected", "withdrawn"].includes(f.status) && mapped !== f.status);
    const res = await recordStatus(client, f, {
      status: allowed ? mapped : null,
      portalLabel: labelChanged ? row.portalStatus : null,
      source: "extension",
      note: labelChanged ? "Synced from the portal's filing list" : null,
      profile,
    });
    if (res.changed) changed++;
  }
  return { matched, changed, unrecognised };
}

export async function insertAudit(client, { profile, action, entityId, summary }) {
  try {
    await client.from("audit_log").insert({
      actor_id: profile.id,
      action,
      entity_type: "efiling",
      entity_id: entityId ? String(entityId) : null,
      summary: summary ? String(summary).slice(0, 500) : null,
    });
  } catch (err) {
    console.error("[efiling audit]", err);
  }
}
