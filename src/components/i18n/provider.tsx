"use client";

import { createContext, useContext, useMemo } from "react";
import { intlLocale, makeT, type Locale } from "@/lib/i18n/core";

const Ctx = createContext<Locale>("en");

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={locale}>{children}</Ctx.Provider>;
}

export function useLocale() {
  return useContext(Ctx);
}

export function useT() {
  const locale = useContext(Ctx);
  return useMemo(() => makeT(locale), [locale]);
}

export function useDateLocale() {
  return intlLocale(useContext(Ctx));
}
