"use client";

import { useEffect, useState } from "react";

// District → taluka → village drop-downs from the LGD tables (Local Government Directory,
// Ministry of Panchayati Raj, data.gov.in, GODL-India). Falls back to typed names when the
// LGD tables have not been loaded yet (npm run lgd:import).
async function list(params) {
  try {
    const r = await fetch(`/api/title-search/lgd?${new URLSearchParams(params)}`);
    const j = await r.json();
    return Array.isArray(j.data) ? j.data : [];
  } catch {
    return [];
  }
}

export default function LgdPicker({ p, setP }) {
  const [districts, setDistricts] = useState(null);
  const [talukas, setTalukas] = useState([]);
  const [villages, setVillages] = useState([]);

  useEffect(() => { list({ level: "districts" }).then(setDistricts); }, []);
  useEffect(() => {
    if (p.districtCode) list({ level: "talukas", district: p.districtCode }).then(setTalukas);
    else setTalukas([]);
  }, [p.districtCode]);
  useEffect(() => {
    if (p.talukaCode) list({ level: "villages", taluka: p.talukaCode }).then(setVillages);
    else setVillages([]);
  }, [p.talukaCode]);

  const typed = (k, label, ph) => (
    <label className="ts-field"><span>{label}</span>
      <input className="lx-input" value={p[k] ?? ""} placeholder={ph} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></label>
  );

  if (districts === null) return <>{typed("district", "District", "Loading…")}{typed("taluka", "Taluka", "")}{typed("village", "Village / Mouje", "")}</>;
  if (!districts.length) return (
    <>{typed("district", "District", "Akola")}{typed("taluka", "Taluka", "Akola")}{typed("village", "Village / Mouje", "Babhulgaon")}</>
  );

  function pickDistrict(code) {
    const d = districts.find((x) => String(x.code) === code);
    setP({ ...p, districtCode: d?.code || "", district: d?.name || "", districtMr: d?.local || "", talukaCode: "", taluka: "", talukaMr: "", villageCode: "", village: "", villageMr: "", pincode: "" });
  }
  function pickTaluka(code) {
    const t = talukas.find((x) => String(x.code) === code);
    setP({ ...p, talukaCode: t?.code || "", taluka: t?.name || "", talukaMr: t?.local || "", villageCode: "", village: "", villageMr: "", pincode: "" });
  }
  function typeVillage(name) {
    const v = villages.find((x) => x.name.toLowerCase() === name.trim().toLowerCase() || (x.local && x.local === name.trim()));
    setP({ ...p, village: v ? v.name : name, villageCode: v?.code || "", villageMr: v?.local || "", pincode: v?.pincode || p.pincode || "" });
  }

  return (
    <>
      <label className="ts-field"><span>District</span>
        <select className="lx-select" value={p.districtCode || ""} onChange={(e) => pickDistrict(e.target.value)}>
          <option value="">{p.district && !p.districtCode ? `${p.district} (choose from the list)` : "Choose district"}</option>
          {districts.map((d) => <option key={d.code} value={d.code}>{d.name}{d.local ? ` / ${d.local}` : ""}</option>)}
        </select></label>
      <label className="ts-field"><span>Taluka</span>
        <select className="lx-select" value={p.talukaCode || ""} disabled={!p.districtCode} onChange={(e) => pickTaluka(e.target.value)}>
          <option value="">{p.districtCode ? "Choose taluka" : "Choose district first"}</option>
          {talukas.map((t) => <option key={t.code} value={t.code}>{t.name}{t.local ? ` / ${t.local}` : ""}</option>)}
        </select></label>
      <label className="ts-field"><span>Village / Mouje {p.villageCode ? <small className="lx-muted">LGD {p.villageCode}{p.pincode ? ` · PIN ${p.pincode}` : ""}</small> : null}</span>
        <input className="lx-input" list="lgd-villages" disabled={!p.talukaCode} value={p.village || ""} placeholder={p.talukaCode ? "Type to search" : "Choose taluka first"} onChange={(e) => typeVillage(e.target.value)} />
        <datalist id="lgd-villages">{villages.map((v) => <option key={v.code} value={v.name}>{v.local || ""}</option>)}</datalist>
      </label>
    </>
  );
}
