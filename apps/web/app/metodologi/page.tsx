"use client";
import { useEffect, useMemo, useState } from "react";
import { cached, Indicator, LEVELS, Meta } from "@/lib/api";
import { fmtNum } from "@/lib/format";
import { THEME_COLOR, THEMES } from "@/lib/themes";
import ThemeIcon from "@/components/ThemeIcon";
import { useLang } from "@/lib/lang-context";
import { useT, THEME_EN, LEVEL_LABEL_EN, indName, indDesc, indUnit } from "@/lib/i18n";

interface M {
  model_id: number; indicator: string; indicator_name: string; level: string; algo: string; label: string; version: string; trained_at: string;
  mae: number; rmse: number; smape: number; backtest_folds: number[]; backtest: string; baseline: string; baseline_mae: number; beats_baseline: boolean;
  coverage80: number; coverage95: number; n_regions: number; n_estimated: number; imputation?: { n: number; mae: number | null; mae_baseline: number | null }; warnings: string[];
}
type Tab = "cara" | "indikator" | "batas";
const NOISE = "Hanya 5 titik";

export default function Metodologi() {
  const { lang } = useLang();
  const t = useT(lang);
  const [inds, setInds] = useState<Indicator[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [m, setM] = useState<{ items: M[]; summary: { models: number; beat_baseline: number; coverage80_in_range: number } } | null>(null);
  const [tab, setTab] = useState<Tab>("cara");
  const [theme, setTheme] = useState<string>(THEMES[0]);
  const [sel, setSel] = useState<string>("");
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([cached<Indicator[]>("/indicators"), cached<Meta>("/meta"), cached<typeof m>("/models/metrics")])
      .then(([i, mt, mm]) => { setInds(i); setMeta(mt); setM(mm); }).catch((e) => setErr(e.message));
    const h = window.location.hash.replace("#", "");
    if (h === "indikator" || h === "batas" || h === "cara") setTab(h);
  }, []);

  const list = useMemo(() => inds.filter((i) => i.theme === theme), [inds, theme]);
  const cur = list.find((i) => i.id === sel) ?? list[0];
  const models = (m?.items ?? []).filter((x) => x.indicator === cur?.id);
  const warn = (m?.items ?? []).filter((x) => x.warnings.some((w) => !w.startsWith(NOISE)));
  const switchTab = (tab2: Tab) => { setTab(tab2); history.replaceState(null, "", `#${tab2}`); };

  const themeLabel = (th: string) => lang === "en" ? (THEME_EN[th] ?? th) : th;
  const levelLabel = (lvl: string) => lang === "en" ? (LEVEL_LABEL_EN[lvl] ?? lvl) : (LEVELS.find((l) => l.id === lvl)?.label ?? lvl);

  // Methodology step descriptions (bilingual)
  const steps = lang === "id" ? [
    ["Agregasi ke atas", <>Indikator jumlah (penduduk, padi, usaha, BUMDes, dan sejenisnya) dijumlahkan. Indikator persentase, skor, dan rata-rata dirata-ratakan dengan bobot jumlah penduduk.</>],
    ["Estimasi sel kosong", <>Garis tren per wilayah dari sel yang teramati ditambah efek tahun bersama seluruh wilayah, diiterasi beberapa kali. Akurasinya diuji dengan menyembunyikan 5% sel teramati.</>],
    ["Prediksi 1–3 tahun", <>Satu model global per indikator dan level (<em>pooling</em>), bukan model per desa, karena lima titik per deret terlalu rapuh. Model mempelajari seberapa jauh wilayah mengikuti tren sendiri versus tren induknya.</>],
    ["Baseline dan kandidat ML", <>Baseline wajib: naive, regresi linier tren, rata-rata bergerak 3 tahun. Kandidat ML: tren teredam, ridge pooled, gradient boosting pooled, ensemble linier+ridge, dan ensemble ML. Model ML hanya dipakai bila mengalahkan baseline terbaik. Admin dapat memaksa algoritma tertentu dan mengubah horizon (1–5 tahun).</>],
    ["Backtest rolling-origin", <>Latih 2021–2023 lalu uji 2024; latih 2021–2024 lalu uji 2025. Metrik: MAE, RMSE, sMAPE.</>],
    ["Interval prediksi", <>Lebar dari galat backtest (simpangan baku dan MAD), diperlebar dengan √horizon. Cakupan 80% diuji jujur: sigma lipatan pertama diterapkan pada lipatan kedua.</>],
    ["Wilayah perlu perhatian", <>Per indikator berarah jelas diambil 3 wilayah proyeksi terburuk, lalu kemunculannya dijumlahkan per wilayah. Ini penanda awal, bukan indeks komposit atau penilaian kinerja.</>],
  ] : [
    ["Upward aggregation", <>Count indicators (population, rice, businesses, village funds, etc.) are summed. Percentage, score, and average indicators are population-weighted averages.</>],
    ["Missing-cell estimation", <>A per-region trend line from observed cells plus a shared year effect across all regions, iterated several times. Accuracy is tested by withholding 5% of observed cells.</>],
    ["1–3 year forecasts", <>One global model per indicator and level (<em>pooling</em>), not one model per village, because five time points per series are too few. The model learns how much each region follows its own trend versus the parent trend.</>],
    ["Baselines and ML candidates", <>Required baselines: naive, linear trend regression, 3-year moving average. ML candidates: dampened trend, pooled ridge, pooled gradient boosting, linear+ridge ensemble, and ML ensemble. ML models are used only if they beat the best baseline. Admins can force a specific algorithm and change the horizon (1–5 years).</>],
    ["Rolling-origin backtest", <>Train 2021–2023 then test 2024; train 2021–2024 then test 2025. Metrics: MAE, RMSE, sMAPE.</>],
    ["Forecast intervals", <>Width from backtest errors (standard deviation and MAD), widened by √horizon. 80% coverage is honestly tested: the first fold's sigma is applied to the second fold.</>],
    ["Regions needing attention", <>Per clearly-directional indicator, the 3 worst-forecast regions are taken, then appearances are counted per region. This is an early indicator, not a composite index or performance assessment.</>],
  ];

  const modelRows = lang === "id" ? [
    ["Naive", "Baseline", "Nilai tahun terakhir diteruskan."],
    ["Regresi linier tren", "Baseline", "Garis tren per wilayah dari lima titik."],
    ["Rata-rata bergerak 3 tahun", "Baseline", "Rata-rata tiga tahun terakhir."],
    ["Tren teredam", "ML", "Tren linier yang melandai seiring horizon."],
    ["Ridge pooled", "ML", "Satu model untuk semua wilayah dengan penyusutan ke tren induk."],
    ["Gradient boosting pooled", "ML", "Pohon keputusan bertahap (stump) pada fitur tren dan konteks wilayah."],
    ["Ensemble linier+ridge, ensemble ML", "ML", "Rata-rata beberapa model; dipakai bila MAE backtest lebih rendah."],
  ] : [
    ["Naive", "Baseline", "Last year's value carried forward."],
    ["Linear trend regression", "Baseline", "Per-region trend line from five points."],
    ["3-year moving average", "Baseline", "Average of the last three years."],
    ["Dampened trend", "ML", "Linear trend that flattens out over the horizon."],
    ["Pooled ridge", "ML", "One model for all regions with shrinkage toward the parent trend."],
    ["Pooled gradient boosting", "ML", "Stepwise decision trees (stumps) on trend features and regional context."],
    ["Linear+ridge ensemble, ML ensemble", "ML", "Average of several models; used when backtest MAE is lower."],
  ];

  const limitsList = lang === "id" ? [
    "Hanya lima titik waktu per deret; proyeksi 2–3 tahun semakin tidak pasti (interval melebar).",
    "Model tidak mengenal sebab (kebijakan, bencana, program); lonjakan satu tahun dapat memengaruhi tren.",
    "Kabupaten/kota hanya 15 wilayah sehingga uji cakupan interval di level ini kurang stabil.",
    "Dua kecamatan 'Hutan' (kode 999) tidak memiliki desa dan dikecualikan dari data indikator.",
    "Kecamatan Umpu Semenguk batasnya dibentuk dari gabungan desa karena tidak ada pada berkas kecamatan.",
    "Daftar indikator adalah usulan berdasarkan standar desa (IDM, PODES), bukan daftar resmi SIKOP.",
    "Hasil adalah penanda awal untuk ditelusuri, bukan penilaian kinerja daerah.",
  ] : [
    "Only five time points per series; 2–3 year forecasts become increasingly uncertain (intervals widen).",
    "The model does not know causes (policy, disaster, programs); a one-year spike can influence the trend.",
    "Only 15 regencies/cities, so interval-coverage tests at this level are less stable.",
    "Two 'Forest' sub-districts (code 999) have no villages and are excluded from indicator data.",
    "Umpu Semenguk sub-district's boundary is formed from merged villages because it was absent from the sub-district file.",
    "The indicator list is a proposal based on village standards (IDM, PODES), not the official SIKOP list.",
    "Results are early indicators to investigate, not regional performance assessments.",
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 prose-page">
      <h1 className="page-title">{t.method_title}</h1>
      <p className="lead" style={{ marginBottom: 18 }}>{t.method_lead}</p>
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}

      <div role="tablist" className="seg" style={{ marginBottom: 20, maxWidth: "100%", overflowX: "auto" }}>
        {([["cara", t.method_tab_how], ["indikator", t.method_tab_indicators], ["batas", t.method_tab_limits]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => switchTab(k)} style={{ whiteSpace: "nowrap" }}>{l}</button>
        ))}
      </div>

      {tab === "cara" && (
        <div className="grid gap-4">
          <section className="card" style={{ padding: 20 }}>
            <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>{t.method_data_source}</h2>
            <p>
              <span className="badge badge-dummy">{t.badge_dummy}</span>{" "}
              {lang === "id"
                ? <>Seluruh angka pada versi ini adalah <strong>data dummy (dummy-v1)</strong> yang dibangkitkan dengan skrip reproduksibel (seed tetap) agar sistem dapat dibangun dan diuji. Angka meniru karakter data nyata Lampung (wilayah bertetangga bernilai mirip, tren landai, efek tahun bersama, korelasi antar indikator, dan beberapa anomali satu tahun), tetapi <strong>bukan data resmi</strong>.</>
                : <>All figures in this version are <strong>dummy data (dummy-v1)</strong> generated with a reproducible script (fixed seed) so the system can be built and tested. The figures mimic real Lampung data characteristics (neighboring regions have similar values, gentle trends, shared year effects, inter-indicator correlations, and a few one-year anomalies), but are <strong>not official data</strong>.</>
              }
            </p>
            <p style={{ marginBottom: 0 }}>
              {lang === "id"
                ? <>Batas wilayah: {meta ? `${meta.counts.kabupaten} kabupaten/kota, ${meta.counts.kecamatan} kecamatan, ${meta.counts.desa} desa` : "…"} (WGS84/EPSG:4326, kunci wilayah = kode BPS/Kemendagri). Data historis {meta?.years[0]}–{meta?.last_actual}; proyeksi {meta?.forecast_years[0]}–{meta?.forecast_years.at(-1)}. Sekitar 5% sel level desa sengaja dikosongkan untuk menguji fitur <em>estimasi</em>.</>
                : <>Administrative boundaries: {meta ? `${meta.counts.kabupaten} regencies/cities, ${meta.counts.kecamatan} sub-districts, ${meta.counts.desa} villages` : "…"} (WGS84/EPSG:4326, region key = BPS/Kemendagri code). Historical data {meta?.years[0]}–{meta?.last_actual}; forecasts {meta?.forecast_years[0]}–{meta?.forecast_years.at(-1)}. About 5% of village-level cells are intentionally left empty to test the <em>estimation</em> feature.</>
              }
            </p>
          </section>

          <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))" }}>
            {steps.map(([title, body], k) => (
              <section key={k} className="card" style={{ padding: 18 }}>
                <div className="eyebrow" style={{ marginBottom: 4 }}>{String(k + 1).padStart(2, "0")}</div>
                <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>{title as string}</h3>
                <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>{body as React.ReactNode}</p>
              </section>
            ))}
          </div>

          <section className="card" style={{ padding: 20 }}>
            <h2 style={{ margin: "0 0 10px", fontSize: 20 }}>{t.method_models_title}</h2>
            <div className="tbl-wrap">
              <table className="tbl tbl-compact">
                <thead><tr><th>{t.method_col_model}</th><th>{t.method_col_type}</th><th>{t.method_col_desc}</th></tr></thead>
                <tbody>
                  {modelRows.map(([name, type, desc]) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td><span className={`badge ${type === "Baseline" ? "badge-fc" : "badge-mix"}`}>{type}</span></td>
                      <td>{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === "indikator" && (
        <div>
          {m && <p style={{ marginTop: 0 }}>{t.method_summary(m.summary.beat_baseline, m.summary.models, Math.round(m.summary.beat_baseline / m.summary.models * 100), m.summary.coverage80_in_range)}</p>}

          <div role="tablist" aria-label={t.method_ind_theme_aria} className="theme-tabs" style={{ marginBottom: 14 }}>
            {THEMES.map((th) => (
              <button key={th} role="tab" aria-selected={theme === th} className="theme-tab" style={{ ["--tc" as string]: THEME_COLOR[th] }} onClick={() => { setTheme(th); setSel(""); }}>
                <ThemeIcon theme={th} size={19} /><span>{themeLabel(th)}</span>
              </button>
            ))}
          </div>

          <div className="mt-grid">
            <nav aria-label={t.method_ind_list_aria} className="mt-list" style={{ ["--tc" as string]: THEME_COLOR[theme] }}>
              {list.map((i) => (
                <button key={i.id} className={`mt-item ${cur?.id === i.id ? "on" : ""}`} aria-current={cur?.id === i.id} onClick={() => setSel(i.id)}>{indName(i, lang)}</button>
              ))}
            </nav>

            {cur && (
              <article className="card mt-detail" style={{ ["--tc" as string]: THEME_COLOR[theme] }}>
                <div className="flex items-start gap-3">
                  <span className="ic-ico" style={{ ["--tc" as string]: THEME_COLOR[theme] }}><ThemeIcon theme={theme} size={20} /></span>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ margin: 0, fontSize: 20 }}>{indName(cur, lang)}</h2>
                    <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 14 }}>{indDesc(cur, lang)}</p>
                  </div>
                </div>
                <table className="tbl tbl-kv" style={{ marginTop: 14 }}><tbody>
                  <tr>
                    <th>{t.method_indicator_unit}</th><td>{indUnit(cur, lang)}</td>
                    <th>{t.method_indicator_dir}</th>
                    <td>{cur.direction === "low" ? t.method_direction_low : cur.direction === "high" ? t.method_direction_high : t.method_direction_neutral}</td>
                  </tr>
                  <tr>
                    <th>{t.method_indicator_agg}</th>
                    <td colSpan={3}>{cur.agg === "jumlah" ? t.method_agg_sum : t.method_agg_avg}</td>
                  </tr>
                </tbody></table>
                <div className="mt-formula"><strong>{t.method_indicator_formula}</strong> {cur.formula}</div>

                <h3 style={{ margin: "20px 0 8px", fontSize: 15 }}>{t.method_quality_title}</h3>
                <div className="tbl-wrap">
                  <table className="tbl tbl-compact">
                    <thead><tr>
                      <th>{t.method_col_level}</th><th>{t.method_col_used}</th><th>{t.method_col_status}</th>
                      <th className="num">{t.method_col_mae}</th><th className="num">{t.method_col_mae_base}</th>
                      <th className="num">{t.method_col_rmse}</th><th className="num">{t.method_col_smape}</th>
                      <th className="num">{t.method_col_cov80}</th><th>{t.method_col_backtest}</th>
                    </tr></thead>
                    <tbody>
                      {LEVELS.map((l) => {
                        const r = models.find((x) => x.level === l.id);
                        if (!r) return <tr key={l.id}><td>{levelLabel(l.id)}</td><td colSpan={8} style={{ color: "var(--muted)" }}>{t.method_no_model}</td></tr>;
                        const okCov = r.coverage80 >= 0.7 && r.coverage80 <= 0.9;
                        return (
                          <tr key={l.id}>
                            <td><strong>{levelLabel(l.id)}</strong></td>
                            <td>{r.label}</td>
                            <td><span className={`badge ${r.beats_baseline ? "badge-real" : "badge-dummy"}`}>{r.beats_baseline ? t.method_good : t.method_base}</span></td>
                            <td className="num">{fmtNum(r.mae, 2)}</td><td className="num">{fmtNum(r.baseline_mae, 2)}</td>
                            <td className="num">{fmtNum(r.rmse, 2)}</td><td className="num">{fmtNum(r.smape, 1)}%</td>
                            <td className="num" style={{ color: okCov ? undefined : "var(--warn)", fontWeight: okCov ? undefined : 700 }}>{Math.round(r.coverage80 * 100)}%</td>
                            <td style={{ whiteSpace: "nowrap" }}>{r.backtest_folds.map((x) => fmtNum(x, 2)).join(" / ")}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {models.some((r) => r.n_estimated > 0 && r.imputation && r.imputation.mae != null && r.imputation.mae_baseline != null) && (
                  <p className="tbl-note">
                    {lang === "id" ? "Estimasi sel kosong: " : "Missing-cell estimation: "}
                    {models.filter((r) => r.n_estimated > 0 && r.imputation?.mae != null && r.imputation?.mae_baseline != null).map((r) => `${levelLabel(r.level)} ${r.n_estimated} ${lang === "id" ? "sel" : "cells"} (MAE ${fmtNum(r.imputation!.mae!, 2)} vs ${fmtNum(r.imputation!.mae_baseline!, 2)} ${lang === "id" ? "rata-rata wilayah" : "regional average"})`).join("; ")}.
                  </p>
                )}
                {models.some((r) => r.warnings.some((w) => !w.startsWith(NOISE))) && (
                  <ul className="tbl-note" style={{ color: "var(--warn)", paddingLeft: 18, margin: "6px 0 0" }}>
                    {models.flatMap((r) => r.warnings.filter((w) => !w.startsWith(NOISE)).map((w, k) => <li key={r.model_id + "-" + k}>{levelLabel(r.level)}: {w}</li>))}
                  </ul>
                )}
                <p className="tbl-note">{t.method_note(indUnit(cur, lang), models[0]?.version ?? "–", models[0]?.trained_at ?? "")}</p>
              </article>
            )}
          </div>

          {warn.length > 0 && (
            <details className="card-flat" style={{ padding: 12, marginTop: 14 }}>
              <summary style={{ cursor: "pointer", fontWeight: 700, color: "var(--warn)" }}>{t.method_warnings(warn.length)}</summary>
              <ul style={{ margin: "8px 0 0" }}>{warn.map((w) => <li key={w.model_id} style={{ fontSize: 13.5 }}>{w.indicator_name} ({levelLabel(w.level)}): {w.warnings.filter((x) => !x.startsWith(NOISE)).join(" ")}</li>)}</ul>
            </details>
          )}
        </div>
      )}

      {tab === "batas" && (
        <section className="card" style={{ padding: 20 }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>{t.method_limits_title}</h2>
          <ul>
            {limitsList.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
