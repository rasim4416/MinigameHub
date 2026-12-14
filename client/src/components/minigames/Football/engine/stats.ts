import type { Attributes, Player, Position, StatCategory, StatId } from "./types";

export const STAT_MIN = 1;
export const STAT_MAX = 100;

export const STAT_CATEGORIES: readonly { id: StatCategory; label: string; short: string; stats: readonly { id: StatId; label: string }[] }[] = [
  {
    id: "technical",
    label: "Teknik",
    short: "TEK",
    stats: [
      { id: "finishing", label: "Bitiricilik" },
      { id: "passing", label: "Pas" },
      { id: "dribbling", label: "Top sürme" },
      { id: "firstTouch", label: "İlk dokunuş" },
      { id: "crossing", label: "Orta" },
      { id: "longShots", label: "Uzaktan şut" },
    ],
  },
  {
    id: "defending",
    label: "Savunma",
    short: "SAV",
    stats: [
      { id: "tackling", label: "Top kapma" },
      { id: "marking", label: "Markaj" },
      { id: "positioning", label: "Pozisyon alma" },
      { id: "heading", label: "Hava topu" },
      { id: "interceptions", label: "Araya girme" },
    ],
  },
  {
    id: "physical",
    label: "Fiziksel",
    short: "FİZ",
    stats: [
      { id: "pace", label: "Hız" },
      { id: "acceleration", label: "Çabukluk" },
      { id: "stamina", label: "Dayanıklılık" },
      { id: "strength", label: "Güç" },
      { id: "agility", label: "Çeviklik" },
    ],
  },
  {
    id: "mental",
    label: "Mental",
    short: "MEN",
    stats: [
      { id: "vision", label: "Vizyon" },
      { id: "decisions", label: "Karar verme" },
      { id: "composure", label: "Soğukkanlılık" },
      { id: "workRate", label: "Çalışkanlık" },
      { id: "concentration", label: "Konsantrasyon" },
    ],
  },
  {
    id: "goalkeeping",
    label: "Kalecilik",
    short: "KAL",
    stats: [
      { id: "reflexes", label: "Refleks" },
      { id: "handling", label: "Top tutma" },
      { id: "oneOnOnes", label: "Bire bir" },
      { id: "gkPositioning", label: "Kaleci pozisyonu" },
      { id: "distribution", label: "Oyun başlatma" },
    ],
  },
];

export const ALL_STATS: readonly StatId[] = STAT_CATEGORIES.flatMap((c) => c.stats.map((s) => s.id));

export const STAT_LABELS = Object.fromEntries(
  STAT_CATEGORIES.flatMap((c) => c.stats.map((s) => [s.id, s.label])),
) as Record<StatId, string>;

export const CATEGORY_OF = Object.fromEntries(
  STAT_CATEGORIES.flatMap((c) => c.stats.map((s) => [s.id, c.id])),
) as Record<StatId, StatCategory>;

/**
 * The stats a player's overall is averaged over. Goalkeeping is left out for
 * outfield players and technique/defending for goalkeepers; otherwise every
 * striker would be dragged down by his goalkeeping and every keeper by his finishing.
 */
const OVERALL_CATEGORIES: Record<"outfield" | "goalkeeper", readonly StatCategory[]> = {
  outfield: ["technical", "defending", "physical", "mental"],
  goalkeeper: ["goalkeeping", "physical", "mental"],
};

export function overallStats(position: Position): readonly StatId[] {
  const categories = OVERALL_CATEGORIES[position === "GK" ? "goalkeeper" : "outfield"];
  return ALL_STATS.filter((id) => categories.includes(CATEGORY_OF[id]));
}

const mean = (values: readonly number[]) => values.reduce((s, v) => s + v, 0) / values.length;

export function overall(player: Pick<Player, "position" | "attributes">): number {
  return Math.round(mean(overallStats(player.position).map((id) => player.attributes[id])));
}

export function categoryAverage(attributes: Attributes, category: StatCategory): number {
  const stats = STAT_CATEGORIES.find((c) => c.id === category)!.stats;
  return Math.round(mean(stats.map((s) => attributes[s.id])));
}

export function clampStat(value: number): number {
  return Math.min(STAT_MAX, Math.max(STAT_MIN, Math.round(value)));
}
