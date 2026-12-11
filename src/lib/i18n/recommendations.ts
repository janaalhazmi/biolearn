import type { Recommendation } from "@/lib/readiness";
import type { TFunction } from "./core";

/** Lecture names and topics stay in English (they come from the slides); the sentence around them is translated. */
export const localizeRecommendation = (r: Recommendation, t: TFunction): Recommendation => ({
  ...r,
  title: t(r.i18n.title[0], r.i18n.title[1]),
  detail: t(r.i18n.detail[0], r.i18n.detail[1]),
});
