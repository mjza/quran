export const SEARCH_PAGE_SIZE = 20;

export const EDITIONS = [
  ["quran_text_uthmani", "Uthmani Diacritics"],
  ["quran_text_uthmani_min", "Uthmani (Reduced diacritics)"],
  ["quran_text_simple", "Simple Diacritics"],
  ["quran_text_simple_clean", "Simple (No diacritics)"],
  ["quran_text_simple_min", "Simple (Reduced diacritics)"],
  ["quran_text_simple_plain", "Simple (Full diacritics)"],
];

export const QURAN_FONTS = [
  { value: "hafs", label: "Hafs" },
  { value: "naskh", label: "Naskh" },
  { value: "me_quran", label: "Me Quran" },
  { value: "saleem", label: "Saleem" },
  { value: "scheherazade", label: "Scheherazade" },
];

export const READER_PREFERENCES_KEY = "al-mubin-reader-preferences";
export const TRANSLATION_DISPLAY_OPTIONS = [
  "none",
  "inline",
  "hover",
  "fixed",
  "end",
  "page",
];
export const HEZB_PORTION_FRACTIONS = ["", "\u00BC", "\u00BD", "\u00BE"];
export const PAGE_NAVIGATION_CLICK_COOLDOWN_MS = 500;
export const SAKTAH_VERSES = new Set(["18:1", "36:52", "75:27", "83:14"]);

export const NUMBERING_SYSTEMS = {
  ar: "arab",
  fa: "arabext",
  ku: "arabext",
  pa: "arabext",
  ps: "arabext",
  sd: "arabext",
  tg: "arabext",
  ur: "arabext",
};
