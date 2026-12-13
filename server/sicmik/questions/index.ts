/**
 * Sıçmık question bank. Lives on the server so answers never reach the browser
 * before the reveal.
 *
 * Answers are shown in lowercase with Turkish rules (I → ı), so write foreign
 * words with a capital I in lowercase yourself ("isaac newton", "faktör viii").
 * List other ways to write the real answer under `alternatives`; players can't
 * submit those (or typos of them) as fakes.
 */
import { COGRAFYA_QUESTIONS } from "./cografya";
import { GENEL_KULTUR_QUESTIONS } from "./genel-kultur";
import { SPOR_QUESTIONS } from "./spor";
import { TIP_QUESTIONS } from "./tip";

export interface SicmikCategory {
  id: string;
  label: string;
  emoji: string;
}

export interface SicmikQuestion {
  id: string;
  category: string;
  prompt: string;
  answer: string;
  alternatives?: string[];
}

export type SicmikQuestionSeed = Omit<SicmikQuestion, "id" | "category">;

/** "Karışık" (every question) is added on top of these by the server. */
export const SICMIK_CATEGORIES: SicmikCategory[] = [
  { id: "genel", label: "Genel Kültür", emoji: "🧠" },
  { id: "cografya", label: "Coğrafya", emoji: "🌍" },
  { id: "spor", label: "Spor", emoji: "⚽" },
  { id: "tip", label: "Tıp", emoji: "🩺" },
];

const SEEDS: Record<string, readonly SicmikQuestionSeed[]> = {
  genel: GENEL_KULTUR_QUESTIONS,
  cografya: COGRAFYA_QUESTIONS,
  spor: SPOR_QUESTIONS,
  tip: TIP_QUESTIONS,
};

export const SICMIK_QUESTIONS: SicmikQuestion[] = SICMIK_CATEGORIES.flatMap((category) =>
  (SEEDS[category.id] ?? []).map((seed, i) => ({
    id: `${category.id}-${i + 1}`,
    category: category.id,
    ...seed,
  })),
);
