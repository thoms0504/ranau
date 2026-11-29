"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import SearchPalette from "./SearchPalette";
import { cached, Meta } from "@/lib/api";
import { useLang } from "@/lib/lang-context";
import { useT } from "@/lib/i18n";

type Theme = "light" | "dark" | "system";

function applyTheme(t: Theme) {
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const el = document.documentElement;
  el.classList.add("theme-anim");
  el.setAttribute("data-theme", dark ? "dark" : "light");
  window.setTimeout(() => el.classList.remove("theme-anim"), 450);
}

function Logo() {
  return (
    <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden>
      <rect x="0.5" y="0.5" width="39" height="39" rx="11" fill="var(--brand)" />
      <path d="M8 27 L15 18 L21 23 L27 12 L32 19" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 31 H32" stroke="rgba(255,255,255,.55)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2 3" />
      <circle cx="32" cy="19" r="3" fill="#5eead4" />
    </svg>
  );
}

export default function Header() {
  const path = usePathname();
  const { lang, setLang } = useLang();
  const t = useT(lang);
  const [theme, setTheme] = useState<Theme>("system");
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => { cached<Meta>("/meta").then(setMeta).catch(() => undefined); }, []);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { setTheme((localStorage.getItem("theme") as Theme) || "system"); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const cycle = () => {
    const n: Theme = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    setTheme(n); localStorage.setItem("theme", n); applyTheme(n);
  };

  const NAV = [
    { href: "/", label: t.nav_home },
    { href: "/peta", label: t.nav_map },
    { href: "/bandingkan", label: t.nav_compare },
    { href: "/metodologi", label: t.nav_method },
    { href: "/unduh", label: t.nav_download },
    { href: "/tentang", label: t.nav_about },
  ];

  return (
    <>
      <div role="note" className="ribbon">
        {meta?.status === "nyata"
          ? t.ribbon_real
          : meta?.status === "campuran"
          ? t.ribbon_mixed(meta.label)
          : t.ribbon_dummy}
      </div>
      <header className={"site-header" + (scrolled ? " scrolled" : "")}>
        <div className="nav-row">
          <Link href="/" style={{ color: "inherit", textDecoration: "none" }} className="flex items-center gap-3" aria-label={t.nav_home_aria}>
            <Logo />
            <span style={{ lineHeight: 1.1 }}>
              <strong style={{ fontFamily: "var(--font-display)", fontSize: 21, fontWeight: 800, letterSpacing: ".14em", display: "block", color: "var(--fg)" }}>RANAU</strong>
              <span className="nav-tag" style={{ fontSize: 11.5, color: "var(--muted)", letterSpacing: ".01em" }}>{t.header_subtitle}</span>
            </span>
          </Link>
          <nav aria-label="Navigasi utama" className="nav-main">
            {NAV.map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return <Link key={n.href} href={n.href} className="nav-link" aria-current={active ? "page" : undefined}>{n.label}</Link>;
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setOpen(true)} className="hbtn" aria-label={t.header_search_aria}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              {t.header_search} <kbd style={{ fontSize: 10.5, opacity: .75, border: "1px solid rgba(255,255,255,.35)", borderRadius: 5, padding: "0 5px" }}>Ctrl K</kbd>
            </button>
            <button onClick={cycle} className="hbtn" aria-label={`${lang === "id" ? "Tema" : "Theme"}: ${theme}. ${lang === "id" ? "Klik untuk mengganti" : "Click to change"}`}>
              <span aria-hidden>{theme === "dark" ? "☾" : theme === "light" ? "☀" : "◐"}</span>
              {" "}{theme === "light" ? t.header_theme_light : theme === "dark" ? t.header_theme_dark : t.header_theme_system}
            </button>
            <button
              onClick={() => setLang(lang === "id" ? "en" : "id")}
              className="hbtn"
              aria-label={t.header_lang_aria}
              style={{ fontWeight: 700, letterSpacing: ".04em", minWidth: 36 }}
            >
              {t.lang_switch}
            </button>
          </div>
        </div>
        {open && <SearchPalette onClose={() => setOpen(false)} />}
      </header>
    </>
  );
}
