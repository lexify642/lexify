"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { displayDate } from "./utils";
import { toneForTaskStatus } from "@/data/tasks";
import { useTasks } from "@/components/tasks/TasksContext";
import { useCases } from "@/components/cases/CasesContext";
import { useChat, caseConversationId } from "@/components/chat/ChatContext";
import { useAttachments } from "@/components/chat/AttachmentsContext";
import { buildConversations } from "@/components/chat/conversationUtils";
import { canAccessCaseRoom } from "@/components/chat/permissions";
import { useCurrentUser } from "@/components/auth/AuthProvider";
import { formatFileSize } from "@/data/attachments";
import AttachFileMenu from "@/components/chat/AttachFileMenu";
import TaskModal from "@/components/tasks/TaskModal";
import CaseHealthBadge from "@/components/intelligence/CaseHealthBadge";
import CaseInsightsPanel from "./CaseInsightsPanel";
import ClientInterview from "./ClientInterview";
import CaseHealthCheck from "./CaseHealthCheck";
import MatterRecordsList from "./MatterRecordsList";
import { useRouter } from "next/navigation";
import { useClauseWorkspace } from "@/components/draft/ClauseWorkspaceContext";
import ViewCollectionModal from "@/components/draft/clause-bank/ViewCollectionModal";
import { useDrafts } from "@/components/draft/DraftsContext";
import { useDraftReview } from "@/components/draft/DraftReviewContext";

const TABS = [
  { key: "interview", label: "Client Interview" },
  { key: "health", label: "Case Health Check" },
  { key: "client", label: "Client Details" },
  { key: "hearing", label: "Upcoming Hearing" },
  { key: "previousDates", label: "Previous Dates" },
  { key: "notes", label: "Notes" },
  { key: "tasks", label: "Tasks" },
  { key: "documents", label: "Linked Drafts & Documents" },
  { key: "saved", label: "Saved Research" },
  { key: "insights", label: "Insights" },
];

const TASK_GROUPS = [
  { key: "pending", label: "Pending Tasks", match: (status) => status === "Pending" },
  { key: "inProgress", label: "In Progress Tasks", match: (status) => status === "In Progress" || status === "Waiting for Review" },
  { key: "completed", label: "Completed Tasks", match: (status) => status === "Completed" },
];

export default function CaseOverview({ caseData, onAdd, onEdit, onDelete, onEditCase, initialTab }) {
  const [activeTab, setActiveTab] = useState(TABS.some((t) => t.key === initialTab) ? initialTab : TABS[0].key);
  const [healthRun, setHealthRun] = useState(0);
  const [expandedId, setExpandedId] = useState(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [viewingCollection, setViewingCollection] = useState(null);
  const { tasks, addTask } = useTasks();
  const { cases } = useCases();
  const { groups, directConversations, clientChatAssignments } = useChat();
  const currentUser = useCurrentUser();
  const { attachments, addAttachment } = useAttachments();
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const docFileInputRef = useRef(null);
  const { collections } = useClauseWorkspace();
  const router = useRouter();
  const { drafts, setActiveDraftId } = useDrafts();
  const { reviewRequests } = useDraftReview();

  const caseTasks = useMemo(() => tasks.filter((t) => t.caseNo === caseData?.no), [tasks, caseData?.no]);
  const linkedAttachments = useMemo(() => attachments.filter((a) => a.linkedCaseNo === caseData?.no), [attachments, caseData?.no]);
  const caseCollections = useMemo(() => collections.filter((c) => c.linkedCaseNo === caseData?.no), [collections, caseData?.no]);
  const caseDrafts = useMemo(() => drafts.filter((d) => d.linkedCaseNo === caseData?.no), [drafts, caseData?.no]);
  const caseReviews = useMemo(() => reviewRequests.filter((r) => r.caseNo === caseData?.no), [reviewRequests, caseData?.no]);

  function openDraftEditor(draftId) {
    setActiveDraftId(draftId);
    router.push(`/drafting?mode=word&draft=${draftId}`);
  }

  async function handleDocumentFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadingDoc(true);
    try {
      await addAttachment(file, { linkedCaseNo: caseData.no });
    } catch (err) {
      window.alert(err.message || "Something went wrong while uploading this document.");
    } finally {
      setUploadingDoc(false);
    }
  }
  const conversations = useMemo(
    () => buildConversations({ cases, tasks, groups, directConversations, clientChatAssignments, currentUser }),
    [cases, tasks, groups, directConversations, clientChatAssignments, currentUser]
  );

  if (!caseData) return null;

  const hasDiscussionRoom = canAccessCaseRoom(caseData, tasks, currentUser);

  function handleAddTask(data) {
    addTask(data);
    setTaskModalOpen(false);
  }

  return (
    <>
      <div className="drawer-actions">
        <button type="button" className="btn btn-outline" onClick={onEditCase}>
          ✎ Edit Case
        </button>
        <Link className="btn btn-outline" href={`/cases/${encodeURIComponent(caseData.no)}/efiling`}>
          ⇪ E-Filing
        </Link>
        <CaseHealthBadge caseData={caseData} showLevel />
        {hasDiscussionRoom && (
          <Link className="btn btn-outline" href={`/chat?c=${caseConversationId(caseData.no)}`}>
            💬 Discussion Room
          </Link>
        )}
      </div>

      <div className="matter-meta">
        <span>
          <b>{caseData.court}</b>
          {caseData.city} · {caseData.room}
        </span>
        <span>
          <b>{caseData.judge}</b>
          Presiding judge
        </span>
        <span>
          <b>{caseData.stage}</b>
          Current stage
        </span>
      </div>

      <div className="case-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`case-tab${activeTab === t.key ? " active" : ""}`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="case-tab-panel">
        {activeTab === "interview" && <ClientInterview caseNo={caseData.no} onRunHealth={() => { setHealthRun(Date.now()); setActiveTab("health"); }} />}
        {activeTab === "health" && <CaseHealthCheck caseNo={caseData.no} runToken={healthRun} />}
        {activeTab === "saved" && <MatterRecordsList caseNo={caseData.no} />}
        {activeTab === "client" && (
          <section className="drawer-section">
            <div className="drawer-section-title">
              <h3>Client details</h3>
              {!caseData.client && (
                <button type="button" className="link" onClick={() => onAdd("client")}>
                  + Add client
                </button>
              )}
            </div>
            {caseData.client ? (
              <div className="client-card">
                <b>{caseData.client.name}</b>
                <span>{caseData.client.phone}</span>
                <span>{caseData.client.address}</span>
              </div>
            ) : (
              <div className="empty-inline">No client linked.</div>
            )}
          </section>
        )}

        {activeTab === "hearing" && (
          <section className="drawer-section">
            <div className="drawer-section-title">
              <h3>Upcoming hearing</h3>
              <button type="button" className="link" onClick={() => onAdd("nextDate")}>
                + Next Date
              </button>
            </div>
            <div className="hearing-highlight">
              <b>
                {displayDate(caseData.date)} · {caseData.time}
              </b>
              <span>
                {caseData.court}, {caseData.room}
              </span>
            </div>
          </section>
        )}

        {activeTab === "previousDates" && (
          <section className="drawer-section">
            <div className="drawer-section-title">
              <h3>Previous Dates</h3>
              <button type="button" className="link" onClick={() => onAdd("previousDate")}>
                + Add previous date
              </button>
            </div>
            {caseData.previousDates.length ? (
              <div className="previous-date-list">
                {caseData.previousDates.map((pd) => {
                  const expanded = expandedId === pd.id;
                  return (
                    <article className="previous-date-card" key={pd.id}>
                      <button
                        type="button"
                        className="previous-date-head"
                        onClick={() => setExpandedId(expanded ? null : pd.id)}
                        aria-expanded={expanded}
                      >
                        <div>
                          <b>{pd.date}</b>
                          <span className="previous-date-meta">
                            {pd.court} · {pd.stage}
                          </span>
                        </div>
                        <span className="previous-date-expand">{expanded ? "▾" : "▸"}</span>
                      </button>
                      <div className="previous-date-meta">
                        <b>Purpose:</b> {pd.purpose}
                      </div>
                      <div className="previous-date-meta">
                        <b>Outcome:</b> {pd.outcome}
                      </div>
                      <div className="previous-date-meta">
                        {pd.advocate} · Updated {pd.updatedAt}
                      </div>
                      {expanded && <div className="previous-date-full-notes">{pd.fullNotes}</div>}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-inline">No previous dates recorded.</div>
            )}
          </section>
        )}

        {activeTab === "notes" && (
          <section className="drawer-section">
            <div className="drawer-section-title">
              <h3>Notes</h3>
              <button type="button" className="link" onClick={() => onAdd("note")}>
                + Add note
              </button>
            </div>
            {caseData.notes.length ? (
              caseData.notes.map((note, i) => (
                <div className="case-note" key={note.id}>
                  <div>
                    <time>{note.date}</time>
                    <p>{note.text}</p>
                  </div>
                  <span className="mini-actions">
                    <button type="button" onClick={() => onEdit("note", i)}>
                      Edit
                    </button>
                    <button type="button" className="danger-action" onClick={() => onDelete("note", i)}>
                      Delete
                    </button>
                  </span>
                </div>
              ))
            ) : (
              <div className="empty-inline">No notes.</div>
            )}
          </section>
        )}

        {activeTab === "tasks" && (
          <section className="drawer-section">
            <div className="drawer-section-title">
              <h3>Tasks</h3>
              <button type="button" className="link" onClick={() => setTaskModalOpen(true)}>
                + Assign task
              </button>
            </div>
            {caseTasks.length ? (
              <div className="case-task-groups">
                {TASK_GROUPS.map((group) => {
                  const groupTasks = caseTasks.filter((t) => group.match(t.status));
                  return (
                    <div className="case-task-group" key={group.key}>
                      <h4>
                        {group.label} <span className="case-task-group-count">{groupTasks.length}</span>
                      </h4>
                      {groupTasks.length ? (
                        groupTasks.map((task) => (
                          <Link href={`/tasks/${task.id}`} className="case-task" key={task.id}>
                            <div>
                              <b>{task.title}</b>
                              <small>
                                {task.assignedToName} · {task.assignedToRole} · Due {displayDate(task.dueDate)}
                              </small>
                            </div>
                            <span className={`badge ${toneForTaskStatus(task.status)}`}>{task.status}</span>
                          </Link>
                        ))
                      ) : (
                        <div className="empty-inline">None.</div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-inline">No tasks assigned yet.</div>
            )}
          </section>
        )}

        {activeTab === "documents" && (
          <section className="drawer-section">
            <div className="drawer-section-title">
              <h3>Documents</h3>
              <button type="button" className="link" onClick={() => docFileInputRef.current?.click()} disabled={uploadingDoc}>
                {uploadingDoc ? "Uploading…" : "+ Add document"}
              </button>
              <input ref={docFileInputRef} type="file" hidden onChange={handleDocumentFileChange} />
            </div>
            <p className="page-subtitle" style={{ margin: "0 0 12px" }}>
              Every file here — uploaded directly, or shared from a case Discussion Room chat — is the same real
              record, stored once.
              {hasDiscussionRoom && (
                <>
                  {" "}
                  <Link className="link" href={`/chat?c=${caseConversationId(caseData.no)}`}>
                    Open Discussion Room →
                  </Link>
                </>
              )}
            </p>
            {linkedAttachments.length ? (
              <div className="case-linked-attachments">
                {linkedAttachments.map((a) => (
                  <div className="chat-linked-row shared-doc-row" key={a.id}>
                    <a href={a.objectUrl || "#"} download={a.name} className="shared-doc-link">
                      <strong>{a.name}</strong>
                      <span>
                        {a.mimeCategory.toUpperCase()} · {formatFileSize(a.size)} · {a.category || "Uncategorized"} · Uploaded by{" "}
                        {a.uploadedBy}
                      </span>
                    </a>
                    <AttachFileMenuButton attachment={a} conversations={conversations} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-inline">
                No documents yet — add one above, or use "Save to Case" on any chat attachment.
              </div>
            )}

            <div className="drawer-section-title" style={{ marginTop: 22 }}>
              <h3>Drafts</h3>
              <Link className="link" href={`/drafting?mode=word&case=${encodeURIComponent(caseData.no)}`}>
                Open Drafting Engine →
              </Link>
            </div>
            {caseDrafts.length ? (
              <div className="case-linked-attachments">
                {caseDrafts.map((d) => {
                  const reviews = caseReviews.filter((r) => r.draftId === d.id);
                  return (
                    <button type="button" className="chat-linked-row clause-collection-row" key={d.id} onClick={() => openDraftEditor(d.id)}>
                      <strong>{d.title}</strong>
                      <span>
                        {d.versions.length} version{d.versions.length === 1 ? "" : "s"}
                        {reviews.length ? ` · ${reviews.length} review request${reviews.length === 1 ? "" : "s"}` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="empty-inline">No drafts linked to this case yet — link a case when creating a draft.</div>
            )}

            <div className="drawer-section-title" style={{ marginTop: 22 }}>
              <h3>Clause Collections</h3>
              <Link className="link" href="/library/clauses">
                Open Clause Bank →
              </Link>
            </div>
            {caseCollections.length ? (
              <div className="case-linked-attachments">
                {caseCollections.map((col) => (
                  <button
                    type="button"
                    className="chat-linked-row clause-collection-row"
                    key={col.id}
                    onClick={() => setViewingCollection(col)}
                  >
                    <strong>{col.name}</strong>
                    <span>
                      {col.clauseIds.length} Clause{col.clauseIds.length === 1 ? "" : "s"}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty-inline">
                No clause collections linked to this case yet — save a collection from the Clause Bank and link it here.
              </div>
            )}
          </section>
        )}

        {activeTab === "insights" && <CaseInsightsPanel caseData={caseData} caseTasks={caseTasks} hasDiscussionRoom={hasDiscussionRoom} />}
      </div>

      <TaskModal open={taskModalOpen} presetCaseNo={caseData.no} onClose={() => setTaskModalOpen(false)} onSubmit={handleAddTask} />
      {viewingCollection && <ViewCollectionModal collection={viewingCollection} onClose={() => setViewingCollection(null)} />}
    </>
  );
}

function AttachFileMenuButton({ attachment, conversations }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <>
      <button type="button" className="msg-attachment-menu-btn" onClick={() => setMenuOpen((v) => !v)}>
        ⋮
      </button>
      {menuOpen && <AttachFileMenu attachment={attachment} conversations={conversations} onClose={() => setMenuOpen(false)} />}
    </>
  );
}
