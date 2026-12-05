import { Dropdown } from "../controls/Dropdown.jsx";
import { QURAN_FONTS } from "../../reader/config.js";

export function TextSettings(props) {
  const {
    t,
    EDITIONS,
    edition,
    setEdition,
    showSigns,
    setShowSigns,
    translationId,
    availableTranslations,
    getLanguageLabel,
    getLanguageFlagCode,
    setTranslationId,
    setIsPlaying,
    setAudioTrack,
    setPlayTranslation,
    translationDisplay,
    setTranslationDisplay,
    showTranslation,
    showFixedTranslation,
    showTranslationOnHover,
    showTranslationAtEnd,
    showTranslationOnEntirePage,
    fontScale,
    setFontScale,
    quranFont,
    setQuranFont,
  } = props;
  return (
    <>
            <div className="control-divider" />
            <span className="eyebrow">{t("TEXT")}</span>
            <label className="field-label" htmlFor="edition-select">
              {t("Arabic text")}
            </label>
            <Dropdown
              id="edition-select"
              value={edition}
              label={t("Arabic text")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={EDITIONS.map(([value, label]) => ({
                value,
                label: t(label),
                searchText: `${t(label)} ${label} ${value}`,
              }))}
              onChange={setEdition}
            />
            <label className="check-row">
              <input
                type="checkbox"
                checked={showSigns}
                onChange={(event) => setShowSigns(event.target.checked)}
              />
              <span>{t("Show recitation signs")}</span>
            </label>

            <label className="field-label" htmlFor="translation-select">
              {t("Translation")}
            </label>
            <Dropdown
              id="translation-select"
              value={translationId}
              label={t("Translation")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={availableTranslations.map((item) => ({
                value: item.id,
                label: `${getLanguageLabel(item.languageCode, item.languageName)}: ${item.name}`,
                searchText: `${getLanguageLabel(item.languageCode, item.languageName)} ${item.languageName} ${item.name}`,
                flagCode: getLanguageFlagCode(item.languageCode),
                suffix: item.hasAudio ? "♫" : "",
                popular: item.popular,
              }))}
              onChange={(nextTranslationId) => {
                setTranslationId(nextTranslationId);
                setIsPlaying(false);
                setAudioTrack("recitation");
                setPlayTranslation(false);
              }}
            />
            <fieldset className="translation-display-group">
              <legend className="field-label">
                {t("Translation display")}
              </legend>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="none"
                  checked={translationDisplay === "none"}
                  onChange={() => setTranslationDisplay("none")}
                />
                <span>{t("Hide translation")}</span>
              </label>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="inline"
                  checked={showTranslation}
                  onChange={() => setTranslationDisplay("inline")}
                />
                <span>{t("Show inline translation")}</span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="fixed"
                  checked={showFixedTranslation}
                  onChange={() => setTranslationDisplay("fixed")}
                />
                <span>{t("Show fixed translation box")}</span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="hover"
                  checked={showTranslationOnHover}
                  onChange={() => setTranslationDisplay("hover")}
                />
                <span>{t("Show translation on verse hover")}</span>
              </label>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="end"
                  checked={showTranslationAtEnd}
                  onChange={() => setTranslationDisplay("end")}
                />
                <span>{t("Show translation at end of page")}</span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="page"
                  checked={showTranslationOnEntirePage}
                  onChange={() => setTranslationDisplay("page")}
                />
                <span>{t("Show translation on entire page")}</span>
              </label>
            </fieldset>

            <label className="field-label" htmlFor="quran-font-select">
              {t("Quran font")}
            </label>
            <Dropdown
              id="quran-font-select"
              value={quranFont}
              label={t("Quran font")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={QURAN_FONTS.map(({ value, label }) => ({
                value,
                label: t(label),
                searchText: `${t(label)} ${label} ${value}`,
              }))}
              onChange={setQuranFont}
            />

            <div className="font-size-control">
              <span className="field-label">{t("Text size")}</span>
              <div>
                <button
                  type="button"
                  aria-label={t("Decrease text size")}
                  onClick={() =>
                    setFontScale((size) => Math.max(0.8, size - 0.1))
                  }
                >
                  −
                </button>
                <span>{Math.round(fontScale * 100)}%</span>
                <button
                  type="button"
                  aria-label={t("Increase text size")}
                  onClick={() =>
                    setFontScale((size) => Math.min(1.5, size + 0.1))
                  }
                >
                  +
                </button>
              </div>
            </div>
    </>
  );
}
