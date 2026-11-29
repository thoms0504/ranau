"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GeoFC, MapHandle } from "@/components/MapView";
import SeriesChart, { SeriesResp } from "@/components/SeriesChart";
import YearSlider from "@/components/YearSlider";
import { cached, DataResp, get, Indicator, Level, Meta, provBadge } from "@/lib/api";
import { makeScale } from "@/lib/colors";
import { Basemap, loadBasemap, saveBasemap } from "@/lib/basemaps";
import BasemapPicker from "@/components/BasemapPicker";
import ThemeIcon from "@/components/ThemeIcon";
import { getCmp, toggleCmp, CMP_MAX } from "@/lib/compare";
import { fmt, fmtCompact, fmtDelta, titleCase, tone } from "@/lib/format";
import { CHILD_LEVEL, LEVEL_LABEL, THEME_COLOR, THEMES } from "@/lib/themes";
import { useLang } from "@/lib/lang-context";
import { useT, THEME_EN, LEVEL_LABEL_EN, indName, indDesc, indUnit } from "@/lib/i18n";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div style={{ padding: 20 }}>Loading map…</div> });
interface Cond { ind: string; op: "gt" | "gte" | "lt" | "lte"; val: string }
interface ProfItem { indicator: string; name: string; theme: string; unit: string; direction: string; aux: boolean; agg: string; value: number; kind: string; lo80?: number; hi80?: number; previous?: number | null; rank?: number; of?: number; parent_value?: number | null; province_value?: number | null }
interface Profile { region: { id: string; name: string; level: string; parent_id: string }; parent: { id: string; name: string; level: string } | null; year: number; is_forecast: boolean; items: ProfItem[] }
const OPS: Record<string, string> = { gt: ">", gte: "≥", lt: "<", lte: "≤" };
type View = "actual" | "forecast" | "diff";
type Tab = "layer" | "profil";


export default function PetaPage() {
  const { lang } = useLang();
  const t = useT(lang);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [inds, setInds] = useState<Indicator[]>([]);
  const [ind, setInd] = useState("miskin");
  const [extra, setExtra] = useState<string[]>([]);
  const [year, setYear] = useState(2026);
  const [diff, setDiff] = useState(false);
  const [kab, setKab] = useState<string | null>(null);
  const [kec, setKec] = useState<string | null>(null);
  const [conds, setConds] = useState<Cond[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("layer");
  const [ready, setReady] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [basemap, setBasemap] = useState<Basemap>("terang");
  const [basemapNote, setBasemapNote] = useState(false);
  const [themeTab, setThemeTab] = useState<string | null>(null);
  const [worstFirst, setWorstFirst] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [showRank, setShowRank] = useState(false);
  const [profTab, setProfTab] = useState<string | null>(null);
  const [mobileOverlay, setMobileOverlay] = useState<"none" | "legend" | "rank">("none");
  const [rankCollapsed, setRankCollapsed] = useState(false);

  const [geoAll, setGeoAll] = useState<GeoFC | null>(null);
  const [data, setData] = useState<DataResp | null>(null);
  const [extraData, setExtraData] = useState<Record<string, DataResp>>({});
  const [matched, setMatched] = useState<Set<string> | null>(null);
  const [nMatch, setNMatch] = useState<number | null>(null);
  const [prov, setProv] = useState<Record<string, SeriesResp>>({});
  const [detail, setDetail] = useState<SeriesResp | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [crumb, setCrumb] = useState<Record<string, string>>({});
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [cmp, setCmpState] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const mapRef = useRef<MapHandle>(null);

  const level: Level = kec ? "desa" : kab ? "kecamatan" : "kabupaten";
  const parentId = kec ?? kab;
  const last = meta?.last_actual ?? 2025;
  const years = useMemo(() => (meta ? [...meta.years, ...meta.forecast_years] : []), [meta]);
  const mode: View = diff ? "diff" : year > last ? "forecast" : "actual";
  const cur = inds.find((i) => i.id === ind);
  const activeTheme = themeTab ?? cur?.theme ?? THEMES[0];
  useEffect(() => { setThemeTab(null); }, [ind]);
  const cards = useMemo(() => inds.filter((i) => !i.aux), [inds]);

  const themeLabel = (th: string) => lang === "en" ? (THEME_EN[th] ?? th) : th;
  const levelLabelFn = (l: string) => lang === "en" ? (LEVEL_LABEL_EN[l] ?? l) : (LEVEL_LABEL[l] ?? l);

  // --- muat meta + baca state dari URL
  useEffect(() => {
    setCmpState(getCmp());
    setBasemap(loadBasemap());
    const onCmp = () => setCmpState(getCmp());
    window.addEventListener("ranau-cmp", onCmp);
    Promise.all([cached<Meta>("/meta"), cached<Indicator[]>("/indicators")]).then(async ([m, i]) => {
      setMeta(m); setInds(i);
      const p = new URLSearchParams(window.location.search);
      const pi = p.get("i"); if (pi && i.some((x) => x.id === pi && !x.aux)) setInd(pi);
      setExtra((p.get("x") ?? "").split(",").filter((x) => i.some((k) => k.id === x)));
      const y = Number(p.get("y")); if (y && [...m.years, ...m.forecast_years].includes(y)) setYear(y);
      setDiff(p.get("m") === "diff");
      let k = p.get("k"); const c = p.get("c");
      if (c && !k) { try { k = (await get<{ parent_id: string }>(`/regions/${c}`)).parent_id; } catch { /* ignore */ } }
      setKab(k); setKec(k ? c : null);
      setConds((p.get("f") ?? "").split(",").filter(Boolean).map((s) => { const [a, b, c2] = s.split(":"); return { ind: a, op: b as Cond["op"], val: c2 }; }));
      setSel(p.get("s")); if (p.get("s")) setTab("profil");
      setReady(true);
    }).catch((e) => setErr(e.message));
    return () => window.removeEventListener("ranau-cmp", onCmp);
  }, []);

  // --- sync state to URL
  useEffect(() => {
    if (!ready) return;
    const p = new URLSearchParams();
    p.set("i", ind); p.set("y", String(year));
    if (kab) p.set("k", kab);
    if (kec) p.set("c", kec);
    if (diff) p.set("m", "diff");
    if (extra.length) p.set("x", extra.join(","));
    const f = conds.filter((c) => c.val !== "" && !isNaN(Number(c.val))).map((c) => `${c.ind}:${c.op}:${c.val}`).join(",");
    if (f) p.set("f", f);
    if (sel) p.set("s", sel);
    window.history.replaceState(null, "", `?${p.toString()}`);
  }, [ready, ind, year, kab, kec, diff, extra, conds, sel]);

  // --- breadcrumb names
  useEffect(() => {
    [kab, kec].forEach((id) => { if (id && !crumb[id]) cached<{ name: string }>(`/regions/${id}`).then((r) => setCrumb((c) => ({ ...c, [id]: r.name }))).catch(() => undefined); });
  }, [kab, kec, crumb]);

  // --- geometry for active level
  useEffect(() => {
    if (!ready) return;
    setGeoAll(null);
    cached<GeoFC>(`/geo/${level}`).then(setGeoAll).catch((e) => setErr(e.message));
  }, [ready, level]);

  const vis = useMemo<GeoFC | null>(() => {
    if (!geoAll) return null;
    if (!parentId) return geoAll;
    return { ...geoAll, features: geoAll.features.filter((f) => f.properties.parent_id === parentId) };
  }, [geoAll, parentId]);
  const names = useMemo(() => Object.fromEntries((geoAll?.features ?? []).map((f) => [f.properties.region_id, f.properties.name])), [geoAll]);

  const fetchData = useCallback((i: string) => cached<DataResp>(`/data?indicator=${i}&year=${year}&level=${level}&mode=${mode}&base=${last}`), [year, level, mode, last]);
  useEffect(() => {
    if (!ready) return;
    setData(null);
    fetchData(ind).then(setData).catch((e) => setErr(e.message));
  }, [ready, ind, fetchData]);
  useEffect(() => {
    if (!ready) return;
    Promise.all(extra.map((i) => fetchData(i).then((d) => [i, d] as const))).then((r) => setExtraData(Object.fromEntries(r))).catch(() => undefined);
  }, [ready, extra, fetchData]);

  const visValues = useMemo(() => {
    if (!data || !vis) return null;
    const o: Record<string, DataResp["values"][string]> = {};
    for (const f of vis.features) { const v = data.values[f.properties.region_id]; if (v) o[f.properties.region_id] = v; }
    return o;
  }, [data, vis]);
  const scale = useMemo(() => (visValues ? makeScale(Object.values(visValues).map((v) => v.value), mode === "diff") : null), [visValues, mode]);
  const noData = vis && visValues ? vis.features.length - Object.keys(visValues).length : 0;

  // --- indicator cards: province values
  useEffect(() => {
    if (!ready || !inds.length) return;
    Promise.all(cards.map((i) => cached<SeriesResp>(`/regions/18/series?indicator=${i.id}`).then((s) => [i.id, s] as const))).then((r) => setProv(Object.fromEntries(r))).catch(() => undefined);
  }, [ready, inds, cards]);

  // --- AND filter (server)
  useEffect(() => {
    const valid = conds.filter((c) => c.val !== "" && !isNaN(Number(c.val)));
    if (!ready || !valid.length) { setMatched(null); setNMatch(null); return; }
    const q = valid.map((c) => `c=${c.ind}:${c.op}:${c.val}`).join("&");
    const timer = setTimeout(() => get<{ ids: string[] }>(`/filter?level=${level}&year=${year}&mode=${mode}&${q}`).then((r) => {
      const vs = new Set(vis?.features.map((f) => f.properties.region_id));
      const ids = r.ids.filter((x) => vs.has(x));
      setMatched(new Set(ids)); setNMatch(ids.length);
    }).catch((e) => setErr(e.message)), 250);
    return () => clearTimeout(timer);
  }, [ready, conds, level, year, mode, vis]);

  // --- profile & series for selected region
  useEffect(() => {
    if (!sel) { setDetail(null); setProfile(null); return; }
    cached<SeriesResp>(`/regions/${sel}/series?indicator=${ind}`).then(setDetail).catch(() => setDetail(null));
  }, [sel, ind]);
  useEffect(() => {
    if (!sel) return;
    cached<Profile>(`/regions/${sel}/profile?year=${year}`).then(setProfile).catch(() => setProfile(null));
  }, [sel, year]);

  // --- drill-down navigation
  const activate = useCallback((id: string) => {
    setSel(id); setTab("profil"); setShowAll(false);
    if (level === "kabupaten") { setKab(id); setKec(null); }
    else if (level === "kecamatan") setKec(id);
  }, [level]);
  const goRoot = () => { setKab(null); setKec(null); setSel(null); setTab("layer"); };
  const goKab = () => { setKec(null); setSel(kab); setTab("profil"); };
  const goKec = () => { setSel(kec); setTab("profil"); };
  const goBack = () => { if (kec) goKab(); else goRoot(); };

  const setView = (v: View) => {
    if (v === "actual") { setDiff(false); if (year > last) setYear(last); }
    else { setDiff(v === "diff"); if (year <= last) setYear(last + 1); }
  };
  const toggleExtra = (id: string) => setExtra((x) => (x.includes(id) ? x.filter((k) => k !== id) : [...x, id]));

  // --- region ranking (1 = best per indicator direction)
  const ranking = useMemo(() => {
    if (!visValues || !cur) return [];
    const low = cur.direction === "low";
    const rows = Object.entries(visValues).map(([id, v]) => ({ id, name: names[id] ?? id, v }));
    rows.sort((a, b) => (low ? a.v.value - b.v.value : b.v.value - a.v.value));
    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  }, [visValues, cur, names]);
  const rankShown = useMemo(() => { const r = worstFirst ? [...ranking].reverse() : ranking; return showAll ? r : r.slice(0, 15); }, [ranking, worstFirst, showAll]);
  const rankMax = useMemo(() => Math.max(1e-9, ...ranking.map((r) => Math.abs(r.v.value))), [ranking]);

  const hovered = hover && data?.values[hover.id] && cur ? { name: titleCase(names[hover.id] ?? hover.id), v: data.values[hover.id] } : null;
  const shareLink = async () => { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const exportImg = async () => {
    if (!cur || !mapRef.current) return;
    const where = kec ? titleCase(crumb[kec] ?? "") : kab ? titleCase(crumb[kab] ?? "") : "Provinsi Lampung";
    const url = await mapRef.current.exportPng(
      [`RANAU – ${indName(cur, lang)}`, `${where} · ${levelLabelFn(level)} · ${year}${year > last ? lang === "id" ? " (proyeksi)" : " (forecast)" : ""}${diff ? lang === "id" ? ` · selisih terhadap ${last}` : ` · diff vs ${last}` : ""}`, cur.status === "nyata" ? (lang === "id" ? "Data nyata" : "Real data") : cur.status === "campuran" ? (lang === "id" ? "Campuran data nyata dan dummy" : "Mixed real and dummy data") : (lang === "id" ? "Data dummy untuk pengembangan – bukan data resmi" : "Dummy data for development – not official data")],
      scale, diff ? (lang === "id" ? "selisih" : "difference") : indUnit(cur, lang),
    );
    const a = document.createElement("a"); a.href = url; a.download = `ranau_${ind}_${level}_${year}.png`; a.click();
  };
  const editCond = (c: Cond, k: number) => setConds((x) => x.map((y, n) => (n === k ? { ...y, ...c } : y)));
  const selName = sel ? titleCase((profile?.region.id === sel ? profile.region.name : names[sel]) ?? crumb[sel] ?? sel) : "";
  const inCmp = !!sel && cmp.includes(sel);

  return (
    <div className="map-shell">
      <aside className={`map-panel ${collapsed ? "collapsed" : ""}`} aria-label={t.map_panel_aria}>
        <div className="flex gap-2 mb-3 flex-wrap items-center">
          <button className="btn" onClick={() => setCollapsed(true)} aria-label={t.map_collapse_aria}>{t.map_collapse}</button>
          <button className="btn" onClick={shareLink}>{copied ? t.map_copy_link_done : t.map_copy_link}</button>
          <button className="btn" onClick={exportImg}>{t.map_download_img}</button>
        </div>
        {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}

        <div role="tablist" className="seg" style={{ width: "100%", marginBottom: 6 }}>
          {([["layer", t.map_tab_indicator], ["profil", t.map_tab_profile]] as [Tab, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} style={{ flex: 1 }}>{l}</button>
          ))}
        </div>

        {tab === "layer" && (
          <>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="panel-h">{t.map_data_mode}</legend>
              <div role="tablist" className="seg" style={{ width: "100%" }}>
                {([["actual", t.map_historical], ["forecast", t.map_forecast], ["diff", t.map_diff]] as [View, string][]).map(([k, l]) => (
                  <button key={k} role="tab" aria-selected={mode === k} onClick={() => setView(k)} style={{ flex: 1 }}>{l}</button>
                ))}
              </div>
              {diff && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>{t.map_diff_note(year, last)}</div>}
            </fieldset>

            <div className="panel-h">{lang === "id" ? "Indikator" : "Indicator"} <span style={{ fontWeight: 400, textTransform: "none", letterSpacing: 0 }}>{t.map_indicator_hint}</span></div>
            <div role="tablist" aria-label={t.map_themes_aria} className="theme-tabs">
              {THEMES.map((th) => (
                <button key={th} role="tab" aria-selected={activeTheme === th} className="theme-tab" style={{ ["--tc" as string]: THEME_COLOR[th] }} onClick={() => setThemeTab(th)}>
                  <ThemeIcon theme={th} size={19} />
                  <span>{themeLabel(th)}</span>
                </button>
              ))}
            </div>
            {(() => {
              const th = activeTheme;
              const list = cards.filter((i) => i.theme === th);
              return (
                <div role="tabpanel" style={{ margin: "12px 0 10px" }}>
                  <div style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 8px 2px" }}>{t.map_indicator_count(list.length, themeLabel(th))}</div>
                  <div className="grid gap-2">
                    {list.map((i) => {
                      const s = prov[i.id];
                      const pv = s ? [...s.actual, ...s.forecast.map((f) => ({ year: f.year, value: f.yhat }))].find((p) => p.year === year) : null;
                      const active = i.id === ind;
                      return (
                        <div key={i.id} className={`ic ${active ? "active" : ""}`} style={{ ["--tc" as string]: THEME_COLOR[th] }}>
                          <button className="ic-main" onClick={() => { setInd(i.id); setExtra((x) => x.filter((k) => k !== i.id)); }} aria-pressed={active}>
                            <span className="ic-ico"><ThemeIcon theme={th} size={18} /></span>
                            <span className="ic-body">
                              <span className="ic-name">{indName(i, lang)} {i.status && i.status !== "dummy" && <span className={`badge ${provBadge(i.status).cls}`}>{provBadge(i.status).text}</span>}</span>
                              {pv && (i.unit === "%" || i.unit.startsWith("skor")) && <span aria-hidden className="ic-bar"><span style={{ width: `${Math.min(100, Math.max(0, pv.value))}%` }} /></span>}
                            </span>
                            {pv && (
                              <span className="ic-val">
                                <strong>{i.unit === "%" ? fmt(pv.value, "%") : fmt(pv.value, "")}</strong>
                                {i.unit !== "%" && !i.unit.startsWith("skor") && <small>{indUnit(i, lang)}</small>}
                              </span>
                            )}
                          </button>
                          <span className="ic-side">
                            <span className="ic-info" title={`${indDesc(i, lang)} (${year}, ${lang === "id" ? "nilai provinsi" : "provincial value"})`} aria-label={indDesc(i, lang)} tabIndex={0}>i</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <details className="card-flat" style={{ padding: 12, margin: "14px 0" }} open={conds.length > 0}>
              <summary style={{ cursor: "pointer", fontWeight: 700 }}>{t.map_filter_title(nMatch)}</summary>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: "6px 0" }}>{t.map_filter_desc}</p>
              {conds.map((c, k) => (
                <div key={k} className="flex gap-1 mb-1 items-center">
                  <select className="field" style={{ flex: 1, minWidth: 0 }} aria-label={t.map_filter_ind_aria} value={c.ind} onChange={(e) => editCond({ ...c, ind: e.target.value }, k)}>{cards.map((i) => <option key={i.id} value={i.id}>{indName(i, lang)}</option>)}</select>
                  <select className="field" aria-label={t.map_filter_op_aria} value={c.op} onChange={(e) => editCond({ ...c, op: e.target.value as Cond["op"] }, k)}>{Object.entries(OPS).map(([o, s]) => <option key={o} value={o}>{s}</option>)}</select>
                  <input className="field" style={{ width: 70 }} inputMode="decimal" aria-label={t.map_filter_val_aria} value={c.val} onChange={(e) => editCond({ ...c, val: e.target.value }, k)} />
                  <button className="btn" aria-label={t.map_filter_del_aria} onClick={() => setConds((x) => x.filter((_, n) => n !== k))}>✕</button>
                </div>
              ))}
              <div className="flex gap-2 mt-2">
                <button className="btn" onClick={() => setConds((x) => [...x, { ind, op: "gt", val: "" }])}>{t.map_add_cond}</button>
                {conds.length > 0 && <button className="btn" onClick={() => setConds([])}>{t.map_reset}</button>}
              </div>
            </details>
          </>
        )}


        {tab === "profil" && (
          <section aria-live="polite">
            {!sel && <p style={{ color: "var(--muted)" }}>{t.map_no_region}</p>}
            {sel && (
              <>
                <div className="flex justify-between items-start gap-2" style={{ marginTop: 6 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 22, color: "var(--brand)" }}>{selName}</h2>
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      {profile ? levelLabelFn(profile.region.level) : ""}{profile?.parent && profile.parent.level !== "provinsi" ? ` · ${titleCase(profile.parent.name)}` : ""}{" · "}{year}{year > last ? (lang === "id" ? " (proyeksi)" : " (forecast)") : ""}
                    </div>
                  </div>
                  <button className="btn" onClick={() => setSel(null)} aria-label={t.map_close_profile}>✕</button>
                </div>
                <div className="flex gap-2 flex-wrap" style={{ margin: "10px 0" }}>
                  <button className="btn" onClick={() => setCmpState(toggleCmp(sel))} disabled={!inCmp && cmp.length >= CMP_MAX} title={t.map_compare_max(CMP_MAX)}>{inCmp ? t.map_in_compare : t.map_compare_add}</button>
                  <Link href={`/wilayah/${sel}?i=${ind}`} className="btn btn-primary">{t.map_detail}</Link>
                </div>
                {profile && profile.region.id === sel && (
                  <>
                    {profile.region.level !== "desa" && <p style={{ fontSize: 12.5, color: "var(--muted)", margin: "0 0 8px" }}>{t.map_aggregation_note}</p>}
                    {(() => {
                      const availThemes = THEMES.filter((th) => profile.items.some((i) => i.theme === th && !i.aux));
                      const activeProfTab = (profTab && availThemes.includes(profTab as typeof THEMES[number]) ? profTab : availThemes[0]) ?? null;
                      const rows = activeProfTab ? profile.items.filter((i) => i.theme === activeProfTab && !i.aux) : [];
                      return (
                        <>
                          <div role="tablist" aria-label={t.map_prof_aspects_aria} className="theme-tabs" style={{ marginBottom: 8 }}>
                            {availThemes.map((th) => (
                              <button key={th} role="tab" aria-selected={activeProfTab === th} className="theme-tab"
                                style={{ ["--tc" as string]: THEME_COLOR[th] }}
                                onClick={() => setProfTab(th)}>
                                <ThemeIcon theme={th} size={16} />
                                <span style={{ fontSize: 11 }}>{themeLabel(th)}</span>
                              </button>
                            ))}
                          </div>
                          <div className="card-flat" style={{ overflow: "hidden" }}>
                            {rows.map((r) => {
                              const d = r.previous != null ? r.value - r.previous : null;
                              const tn = d != null ? tone(r.direction, d) : "neutral";
                              return (
                                <button key={r.indicator} className="prof-row" onClick={() => { setInd(r.indicator); setTab("layer"); }} title={lang === "id" ? "Tampilkan indikator ini di peta" : "Show this indicator on the map"}>
                                  <span style={{ flex: 1, textAlign: "left", fontSize: 13 }}>{indName({ id: r.indicator, name: r.name }, lang)} <span style={{ color: "var(--muted)", fontSize: 11 }}>{r.agg === "jumlah" ? "Σ" : "x̄"}</span></span>
                                  <span style={{ textAlign: "right" }}>
                                    <strong style={{ fontSize: 14 }}>{fmt(r.value, r.unit)}</strong>
                                    {d != null && Math.abs(d) > 1e-9 && <span style={{ display: "block", fontSize: 11, color: tn === "good" ? "var(--good)" : tn === "bad" ? "var(--bad)" : "var(--muted)" }}>{d > 0 ? "▲" : "▼"} {fmtDelta(d, r.unit)}</span>}
                                  </span>
                                  {r.rank != null && (
                                    <span className="rank-chip" title={`${lang === "id" ? "Peringkat" : "Rank"} ${r.rank} ${lang === "id" ? "dari" : "of"} ${r.of} ${CHILD_LEVEL[profile.parent?.level ?? ""] ?? profile.region.level} ${lang === "id" ? "di" : "in"} ${profile.parent ? titleCase(profile.parent.name) : "Lampung"}`}>
                                      #{r.rank}<small>/{r.of}</small>
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      );
                    })()}
                    {profile.items.filter((i) => i.aux).map((r) => (
                      <div key={r.indicator} className="card-flat" style={{ padding: "8px 12px", display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                        <span>{indName({ id: r.indicator, name: r.name }, lang)} <span style={{ color: "var(--muted)", fontSize: 11 }}>{r.agg === "jumlah" ? "Σ" : "x̄"}</span></span><strong>{fmt(r.value, r.unit)}</strong>
                      </div>
                    ))}
                  </>
                )}
                {detail && cur && (
                  <div style={{ marginTop: 12 }}>
                    <div className="panel-h" style={{ marginTop: 0 }}>{t.map_trend}{indName(cur, lang)}</div>
                    <SeriesChart s={detail} height={190} compact showCompare={false} />
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </aside>

      <div className="map-canvas">
        <div className="map-top-bar">
          {collapsed && <button className="btn float" onClick={() => setCollapsed(false)} aria-label={t.map_panel_open_aria}>{t.map_panel_btn}</button>}
          <nav className="float crumbs" aria-label={lang === "id" ? "Posisi wilayah" : "Region breadcrumb"}>
            {parentId && <button className="crumb" onClick={goBack} aria-label={t.map_back_aria}>{t.map_back}</button>}
            <button className="crumb" onClick={goRoot} aria-current={!kab ? "page" : undefined}>{t.map_lampung}</button>
            {kab && <><span aria-hidden>›</span><button className="crumb" onClick={goKab} aria-current={!kec ? "page" : undefined}>{titleCase(crumb[kab] ?? "…")}</button></>}
            {kec && <><span aria-hidden>›</span><button className="crumb" onClick={goKec} aria-current="page">{titleCase(crumb[kec] ?? "…")}</button></>}
            <span className="crumb-level">{levelLabelFn(level)} ({vis?.features.length ?? "…"})</span>
          </nav>
          {cmp.length > 0 && <Link href={`/bandingkan?i=${ind}`} className="btn float">{t.map_compare_btn(cmp.length)}</Link>}
          <div className="mobile-map-toggles">
            <button className={`btn float ${mobileOverlay === "legend" ? "btn-primary" : ""}`} onClick={() => setMobileOverlay(o => o === "legend" ? "none" : "legend")}>{t.map_legend}</button>
            <button className={`btn float ${mobileOverlay === "rank" ? "btn-primary" : ""}`} onClick={() => setMobileOverlay(o => o === "rank" ? "none" : "rank")}>{t.map_rank_btn}</button>
          </div>
        </div>

        <MapView ref={mapRef} geo={vis} values={visValues} scale={scale} matched={matched} selected={sel} hovered={hover?.id ?? null} basemap={basemap} onBasemapFail={() => { setBasemap("terang"); setBasemapNote(true); }} onHover={setHover} onSelect={activate} />

        {hover && hover.x > 0 && hovered && cur && (
          <div role="tooltip" style={{ position: "absolute", left: hover.x + 14, top: hover.y + 14, pointerEvents: "none", zIndex: 6, maxWidth: 270 }} className="card">
            <div style={{ padding: "9px 11px" }}>
              <strong>{hovered.name}</strong>
              <div style={{ fontSize: 13 }}>{indName(cur, lang)}: <strong>{fmt(hovered.v.value, diff ? "" : cur.unit)}</strong> {hovered.v.kind === "forecast" && !diff && <span className="badge badge-fc">{t.map_forecast_badge}</span>}</div>
              {hovered.v.lo80 != null && !diff && <div style={{ fontSize: 12, color: "var(--muted)" }}>80%: {fmt(hovered.v.lo80, cur.unit)} – {fmt(hovered.v.hi80, cur.unit)}</div>}
              {extra.map((x) => { const d = extraData[x]?.values[hover.id]; const xi = inds.find((i) => i.id === x); return d && xi ? <div key={x} style={{ fontSize: 12 }}>{indName(xi, lang)}: {fmt(d.value, diff ? "" : xi.unit)}</div> : null; })}
              <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>
                {level === "desa" ? t.map_tooltip_desa : level === "kabupaten" ? t.map_tooltip_kab : t.map_tooltip_kec}
              </div>
            </div>
          </div>
        )}

        {meta && (
          <div className="float map-year-slider">
            <YearSlider years={years} lastActual={last} value={year} onChange={setYear} />
          </div>
        )}

        {scale && cur && (
          <div className={`map-side-overlay ${mobileOverlay !== "none" ? "mobile-open" : ""}`}>
            <div className="mobile-overlay-header">
              <span style={{ fontWeight: 700, fontSize: 13 }}>{mobileOverlay === "legend" ? t.map_legend_title : t.map_rank_panel_title}</span>
              <button className="btn" style={{ padding: "4px 8px", fontSize: 12 }} onClick={() => setMobileOverlay("none")}>{t.map_close}</button>
            </div>

            {/* Legend */}
            <div className={`float map-legend-box ${mobileOverlay === "legend" ? "mobile-show" : ""}`} style={{ padding: "11px 14px 10px" }} role="group" aria-label={t.map_legend}>
              <div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.3 }}>{indName(cur, lang)}</div>
              <div style={{ fontSize: 11.5, color: "var(--muted)", marginBottom: 7 }}>
                {year}{year > last ? (lang === "id" ? " (proyeksi)" : " (forecast)") : ""}{diff ? t.map_diff_vs(last) : ` · ${indUnit(cur, lang)}`}
              </div>
              <div aria-hidden style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", boxShadow: "inset 0 0 0 1px rgba(15,31,61,.12)" }}>
                {scale.colors.map((c) => <span key={c} style={{ flex: 1, background: c }} />)}
              </div>
              <div className="flex justify-between" style={{ fontSize: 10.5, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
                {scale.breaks.map((b, i) => <span key={i}>{diff && b > 0 ? "+" : ""}{fmtCompact(b)}</span>)}
              </div>
              <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6 }}>
                {t.map_legend_classes(diff, cur.direction)}
                {noData > 0 && t.map_no_data(noData)}
              </div>
              <div style={{ marginTop: 5 }}><span className={`badge ${provBadge(cur.status).cls}`}>{provBadge(cur.status).text}</span> {year > last && <span className="badge badge-fc">{t.map_forecast_badge}</span>}</div>
            </div>

            {/* Ranking */}
            {ranking.length > 0 && (
              <div className={`float map-rank-box ${mobileOverlay === "rank" ? "mobile-show" : ""}`} style={{ padding: "10px 14px 10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: rankCollapsed ? 0 : 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>{t.map_rank_title(levelLabelFn(level))}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>{t.map_rank_regions(ranking.length)}</span>
                    <button
                      className="btn"
                      style={{ padding: "2px 8px", fontSize: 11 }}
                      aria-label={rankCollapsed ? t.map_rank_expand_aria : t.map_rank_collapse_aria}
                      onClick={() => setRankCollapsed((x) => !x)}
                    >{rankCollapsed ? t.map_rank_expand : t.map_rank_collapse_btn}</button>
                  </div>
                </div>
                {!rankCollapsed && (
                  <>
                    <div style={{ fontSize: 11.5, color: "var(--muted)", marginBottom: 6 }}>
                      #1 = {cur.direction === "low" ? t.map_rank_1_low : cur.direction === "high" ? t.map_rank_1_high : t.map_rank_1_largest}
                    </div>
                    <div className="flex gap-2 mb-2">
                      <div className="seg" role="tablist">
                        <button role="tab" aria-selected={!worstFirst} onClick={() => setWorstFirst(false)} style={{ flex: 1 }}>{t.map_best}</button>
                        <button role="tab" aria-selected={worstFirst} onClick={() => setWorstFirst(true)} style={{ flex: 1 }}>{t.map_worst}</button>
                      </div>
                    </div>
                    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 4, maxHeight: 320, overflowY: "auto" }}>
                      {rankShown.map((r) => (
                        <li key={r.id}>
                          <button onClick={() => activate(r.id)} onMouseEnter={() => setHover({ id: r.id, x: 0, y: 0 })} onMouseLeave={() => setHover(null)}
                            className="rank-row" aria-label={t.map_rank_aria(r.rank, r.name)}>
                            <span className="rank-badge">{r.rank}</span>
                            <span style={{ flex: 1, minWidth: 0 }}>
                              <span style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 13.5 }}>
                                <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{titleCase(r.name)}</span>
                                <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--muted)" }}>{fmt(r.v.value, diff ? "" : cur.unit)}</span>
                              </span>
                              <span aria-hidden style={{ display: "block", height: 5, background: "var(--chip)", borderRadius: 3, marginTop: 3 }}>
                                <span style={{ display: "block", height: 5, borderRadius: 3, width: `${Math.max(3, (Math.abs(r.v.value) / rankMax) * 100)}%`, background: scale?.color(r.v.value) ?? "var(--accent)" }} />
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ol>
                    {ranking.length > 15 && <button className="btn" style={{ marginTop: 8, width: "100%" }} onClick={() => setShowAll((x) => !x)}>{showAll ? t.map_ringkas : t.map_show_all(ranking.length)}</button>}
                  </>
                )}
              </div>
            )}

          </div>
        )}
        {basemapNote && <div className="float" role="status" style={{ position: "absolute", left: "50%", top: 70, transform: "translateX(-50%)", padding: "8px 14px", fontSize: 13, zIndex: 5 }}>{t.map_tile_error} <button className="crumb" onClick={() => setBasemapNote(false)}>{t.map_tile_close}</button></div>}
        <div className="bm-wrap"><BasemapPicker value={basemap} onChange={(b) => { setBasemap(b); saveBasemap(b); }} /></div>
      </div>
    </div>
  );
}
