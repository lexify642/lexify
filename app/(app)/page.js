"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import CaseModal from "@/components/cases/CaseModal";
import TaskModal from "@/components/tasks/TaskModal";
import { useCases } from "@/components/cases/CasesContext";
import { useCaseActions } from "@/components/cases/useCaseActions";
import { useTasks } from "@/components/tasks/TasksContext";
import { canUpdateStatus } from "@/components/tasks/permissions";
import { useAppointments } from "@/components/appointments/AppointmentsContext";
import { useChat } from "@/components/chat/ChatContext";
import { useStaffDirectory } from "@/components/staff/StaffDirectoryContext";
import { useCurrentUser } from "@/components/auth/AuthProvider";
import { displayDate } from "@/components/cases/utils";
import { computeDashboard, searchWorkspace, localISODate } from "@/components/dashboard/dashboardData";
import { daysAgo } from "@/components/intelligence/shared";
import MiniCalendar from "@/components/dashboard/MiniCalendar";
import { computeRecentActivity } from "@/components/intelligence/activity";
import { useAttachments } from "@/components/chat/AttachmentsContext";
import {
  Search, Plus, Gavel, MessagesSquare, BellRing, Hourglass, History, ChevronLeft, ChevronRight,
  FolderKanban, Library, PenLine, FileStack, BookA, LandPlot, ListChecks, CalendarPlus,
} from "lucide-react";

// Read the clock on the client only (the server may sit in another time
// zone), and roll over at local midnight so "today" never goes stale.
function useNow() {
  const [now, setNow] = useState(null);
  useEffect(() => {
    let timer;
    function tick() {
      const current = new Date();
      setNow(current);
      const nextMidnight = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1, 0, 0, 5);
      timer = setTimeout(tick, nextMidnight - current);
    }
    tick();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

function greetingFor(date) {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function daysLeftLabel(daysLeft) {
  if (daysLeft < 0) return `${plural(-daysLeft, "day")} late`;
  if (daysLeft === 0) return "Today";
  return `${plural(daysLeft, "day")} left`;
}

function daysLeftTone(daysLeft) {
  if (daysLeft <= 2) return "red";
  if (daysLeft <= 7) return "orange";
  return "green";
}


const QUICK = [
  { href: "/cases", icon: FolderKanban, label: "Matters" },
  { href: "/library", icon: Library, label: "Legal Research" },
  { href: "/drafting", icon: PenLine, label: "Drafting" },
  { href: "/legal-drafts", icon: FileStack, label: "Template Bank" },
  { href: "/library/dictionary", icon: BookA, label: "Dictionary" },
  { href: "/title-search", icon: LandPlot, label: "Title Search" },
];

const TASK_TABS = [
  { key: "pending", label: "Pending" },
  { key: "overdue", label: "Overdue" },
  { key: "completed", label: "Completed" },
];
const PAGE = 5;

function shortDate(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function taskPill(task, tab, today) {
  if (tab === "completed") return { text: "Done", tone: "green" };
  if (tab === "overdue") return { text: `${plural(daysAgo(task.dueDate, today), "day")} overdue`, tone: "red" };
  if (!task.dueDate) return { text: "No due date", tone: "" };
  if (task.dueDate === today) return { text: task.dueTime ? `Today, ${task.dueTime}` : "Due today", tone: "orange" };
  return { text: `Due ${shortDate(task.dueDate)}`, tone: "" };
}

function Row({ href, title, meta, pill, tone }) {
  return (
    <li>
      <Link href={href} className="d2-row">
        <span className="d2-row-main"><strong>{title}</strong>{meta && <small>{meta}</small>}</span>
        {pill && <span className={`d2-pill ${tone || ""}`}>{pill}</span>}
      </Link>
    </li>
  );
}

export default function DashboardPage() {
  const now = useNow();
  const today = now ? localISODate(now) : null;
  const currentUser = useCurrentUser();

  const { cases, auditLog, loading: casesLoading } = useCases();
  const { tasks, addTask, updateTaskStatus, loading: tasksLoading } = useTasks();
  const { appointments, loading: appointmentsLoading } = useAppointments();
  const { messages, loading: chatLoading } = useChat();
  const { attachments } = useAttachments();
  const { staff, loading: staffLoading } = useStaffDirectory();
  const staffNames = useMemo(() => [currentUser.name, ...staff.map((p) => p.full_name)], [staff, currentUser.name]);
  const loading = !today || casesLoading || tasksLoading || appointmentsLoading || chatLoading || staffLoading;

  const data = useMemo(
    () => (today ? computeDashboard({ cases, tasks, appointments, messages, staffNames }, today) : null),
    [cases, tasks, appointments, messages, staffNames, today]
  );
  const activity = useMemo(
    () => computeRecentActivity({ tasks, cases, attachments: attachments || [], auditLog: auditLog || [] }, 12),
    [tasks, cases, attachments, auditLog]
  );

  const [query, setQuery] = useState("");
  const results = useMemo(() => searchWorkspace({ cases, tasks }, query), [cases, tasks, query]);

  const { modal, openModal, closeModal, initialValues, handleModalSubmit, toast: caseToast } = useCaseActions(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTab, setTaskTab] = useState("overdue");
  const [taskPage, setTaskPage] = useState(0);
  const [focus, setFocus] = useState("hearings");

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  function showToast(next) {
    clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function completeTask(task) {
    showToast({ message: `Marked “${task.title}” as done.`, undo: { id: task.id, status: task.status } });
    updateTaskStatus(task.id, "Completed", "Marked done from the dashboard.");
  }

  function undoComplete({ id, status }) {
    setToast(null);
    updateTaskStatus(id, status, "Reopened from the dashboard.");
  }

  const caseByNo = useMemo(() => new Map(cases.map((c) => [c.no, c])), [cases]);

  const taskLists = useMemo(() => {
    if (!today) return { pending: [], overdue: [], completed: [] };
    const open = tasks.filter((t) => t.status !== "Completed" && t.status !== "Cancelled");
    const pending = open
      .filter((t) => !t.dueDate || t.dueDate >= today)
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const lastAt = (t) => (t.activity || []).reduce((m, a) => (a.timestamp > m ? a.timestamp : m), "");
    const completed = tasks.filter((t) => t.status === "Completed").sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
    return { pending, overdue: data?.overdueTasks || [], completed };
  }, [tasks, today, data]);

  // Tasks due in the next 7 days plus new matters nobody has been assigned to.
  const reminders = useMemo(() => {
    if (!today) return [];
    const week = new Date(`${today}T00:00:00`);
    week.setDate(week.getDate() + 7);
    const until = localISODate(week);
    const soon = taskLists.pending
      .filter((t) => t.dueDate && t.dueDate <= until)
      .map((t) => ({
        id: `t-${t.id}`, href: `/tasks/${t.id}`, title: t.title,
        meta: [caseByNo.get(t.caseNo)?.number || t.clientName, t.assignedToName].filter(Boolean).join(" · "),
        pill: t.dueDate === today ? "Today" : shortDate(t.dueDate), tone: t.dueDate === today ? "orange" : "",
      }));
    const unassigned = (data?.unassignedMatters || []).map((m) => ({
      id: `m-${m.caseNo}`, href: m.href, title: `Assign an advocate: ${m.parties}`,
      meta: [m.number, m.court].filter(Boolean).join(" · "), pill: "Assign", tone: "violet",
    }));
    return [...soon, ...unassigned];
  }, [taskLists, data, today, caseByNo]);

  const events = useMemo(() => [
    ...cases.filter((c) => c.date).map((c) => ({ date: c.date, kind: "Hearing", title: c.parties, href: `/cases/${c.no}` })),
    ...appointments.filter((a) => a.date && a.status !== "Cancelled").map((a) => ({
      date: a.date, kind: a.eventType === "Deadline" ? "Deadline" : "Appointment", title: a.title, href: `/appointments/${a.id}`,
    })),
    ...cases.filter((c) => c.caseDetails?.civil?.limitationDate).map((c) => ({
      date: c.caseDetails.civil.limitationDate, kind: "Limitation", title: c.parties, href: `/cases/${c.no}`,
    })),
  ], [cases, appointments]);

  const list = taskLists[taskTab];
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const pageNo = Math.min(taskPage, pages - 1);
  const shown = list.slice(pageNo * PAGE, pageNo * PAGE + PAGE);

  const sections = [
    { key: "hearings", icon: Gavel, label: "Today's hearings", count: data?.hearingsToday.length, href: "/calendar" },
    { key: "clients", icon: MessagesSquare, label: "Clients waiting for a reply", count: data?.clientsWaiting.length, href: "/chat" },
    { key: "reminders", icon: BellRing, label: "Tasks and reminders", count: reminders.length, href: "/tasks" },
    { key: "deadlines", icon: Hourglass, label: "Filing and limitation deadlines", count: data?.deadlines.length, href: "/calendar" },
    { key: "activity", icon: History, label: "Recent activities", count: undefined, href: "/cases" },
  ];
  const focused = sections.find((s) => s.key === focus);

  const tiles = [
    { key: "hearings", label: "Hearings today", value: data?.counts.hearingsToday },
    { key: "overdue", label: "Tasks overdue", value: data?.counts.tasksOverdue, alert: true },
    { key: "today", label: "Due today", value: data?.counts.dueToday },
    { key: "clients", label: "Clients waiting", value: data?.counts.clientsWaiting },
  ];
  function onTile(key) {
    if (key === "overdue" || key === "today") { setTaskTab(key === "overdue" ? "overdue" : "pending"); setTaskPage(0); document.getElementById("d2-tasks")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    else { setFocus(key); document.getElementById("d2-focus")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }

  function focusBody() {
    if (loading) return <p className="d2-empty">Loading…</p>;
    if (focus === "hearings") return data.hearingsToday.length ? (
      <ul className="d2-list">
        {data.hearingsToday.map((h) => (
          <li key={h.caseNo}>
            <Link href={h.href} className="d2-row">
              <span className="d2-time">{h.time || "—"}</span>
              <span className="d2-row-main">
                <strong>{h.parties}</strong>
                <small>{[h.number, h.court].filter(Boolean).join(" · ")}</small>
                <small>{h.room || "Court room —"} · Item {h.itemNo || "—"}</small>
              </span>
              {h.stage && <span className="d2-pill violet">{h.stage}</span>}
            </Link>
          </li>
        ))}
      </ul>
    ) : <p className="d2-empty">No hearings listed for today.</p>;
    if (focus === "clients") return data.clientsWaiting.length ? (
      <ul className="d2-list">
        {data.clientsWaiting.map((c) => (
          <Row key={c.clientName} href={c.href} title={c.clientName} meta={c.preview}
            pill={c.waitingDays > 0 ? plural(c.waitingDays, "day") : "Today"} tone={c.waitingDays >= 2 ? "red" : "orange"} />
        ))}
      </ul>
    ) : <p className="d2-empty">No client is waiting on a reply.</p>;
    if (focus === "reminders") return reminders.length ? (
      <ul className="d2-list">{reminders.map((r) => <Row key={r.id} {...r} />)}</ul>
    ) : <p className="d2-empty">Nothing due in the next 7 days, and every matter has an advocate.</p>;
    if (focus === "deadlines") return data.deadlines.length ? (
      <ul className="d2-list">
        {data.deadlines.map((d) => (
          <Row key={d.id} href={d.href} title={d.title} meta={[d.kind, d.caseLabel, displayDate(d.date)].filter(Boolean).join(" · ")}
            pill={daysLeftLabel(d.daysLeft)} tone={daysLeftTone(d.daysLeft)} />
        ))}
      </ul>
    ) : <p className="d2-empty">No filing or limitation dates in the next 30 days.</p>;
    return activity.length ? (
      <ul className="d2-list">
        {activity.map((a) => (
          <Row key={a.id} href={a.href} title={`${a.user || "Someone"} ${a.action}`}
            meta={[a.caseLabel, new Date(a.timestamp).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(" · ")} />
        ))}
      </ul>
    ) : <p className="d2-empty">No recent activity yet.</p>;
  }

  return (
    <AppShell>
      <Topbar leftSlot={<span />} />
      <div className="page d2">
        <header className="d2-head">
          <div className="d2-greet">
            <h1>{now ? `${greetingFor(now)}, ${currentUser.name.split(" ")[0]}` : " "}</h1>
            <p>{now ? now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : " "}</p>
          </div>
          <div className="d2-search">
            <input
              type="search"
              placeholder="Search cases, parties, clients, tasks…"
              aria-label="Search cases, parties, clients and tasks"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            />
            <Search size={20} aria-hidden="true" />
            {query.trim().length >= 2 && (
              <div className="d2-search-results" role="listbox">
                {results.length ? (
                  results.map((r) => (
                    <Link key={r.key} href={r.href} className="d2-hit" role="option" aria-selected="false">
                      <span className="d2-hit-kind">{r.kind}</span>
                      <span className="d2-row-main"><strong>{r.title}</strong>{r.meta && <small>{r.meta}</small>}</span>
                    </Link>
                  ))
                ) : (
                  <p className="d2-empty">No matches for “{query.trim()}”.</p>
                )}
              </div>
            )}
          </div>
        </header>

        <nav className="d2-chips" aria-label="Quick links">
          <span className="d2-chip on">Overview</span>
          {QUICK.map((q) => (
            <Link key={q.href} href={q.href} className="d2-chip"><q.icon size={15} />{q.label}</Link>
          ))}
        </nav>

        <div className="d2-grid">
          <div className="d2-main">
            <section className="d2-hero" aria-label="Today at a glance">
              <div className="d2-hero-text">
                <span className="d2-eyebrow">Today at a glance</span>
                <h2>{loading ? "Loading your day…" : data.counts.hearingsToday ? `${plural(data.counts.hearingsToday, "hearing")} on the board today` : "No hearings on the board today"}</h2>
                <div className="d2-hero-actions">
                  <button type="button" className="d2-btn light" onClick={() => openModal("case")}><Plus size={15} /> Add case</button>
                  <button type="button" className="d2-btn ghost" onClick={() => setTaskModalOpen(true)}><ListChecks size={15} /> New task</button>
                  <Link className="d2-btn ghost" href="/calendar"><CalendarPlus size={15} /> Calendar</Link>
                </div>
              </div>
              <div className="d2-tiles">
                {tiles.map((t) => (
                  <button key={t.key} type="button" onClick={() => onTile(t.key)} className={`d2-tile${t.alert && t.value > 0 ? " alert" : ""}`}>
                    <b>{loading ? "–" : t.value}</b>
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </section>

            <div className="d2-split">
              <section className="d2-card d2-tasks" id="d2-tasks" aria-label="Tasks">
                <div className="d2-card-head">
                  <div className="d2-seg" role="tablist">
                    {TASK_TABS.map((t) => (
                      <button key={t.key} type="button" role="tab" aria-selected={taskTab === t.key}
                        className={taskTab === t.key ? "on" : ""} onClick={() => { setTaskTab(t.key); setTaskPage(0); }}>
                        {t.label}<span className="n">{loading ? "" : taskLists[t.key].length}</span>
                      </button>
                    ))}
                  </div>
                  <Link className="d2-link" href="/tasks">All tasks →</Link>
                </div>
                {loading ? <p className="d2-empty">Loading…</p> : shown.length ? (
                  <ul className="d2-list d2-task-list">
                    {shown.map((t) => {
                      const allowed = canUpdateStatus(t, currentUser);
                      const linkedCase = t.caseNo ? caseByNo.get(t.caseNo) : null;
                      const pill = taskPill(t, taskTab, today);
                      return (
                        <li key={t.id} className="d2-task">
                          <input
                            type="checkbox"
                            className="d2-check"
                            checked={taskTab === "completed"}
                            disabled={taskTab === "completed" || !allowed}
                            onChange={() => completeTask(t)}
                            aria-label={`Mark “${t.title}” as done`}
                            title={taskTab === "completed" ? "Completed" : allowed ? "Mark as done" : "Only the assignee or a senior advocate can complete this task"}
                          />
                          <Link href={`/tasks/${t.id}`} className="d2-row-main">
                            <strong>{t.title}</strong>
                            <small>{[linkedCase?.number || t.clientName, t.assignedToName].filter(Boolean).join(" · ")}</small>
                          </Link>
                          <span className={`d2-pill ${pill.tone}`}>{pill.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="d2-empty">{taskTab === "overdue" ? "Nothing overdue." : taskTab === "pending" ? "No pending tasks." : "No completed tasks yet."}</p>
                )}
                {pages > 1 && (
                  <div className="d2-pager">
                    <span>{pageNo + 1} / {pages}</span>
                    <button type="button" onClick={() => setTaskPage(pageNo - 1)} disabled={pageNo === 0} aria-label="Previous"><ChevronLeft size={15} /></button>
                    <button type="button" onClick={() => setTaskPage(pageNo + 1)} disabled={pageNo >= pages - 1} aria-label="Next"><ChevronRight size={15} /></button>
                  </div>
                )}
              </section>

              <section className="d2-card d2-focus" id="d2-focus" aria-label={focused.label}>
                <div className="d2-menu" role="tablist" aria-orientation="vertical">
                  {sections.map((s) => (
                    <button key={s.key} type="button" role="tab" aria-selected={focus === s.key}
                      className={`d2-menu-item${focus === s.key ? " on" : ""}`} onClick={() => setFocus(s.key)}>
                      <s.icon size={16} />
                      <span>{s.label}</span>
                      {!loading && typeof s.count === "number" && <span className="n">{s.count}</span>}
                    </button>
                  ))}
                </div>
                <div className="d2-focus-body">
                  <div className="d2-card-head">
                    <h2>{focused.label}</h2>
                    <Link className="d2-link" href={focused.href}>Open →</Link>
                  </div>
                  {focusBody()}
                </div>
              </section>
            </div>
          </div>

          <aside className="d2-side">
            {today && <MiniCalendar today={today} events={events} />}
          </aside>
        </div>
      </div>

      <CaseModal modal={modal} initialValues={initialValues} onClose={closeModal} onSubmit={handleModalSubmit} />
      <TaskModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        onSubmit={(task) => {
          addTask(task);
          setTaskModalOpen(false);
        }}
      />

      <div className={`toast${toast || caseToast.visible ? " show" : ""} dash-toast`} role="status">
        {toast ? (
          <>
            {toast.message}
            {toast.undo && (
              <button type="button" onClick={() => undoComplete(toast.undo)}>
                Undo
              </button>
            )}
          </>
        ) : (
          caseToast.message
        )}
      </div>
    </AppShell>
  );
}
