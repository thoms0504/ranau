"use client";
import Link from "next/link";
import { useLang } from "@/lib/lang-context";
import { useT } from "@/lib/i18n";

export default function Footer() {
  const { lang } = useLang();
  const t = useT(lang);
  return (
    <footer className="site-footer mt-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 grid gap-8" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", fontSize: 14 }}>
        <div>
          <h4>RANAU</h4>
          <p style={{ margin: 0 }}>{t.footer_desc}</p>
        </div>
        <div>
          <h4>{t.footer_explore}</h4>
          <div className="grid gap-1">
            <Link href="/peta">{t.footer_map}</Link>
            <Link href="/metodologi">{t.footer_method}</Link>
            <Link href="/unduh">{t.footer_download}</Link>
            <Link href="/tentang">{t.footer_about}</Link>
          </div>
        </div>
        <div>
          <h4>{t.footer_sources}</h4>
          <p style={{ margin: 0 }}>{t.footer_sources_text}</p>
        </div>
      </div>
      <div style={{ borderTop: "1px solid var(--border)", fontSize: 12.5, padding: "12px 24px", textAlign: "center" }}>{t.footer_bottom}</div>
    </footer>
  );
}
