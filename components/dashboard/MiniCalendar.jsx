"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { localISODate } from "./dashboardData";

const DOW = ["M", "T", "W", "T", "F", "S", "S"];

// Month grid starting on Monday, 6 rows, with the spill-over days of the months on either side.
function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - lead);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return { iso: localISODate(d), day: d.getDate(), inMonth: d.getMonth() === month };
  });
}

// events: [{ date: "YYYY-MM-DD", kind: "Hearing" | "Appointment" | "Deadline" | "Limitation", title, href }]
export default function MiniCalendar({ today, events }) {
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split("-").map(Number);
    return { y, m: m - 1 };
  });
  const [picked, setPicked] = useState(today);

  const byDate = useMemo(() => {
    const map = new Map();
    events.forEach((e) => {
      if (!e.date) return;
      if (!map.has(e.date)) map.set(e.date, []);
      map.get(e.date).push(e);
    });
    return map;
  }, [events]);

  const cells = monthGrid(cursor.y, cursor.m);
  const title = new Date(cursor.y, cursor.m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const move = (step) => setCursor(({ y, m }) => {
    const d = new Date(y, m + step, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const dayEvents = byDate.get(picked) || [];
  const pickedLabel = new Date(`${picked}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

  return (
    <section className="d2-card d2-cal" aria-label="Calendar">
      <div className="d2-cal-head">
        <h2>{title}</h2>
        <div className="d2-cal-nav">
          <button type="button" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
          <button type="button" onClick={() => move(1)} aria-label="Next month"><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="d2-cal-grid" role="grid">
        {DOW.map((d, i) => <span key={i} className="d2-dow">{d}</span>)}
        {cells.map((c) => {
          const n = byDate.get(c.iso)?.length || 0;
          const cls = ["d2-day", !c.inMonth && "out", n && "busy", c.iso === today && "today", c.iso === picked && "picked"].filter(Boolean).join(" ");
          return (
            <button key={c.iso} type="button" className={cls} onClick={() => setPicked(c.iso)}
              aria-label={`${c.iso}${n ? `, ${n} item${n > 1 ? "s" : ""}` : ""}`} aria-pressed={c.iso === picked}>
              {c.day}
            </button>
          );
        })}
      </div>
      <div className="d2-cal-legend"><span className="sw busy" /> Hearing, appointment or deadline <span className="sw today" /> Today</div>
      <div className="d2-cal-day">
        <div className="d2-cal-day-h">{pickedLabel}<Link href="/calendar">Open calendar →</Link></div>
        {dayEvents.length ? (
          <ul>
            {dayEvents.slice(0, 4).map((e, i) => (
              <li key={i}><Link href={e.href}><span className={`d2-kind k-${e.kind.toLowerCase()}`}>{e.kind}</span><span className="t">{e.title}</span></Link></li>
            ))}
            {dayEvents.length > 4 && <li className="more">+ {dayEvents.length - 4} more</li>}
          </ul>
        ) : <p className="d2-empty">Nothing listed for this day.</p>}
      </div>
    </section>
  );
}
