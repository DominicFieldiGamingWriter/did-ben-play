"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { getBenTranslation, type LanguageCode } from "../lib/ben-language";
import { equivalentLanguagePath } from "../lib/seo";
import styles from "./mockup/mockup.module.css";

type LanguageContextValue = {
  language: LanguageCode;
  notFound: boolean;
  t: (key: string, fallback?: string) => string;
};
const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  children,
  initialLanguage,
  notFound = false
}: {
  children: ReactNode;
  initialLanguage: LanguageCode;
  notFound?: boolean;
}) {
  useEffect(() => {
    document.documentElement.lang = initialLanguage === "es-cl" ? "es-CL" : "en-GB";
  }, [initialLanguage]);
  const value = useMemo<LanguageContextValue>(() => ({
    language: initialLanguage,
    notFound,
    t: (key, fallback) => getBenTranslation(initialLanguage, key, fallback)
  }), [initialLanguage, notFound]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used within LanguageProvider");
  return value;
}
export function LanguageToggle() {
  const { language, notFound } = useLanguage();
  const pathname = usePathname() || "/";
  const spanishHref = notFound ? "/" : equivalentLanguagePath(pathname, "es-cl");
  const englishHref = notFound ? "/en-uk" : equivalentLanguagePath(pathname, "en-uk");

  return (
    <nav className={styles.languageToggle} aria-label="Choose language">
      <Link href={spanishHref} prefetch={notFound ? false : null} className={language === "es-cl" ? styles.languageOptionActive : styles.languageOption}
        aria-current={language === "es-cl" ? "page" : undefined} hrefLang="es-CL">ES-CL</Link>
      <Link href={englishHref} prefetch={notFound ? false : null} className={language === "en-uk" ? styles.languageOptionActive : styles.languageOption}
        aria-current={language === "en-uk" ? "page" : undefined} hrefLang="en-GB">EN-UK</Link>
    </nav>
  );
}
