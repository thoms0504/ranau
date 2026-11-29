"use client";
import { useLang } from "@/lib/lang-context";
import { useT } from "@/lib/i18n";

export default function Tentang() {
  const { lang } = useLang();
  const t = useT(lang);
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 prose-page">
      <h1 className="page-title">{t.about_title}</h1>
      <p>{t.about_p1}</p>
      <h2>{t.about_data_policy}</h2>
      <ul>
        <li><strong>{t.about_li1_title}</strong> {t.about_li1}</li>
        <li><strong>{t.about_li2_title}</strong> {t.about_li2}</li>
        <li><strong>{t.about_li3_title}</strong> {t.about_li3}</li>
        <li><strong>{t.about_li4_title}</strong> {t.about_li4}</li>
        <li><strong>{t.about_li5_title}</strong> {t.about_li5}</li>
      </ul>
      <h2>{t.about_coverage}</h2>
      <p>{t.about_coverage_text}</p>
    </div>
  );
}
