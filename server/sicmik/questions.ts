/**
 * Sıçmık question bank. Lives on the server so answers never reach the browser
 * before the reveal. The questions below are placeholders until the real set
 * arrives; keep ids unique and categories pointing at SICMIK_CATEGORIES.
 */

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
  /** Other spellings of the real answer; players can't submit these as fakes. */
  alternatives?: string[];
  /** Fallback fake options shown in place of players who didn't write one. */
  decoys?: string[];
}

/** "Karışık" (every question) is added on top of these by the server. */
export const SICMIK_CATEGORIES: SicmikCategory[] = [
  { id: "genel", label: "Genel Kültür", emoji: "🧠" },
  { id: "tarih", label: "Tarih", emoji: "🏛️" },
  { id: "cografya", label: "Coğrafya", emoji: "🌍" },
  { id: "bilim", label: "Bilim & Doğa", emoji: "🔬" },
  { id: "eglence", label: "Sinema & Müzik", emoji: "🎬" },
  { id: "spor", label: "Spor", emoji: "⚽" },
];

export const SICMIK_QUESTIONS: SicmikQuestion[] = [
  // ── Genel Kültür ──────────────────────────────────────────────────────────
  {
    id: "genel-1",
    category: "genel",
    prompt: "Satrançta oyunun başında her oyuncunun kaç piyonu vardır?",
    answer: "8",
    alternatives: ["Sekiz"],
    decoys: ["6", "10", "16"],
  },
  {
    id: "genel-2",
    category: "genel",
    prompt: "Bir yılda kaç hafta vardır?",
    answer: "52",
    alternatives: ["Elli iki"],
    decoys: ["48", "50", "54"],
  },
  {
    id: "genel-3",
    category: "genel",
    prompt: "Gökkuşağında kaç renk vardır?",
    answer: "7",
    alternatives: ["Yedi"],
    decoys: ["5", "6", "9"],
  },
  {
    id: "genel-4",
    category: "genel",
    prompt: "Mona Lisa tablosunu kim yapmıştır?",
    answer: "Leonardo da Vinci",
    alternatives: ["Da Vinci", "Leonardo"],
    decoys: ["Michelangelo", "Rafael", "Vincent van Gogh"],
  },

  // ── Tarih ─────────────────────────────────────────────────────────────────
  {
    id: "tarih-1",
    category: "tarih",
    prompt: "Türkiye Cumhuriyeti'nin ilk cumhurbaşkanı kimdir?",
    answer: "Mustafa Kemal Atatürk",
    alternatives: ["Atatürk", "Mustafa Kemal", "Gazi Mustafa Kemal"],
    decoys: ["İsmet İnönü", "Celal Bayar", "Kazım Karabekir"],
  },
  {
    id: "tarih-2",
    category: "tarih",
    prompt: "İstanbul hangi yıl fethedildi?",
    answer: "1453",
    decoys: ["1071", "1299", "1461"],
  },
  {
    id: "tarih-3",
    category: "tarih",
    prompt: "Osmanlı Devleti'nin kurucusu kimdir?",
    answer: "Osman Bey",
    alternatives: ["Osman Gazi", "I. Osman", "Osman"],
    decoys: ["Orhan Bey", "Ertuğrul Gazi", "Süleyman Şah"],
  },
  {
    id: "tarih-4",
    category: "tarih",
    prompt: "Türkiye Büyük Millet Meclisi hangi yıl açıldı?",
    answer: "1920",
    decoys: ["1919", "1921", "1923"],
  },

  // ── Coğrafya ──────────────────────────────────────────────────────────────
  {
    id: "cografya-1",
    category: "cografya",
    prompt: "Türkiye'nin en yüksek dağı hangisidir?",
    answer: "Ağrı Dağı",
    alternatives: ["Ağrı", "Büyük Ağrı"],
    decoys: ["Erciyes Dağı", "Uludağ", "Süphan Dağı"],
  },
  {
    id: "cografya-2",
    category: "cografya",
    prompt: "Türkiye'nin en büyük gölü hangisidir?",
    answer: "Van Gölü",
    alternatives: ["Van"],
    decoys: ["Tuz Gölü", "Beyşehir Gölü", "Eğirdir Gölü"],
  },
  {
    id: "cografya-3",
    category: "cografya",
    prompt: "Avustralya'nın başkenti neresidir?",
    answer: "Kanberra",
    alternatives: ["Canberra"],
    decoys: ["Sidney", "Melbourne", "Perth"],
  },
  {
    id: "cografya-4",
    category: "cografya",
    prompt: "Türkiye'de kaç il vardır?",
    answer: "81",
    alternatives: ["Seksen bir"],
    decoys: ["79", "80", "82"],
  },

  // ── Bilim & Doğa ──────────────────────────────────────────────────────────
  {
    id: "bilim-1",
    category: "bilim",
    prompt: "Suyun kimyasal formülü nedir?",
    answer: "H2O",
    decoys: ["CO2", "H2O2", "HO2"],
  },
  {
    id: "bilim-2",
    category: "bilim",
    prompt: "Güneş Sistemi'ndeki en büyük gezegen hangisidir?",
    answer: "Jüpiter",
    decoys: ["Satürn", "Neptün", "Uranüs"],
  },
  {
    id: "bilim-3",
    category: "bilim",
    prompt: "Bir ahtapotun kaç kalbi vardır?",
    answer: "3",
    alternatives: ["Üç"],
    decoys: ["1", "2", "8"],
  },
  {
    id: "bilim-4",
    category: "bilim",
    prompt: "İnsan vücudundaki en büyük organ hangisidir?",
    answer: "Deri",
    alternatives: ["Cilt"],
    decoys: ["Karaciğer", "Akciğer", "Beyin"],
  },

  // ── Sinema & Müzik ────────────────────────────────────────────────────────
  {
    id: "eglence-1",
    category: "eglence",
    prompt: "Hababam Sınıfı filmlerinde İnek Şaban karakterini kim canlandırmıştır?",
    answer: "Kemal Sunal",
    decoys: ["Şener Şen", "Tarık Akan", "Halit Akçatepe"],
  },
  {
    id: "eglence-2",
    category: "eglence",
    prompt: "İstiklal Marşı'nın bugünkü bestesi kime aittir?",
    answer: "Osman Zeki Üngör",
    alternatives: ["Zeki Üngör"],
    decoys: ["Mehmet Akif Ersoy", "Cemal Reşit Rey", "Ahmet Adnan Saygun"],
  },
  {
    id: "eglence-3",
    category: "eglence",
    prompt: "Titanik filminin yönetmeni kimdir?",
    answer: "James Cameron",
    alternatives: ["Cameron"],
    decoys: ["Steven Spielberg", "Christopher Nolan", "Ridley Scott"],
  },
  {
    id: "eglence-4",
    category: "eglence",
    prompt: "Yüzüklerin Efendisi kitaplarının yazarı kimdir?",
    answer: "J. R. R. Tolkien",
    alternatives: ["Tolkien"],
    decoys: ["C. S. Lewis", "George R. R. Martin", "J. K. Rowling"],
  },

  // ── Spor ──────────────────────────────────────────────────────────────────
  {
    id: "spor-1",
    category: "spor",
    prompt: "Bir futbol takımı sahaya kaç oyuncuyla çıkar?",
    answer: "11",
    alternatives: ["On bir"],
    decoys: ["9", "10", "12"],
  },
  {
    id: "spor-2",
    category: "spor",
    prompt: "Olimpiyat bayrağında kaç halka vardır?",
    answer: "5",
    alternatives: ["Beş"],
    decoys: ["4", "6", "7"],
  },
  {
    id: "spor-3",
    category: "spor",
    prompt: "Basketbolda bir serbest atış kaç sayı değerindedir?",
    answer: "1",
    alternatives: ["Bir"],
    decoys: ["2", "3", "Yarım"],
  },
  {
    id: "spor-4",
    category: "spor",
    prompt: "Galatasaray UEFA Kupası'nı hangi yıl kazandı?",
    answer: "2000",
    decoys: ["1999", "2001", "2002"],
  },
];
