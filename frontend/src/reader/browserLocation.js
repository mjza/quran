import { hasUiTranslation } from "../i18n.js";

export function readHash(fallbackLocation = { sura: 1, aya: 1 }) {
  const match = window.location.hash.match(/^#?(\d+):(\d+)$/);
  if (!match) {
    return window.location.hash ? { sura: 1, aya: 1 } : fallbackLocation;
  }
  const aya = Number(match[2]);
  return { sura: Number(match[1]), aya: aya === 0 ? 1 : aya };
}

export function readUiLanguage(fallbackLanguage = "en") {
  const match = window.location.pathname.match(/^\/([a-z]{2,3})(?:\/|$)/i);
  const language = match?.[1].toLowerCase();
  return hasUiTranslation(language) ? language : fallbackLanguage;
}
