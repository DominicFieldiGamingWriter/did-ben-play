"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import styles from "./mockup/mockup.module.css";

export type LanguageCode = "en-uk" | "es-cl";

type Dictionary = Record<string, string>;

/**
 * The English dictionary is the source/fallback for all keys.
 * Chilean Spanish entries will be added only from approved wording.
 */
export const translations: Record<LanguageCode, Dictionary> = {
  "en-uk": {
    currentlyPlaying: "Currently Playing",
    awaitingFullTime: "AWAITING FULL TIME",
    lastCompletedMatch: "Last Completed Match",
    goalscorers: "GOALSCORERS",
    assists: "ASSISTS",
    redCards: "RED CARDS",
    benLastMatchSummary: "Ben's last match summary",
    started: "STARTED",
    minutes: "MINUTES",
    subbedOff: "SUBBED OFF",
    scored: "SCORED",
    assisted: "ASSISTED",
    nextMatch: "Next Match",
    upcomingMatches: "Upcoming matches",
    followFacebook: "Follow on Facebook",
    responsibleBetting: "18+ only. Please bet responsibly.",
    visitSite: "Visit DidBenPlay.com"
  },
  "es-cl": {}
};

type LanguageContextValue = {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  t: (key: string, fallback?: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = "didbenplay-language";

function isLanguageCode(value: string | null): value is LanguageCode {
  return value === "en-uk" || value === "es-cl";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>("en-uk");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isLanguageCode(saved)) setLanguageState(saved);
    } catch {
      // Storage can be unavailable in private or restricted browsing contexts.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "es-cl" ? "es-CL" : "en-GB";
  }, [language]);

  const setLanguage = (next: LanguageCode) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The toggle still works for the current page when storage is unavailable.
    }
  };

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (key, fallback) =>
      translations[language][key] ??
      translations["en-uk"][key] ??
      fallback ??
      key
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used within LanguageProvider");
  return value;
}

export function Trans({ id, fallback }: { id: string; fallback?: string }) {
  const { t } = useLanguage();
  return <>{t(id, fallback)}</>;
}

export function LanguageToggle() {
  const { language, setLanguage } = useLanguage();

  return (
    <div className={styles.languageToggle} role="group" aria-label="Choose language">
      <button
        type="button"
        className={language === "en-uk" ? styles.languageOptionActive : styles.languageOption}
        aria-pressed={language === "en-uk"}
        onClick={() => setLanguage("en-uk")}
      >
        EN-UK
      </button>
      <button
        type="button"
        className={language === "es-cl" ? styles.languageOptionActive : styles.languageOption}
        aria-pressed={language === "es-cl"}
        onClick={() => setLanguage("es-cl")}
      >
        ES-CL
      </button>
    </div>
  );
}
