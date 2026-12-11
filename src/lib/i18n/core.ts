import { AR } from "./ar";

export type Locale = "en" | "ar";
export const LOCALES: Locale[] = ["en", "ar"];
export const LOCALE_COOKIE = "bl_lang";
export type TFunction = (text: string, vars?: Record<string, string | number>) => string;

/**
 * English source text is the key; Arabic comes from the AR table and falls back to English,
 * so a missing translation never breaks the page. Placeholders use {name}.
 */
export function translate(locale: Locale, text: string, vars?: Record<string, string | number>) {
  let out = locale === "ar" ? (AR[text] ?? text) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

export const makeT = (locale: Locale): TFunction => (text, vars) => translate(locale, text, vars);
export const isLocale = (v: unknown): v is Locale => v === "en" || v === "ar";
/** Gregorian calendar with Latin digits, so dates and scores read consistently in both languages. */
export const intlLocale = (locale: Locale) => (locale === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB");
