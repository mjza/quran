import { hasUiTranslation } from "../i18n.js";
import {
  EDITIONS,
  QURAN_FONTS,
  READER_PREFERENCES_KEY,
  TRANSLATION_DISPLAY_OPTIONS,
} from "./config.js";

export function readSavedPreferences() {
  const defaults = {
    location: { sura: 1, aya: 1 },
    edition: EDITIONS[0][0],
    reciter: "",
    translationId: "fa.fooladvand",
    translationDisplay: "none",
    isDarkMode: false,
    uiLanguage: "en",
    showSigns: true,
    showArabicSuraNames: true,
    playTranslation: false,
    fontScale: 1,
    quranFont: QURAN_FONTS[0].value,
    audioVolume: 1,
    playbackRate: 1,
    ayaRepeatCount: 1,
  };

  try {
    const saved = JSON.parse(
      window.localStorage.getItem(READER_PREFERENCES_KEY) || "{}",
    );
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
      return defaults;
    }

    return {
      location:
        Number.isInteger(saved.location?.sura) &&
        saved.location.sura >= 1 &&
        saved.location.sura <= 114 &&
        Number.isInteger(saved.location?.aya) &&
        saved.location.aya >= 1
          ? saved.location
          : defaults.location,
      edition: EDITIONS.some(([value]) => value === saved.edition)
        ? saved.edition
        : defaults.edition,
      reciter:
        typeof saved.reciter === "string" ? saved.reciter : defaults.reciter,
      translationId:
        typeof saved.translationId === "string"
          ? saved.translationId
          : defaults.translationId,
      translationDisplay: TRANSLATION_DISPLAY_OPTIONS.includes(
        saved.translationDisplay,
      )
        ? saved.translationDisplay
        : defaults.translationDisplay,
      isDarkMode:
        typeof saved.isDarkMode === "boolean"
          ? saved.isDarkMode
          : defaults.isDarkMode,
      uiLanguage:
        typeof saved.uiLanguage === "string" &&
        hasUiTranslation(saved.uiLanguage)
          ? saved.uiLanguage
          : defaults.uiLanguage,
      showSigns:
        typeof saved.showSigns === "boolean"
          ? saved.showSigns
          : defaults.showSigns,
      showArabicSuraNames:
        typeof saved.showArabicSuraNames === "boolean"
          ? saved.showArabicSuraNames
          : defaults.showArabicSuraNames,
      playTranslation:
        typeof saved.playTranslation === "boolean"
          ? saved.playTranslation
          : defaults.playTranslation,
      fontScale:
        typeof saved.fontScale === "number" &&
        saved.fontScale >= 0.8 &&
        saved.fontScale <= 1.5
          ? saved.fontScale
          : defaults.fontScale,
      quranFont: QURAN_FONTS.some((font) => font.value === saved.quranFont)
        ? saved.quranFont
        : defaults.quranFont,
      audioVolume:
        typeof saved.audioVolume === "number" &&
        saved.audioVolume >= 0 &&
        saved.audioVolume <= 1
          ? saved.audioVolume
          : defaults.audioVolume,
      playbackRate:
        typeof saved.playbackRate === "number" &&
        saved.playbackRate >= 0.25 &&
        saved.playbackRate <= 2
          ? saved.playbackRate
          : defaults.playbackRate,
      ayaRepeatCount:
        Number.isInteger(saved.ayaRepeatCount) &&
        saved.ayaRepeatCount >= 0 &&
        saved.ayaRepeatCount <= 5
          ? saved.ayaRepeatCount
          : defaults.ayaRepeatCount,
    };
  } catch (error) {
    console.error("Could not read saved reader preferences.", error);
    return defaults;
  }
}
