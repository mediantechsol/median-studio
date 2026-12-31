import type { ReactElement } from "react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { ar, type Dict } from "./ar.js";
import { en } from "./en.js";

export type Locale = "ar" | "en";
type Vars = Record<string, string | number>;

const DICTS: Record<Locale, Dict> = { ar, en };

interface I18nValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  setLocale: (locale: Locale) => void;
  t: (key: keyof Dict, vars?: Vars) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

const STORAGE_KEY = "median-studio.locale";

function readStoredLocale(): Locale {
  const stored = typeof localStorage === "undefined" ? null : localStorage.getItem(STORAGE_KEY);
  return stored === "en" ? "en" : "ar";
}

export function I18nProvider({ children }: { children: ReactNode }): ReactElement {
  const [locale, setLocaleState] = useState<Locale>(readStoredLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dict = DICTS[locale];
    return {
      locale,
      dir: locale === "ar" ? "rtl" : "ltr",
      setLocale,
      t: (key, vars) => {
        const template = dict[key] ?? ar[key] ?? String(key);
        if (!vars) return template;
        return Object.entries(vars).reduce((acc, [name, raw]) => acc.replaceAll(`{${name}}`, String(raw)), template);
      },
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
