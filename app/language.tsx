"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { getBenTranslation, type LanguageCode } from "../lib/ben-language";
import styles from "./mockup/mockup.module.css";

type LanguageContextValue = { language: LanguageCode; t: (key: string, fallback?: string) => string };
const LanguageContext = createContext<LanguageContextValue | null>(null);

function equivalentLanguagePath(pathname: string, language: LanguageCode): string {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const withoutEnglish =
    clean === "/en-uk" || clean.startsWith("/en-uk/")
      ? clean.slice("/en-uk".length) || "/"
      : clean;

  if (language === "es-cl") {
    return withoutEnglish;
  }

  return withoutEnglish === "/" ? "/en-uk/" : `/en-uk${withoutEnglish}`;
}

export function LanguageProvider({ children, initialLanguage }: { children: ReactNode; initialLanguage: LanguageCode }) {
  useEffect(() => {
    document.documentElement.lang = initialLanguage === "es-cl" ? "es-CL" : "en-GB";
  }, [initialLanguage]);
  const value = useMemo<LanguageContextValue>(() => ({
    language: initialLanguage,
    t: (key, fallback) => getBenTranslation(initialLanguage, key, fallback)
  }), [initialLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used within LanguageProvider");
  return value;
}
export function LanguageToggle() {
  const { language } = useLanguage();
  const pathname = usePathname() || "/";
  const spanishHref = equivalentLanguagePath(pathname, "es-cl");
  const englishHref = equivalentLanguagePath(pathname, "en-uk");

  return (
    <nav className={styles.languageToggle} aria-label="Choose language">
      <Link href={spanishHref} className={language === "es-cl" ? styles.languageOptionActive : styles.languageOption}
        aria-current={language === "es-cl" ? "page" : undefined} hrefLang="es-CL">ES-CL</Link>
      <Link href={englishHref} className={language === "en-uk" ? styles.languageOptionActive : styles.languageOption}
        aria-current={language === "en-uk" ? "page" : undefined} hrefLang="en-GB">EN-UK</Link>
    </nav>
  );
}
