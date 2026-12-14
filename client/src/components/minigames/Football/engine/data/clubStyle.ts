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

export const CLUB_NAME_TEMPLATES: readonly ((city: string) => string)[] = [
  (c) => `${c}spor`,
  (c) => `${c} Gücü`,
  (c) => `${c} İdmanyurdu`,
  (c) => `${c} Gençlikspor`,
  (c) => `${c} Belediyespor`,
  (c) => `${c} FK`,
  (c) => `Yeni ${c}spor`,
  (c) => `${c} Gençlerbirliği`,
  (c) => `${c} Anadolu FK`,
  (c) => `${c} Yıldızspor`,
  (c) => `${c} Doğanspor`,
  (c) => `${c} Sanayispor`,
];
