"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { listRecords } from "@/lib/matterRecords.client";

/** Loads the saved record named in ?case=…&record=…, when it is of the given type, and hands its data to onLoad. */
export function useSavedRecord(type, onLoad) {
  const sp = useSearchParams();
  const caseNo = sp.get("case") || "", id = sp.get("record");
  const [record, setRecord] = useState(null);
  const load = useRef(onLoad);
  useEffect(() => {
    if (!caseNo || !id) return;
    let live = true;
    listRecords(caseNo, "research").then((rows) => {
      const r = rows.find((x) => String(x.id) === id && x.data?.type === type);
      if (live && r) { setRecord(r); load.current(r.data); }
    }).catch(() => {});
    return () => { live = false; };
  }, [caseNo, id, type]);
  return { caseNo, record };
}
