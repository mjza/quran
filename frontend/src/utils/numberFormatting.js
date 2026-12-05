export function arabicNumber(value) {
  return String(value).replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[digit]);
}

export function formatAyaNumber(value) {
  return `\u200e﴿${arabicNumber(value)}﴾\u200f`;
}

export function formatTranslationAyaNumber(value, direction) {
  if (direction === "ltr") {
    return `\u200e﴾${value}﴿\u200f`;
  }
  return formatAyaNumber(value);
}

