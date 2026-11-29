"use client";
import { useEffect, useState } from "react";
import { cached, Indicator, Level, LEVELS, Meta, V1 } from "@/lib/api";
import { useLang } from "@/lib/lang-context";
import { useT, LEVEL_LABEL_EN, indName } from "@/lib/i18n";

export default function Unduh() {
  const { lang } = useLang();
  const t = useT(lang);
  const [inds, setInds] = useState<Indicator[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [ind, setInd] = useState("miskin");
  const [level, setLevel] = useState<Level>("kabupaten");
  const [year, setYear] = useState(2026);
  useEffect(() => { Promise.all([cached<Indicator[]>("/indicators"), cached<Meta>("/meta")]).then(([i, m]) => { setInds(i); setMeta(m); }); }, []);
  const base = `${V1}/export?indicator=${ind}&level=${level}`;

  const levelLabel = (l: typeof LEVELS[number]) =>
    lang === "en" ? (LEVEL_LABEL_EN[l.id] ?? l.label) : l.label;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="page-title">{t.download_title}</h1>
      <p style={{ color: "var(--muted)" }}>
        {t.download_desc_1} <strong>{t.download_desc_dummy}</strong> {t.download_desc_2} <strong>{t.download_desc_src}</strong>. {t.download_desc_3}
      </p>
      <div className="card" style={{ padding: 18 }}>
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}>
          <label>{t.download_indicator}<br /><select className="field" style={{ width: "100%" }} value={ind} onChange={(e) => setInd(e.target.value)}>{inds.map((i) => <option key={i.id} value={i.id}>{indName(i, lang)}</option>)}</select></label>
          <label>{t.download_level}<br /><select className="field" style={{ width: "100%" }} value={level} onChange={(e) => setLevel(e.target.value as Level)}>{LEVELS.map((l) => <option key={l.id} value={l.id}>{levelLabel(l)}</option>)}</select></label>
          <label>{t.download_forecast_year}<br /><select className="field" style={{ width: "100%" }} value={year} onChange={(e) => setYear(+e.target.value)}>{meta?.forecast_years.map((y) => <option key={y}>{y}</option>)}</select></label>
        </div>
        <div className="flex gap-3 flex-wrap" style={{ marginTop: 18 }}>
          <a className="btn btn-primary" href={`${base}&format=csv`}>{t.download_csv}</a>
          <a className="btn btn-primary" href={`${base}&format=geojson&year=${year}`}>{t.download_geojson}</a>
        </div>
        <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 0 }}>{t.download_note(meta?.years[0], meta?.forecast_years.at(-1))}</p>
      </div>
    </div>
  );
}
