import type { CrestPattern } from "../types";

export const CLUB_COLORS: readonly { hex: string; name: string }[] = [
  { hex: "#dc2626", name: "Kırmızı" },
  { hex: "#7f1d1d", name: "Bordo" },
  { hex: "#f97316", name: "Turuncu" },
  { hex: "#facc15", name: "Sarı" },
  { hex: "#16a34a", name: "Yeşil" },
  { hex: "#14532d", name: "Koyu yeşil" },
  { hex: "#38bdf8", name: "Açık mavi" },
  { hex: "#2563eb", name: "Mavi" },
  { hex: "#1e3a8a", name: "Lacivert" },
  { hex: "#7c3aed", name: "Mor" },
  { hex: "#111827", name: "Siyah" },
  { hex: "#f8fafc", name: "Beyaz" },
];

export const CREST_PATTERNS: readonly { id: CrestPattern; name: string }[] = [
  { id: "solid", name: "Düz" },
  { id: "stripes", name: "Dikey çizgili" },
  { id: "halves", name: "İkiye bölünmüş" },
  { id: "sash", name: "Çapraz kuşak" },
  { id: "hoops", name: "Yatay çizgili" },
  { id: "chevron", name: "Şerit" },
];

/**
 * Deliberately avoids the patterns real professional clubs use ("<City>spor",
 * "<City> FK", "<City> Gücü", "Belediyespor", "İdmanyurdu" …) so generated
 * clubs never reproduce an existing club's name.
 */
export const CLUB_NAME_TEMPLATES: readonly ((city: string) => string)[] = [
  (c) => `${c} Atletik`,
  (c) => `${c} Yıldızspor`,
  (c) => `${c} Şimşekspor`,
  (c) => `${c} Doğanspor`,
  (c) => `${c} Kalespor`,
  (c) => `${c} Akınspor`,
  (c) => `${c} Sanayispor`,
  (c) => `${c} Ovaspor`,
  (c) => `${c} Birlikspor`,
  (c) => `${c} Vadispor`,
  (c) => `${c} Çınarspor`,
  (c) => `${c} Tepespor`,
  (c) => `${c} Kartalları`,
  (c) => `${c} Fırtınası`,
  (c) => `${c} Kırlangıçspor`,
  (c) => `${c} Demirkapı`,
  (c) => `${c} Gençlik Kulübü`,
  (c) => `Yeni ${c} Birlik`,
];
