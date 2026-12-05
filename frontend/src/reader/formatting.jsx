import { findSearchTextMatches } from "../searchText.js";

export function hasBasmalaAya(sura) {
  return sura !== 1 && sura !== 9;
}

export function normalizeArabicDigits(value) {
  return String(value).replace(/[٠-٩۰-۹]/g, (digit) => {
    const digitCode = digit.charCodeAt(0);
    return String(digitCode - (digitCode >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

export function arabicNumberName(value) {
  const ordinalNames = [
    "الاول",
    "الثاني",
    "الثالث",
    "الرابع",
    "الخامس",
    "السادس",
    "السابع",
    "الثامن",
    "التاسع",
    "العاشر",
  ];
  const tensNames = ["عشر", "العشرون", "الثلاثون"];
  if (value < 1 || value >= 40) return "";
  if (value <= 10) return ordinalNames[value - 1];

  const remainder = value % 10;
  const tens = parseInt(value / 10);
  ordinalNames[0] = "الحادي";
  return (
    (remainder > 0
      ? ordinalNames[remainder - 1] + (tens > 1 ? " و" : " ")
      : "") + tensNames[tens - 1]
  );
}

export function renderHighlightedSearchText(text, query) {
  const matches = findSearchTextMatches(text, query);
  if (!matches.length) {
    return text;
  }

  const parts = [];
  let cursor = 0;
  matches.forEach((match, index) => {
    if (match.start > cursor) {
      parts.push(text.slice(cursor, match.start));
    }
    parts.push(
      <mark className="search-match" key={`search-match-${index}`}>
        {text.slice(match.start, match.end)}
      </mark>,
    );
    cursor = match.end;
  });
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}
