"use client";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { getTroyTranslation, type LanguageCode } from "../lib/troy-language";
import styles from "./mockup/mockup.module.css";
type LanguageContextValue = { language: LanguageCode; t: (key: string, fallback?: string) => string };
const LanguageContext = createContext<LanguageContextValue | null>(null);
export function LanguageProvider({ children, initialLanguage }: { children: ReactNode; initialLanguage: LanguageCode }) {
  useEffect(() => {
    document.documentElement.lang = initialLanguage === "es-cl" ? "es-CL" : "en-GB";
  }, [initialLanguage]);
  const value = useMemo<LanguageContextValue>(() => ({
    language: initialLanguage,
    t: (key, fallback) => getTroyTranslation(initialLanguage, key, fallback)
  }), [initialLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used within LanguageProvider");
  return value;
}