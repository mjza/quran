import { Dropdown } from "../controls/Dropdown.jsx";

export function DisplaySettings(props) {
  const {
    t,
    isDarkMode,
    setIsDarkMode,
    TRANSLATION_LANGUAGES,
    getLanguageFlagCode,
    hasUiTranslation,
    uiLanguage,
    setUiLanguage,
    error,
  } = props;
  return (
    <>
            <div className="control-divider" />
            <span className="eyebrow">{t("DISPLAY")}</span>
            <div className="theme-control">
              <span className="field-label" id="theme-switch-label">
                {t("Appearance")}:{" "}
                <span id="theme-switch-value">
                  {t(isDarkMode ? "Dark mode" : "Light mode")}
                </span>
              </span>
              <button
                className="theme-switch"
                type="button"
                role="switch"
                aria-checked={isDarkMode}
                aria-label={t(isDarkMode ? "Dark mode" : "Light mode")}
                onClick={() => setIsDarkMode((darkMode) => !darkMode)}
              >
                <span className="theme-mode-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="4" fill="currentColor" />
                    <path
                      d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                </span>
                <span className="theme-switch-track" aria-hidden="true">
                  <span className="theme-switch-thumb" />
                </span>
                <span className="theme-mode-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path
                      d="M20 15.1A8.5 8.5 0 0 1 8.9 4a8.5 8.5 0 1 0 11.1 11.1Z"
                      fill="currentColor"
                    />
                  </svg>
                </span>
              </button>
            </div>
            <label className="field-label" htmlFor="interface-language-select">
              {t("Interface language")}
            </label>
            <Dropdown
              id="interface-language-select"
              value={uiLanguage}
              label={t("Interface language")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={Object.entries(TRANSLATION_LANGUAGES).map(
                ([code, name]) => ({
                  value: code,
                  label: name,
                  searchText: `${name} ${code}`,
                  flagCode: getLanguageFlagCode(code),
                  popular: code === "en",
                  disabled: !hasUiTranslation(code),
                }),
              )}
              onChange={(language) => {
                if (!hasUiTranslation(language) || language === uiLanguage) {
                  return;
                }
                setUiLanguage(language);
                window.history.pushState(
                  null,
                  "",
                  `/${language}/${window.location.search}${window.location.hash}`,
                );
              }}
            />
            {error && (
              <>
                <div className="control-divider" />
                <div className="error-banner" role="alert">
                  {t(error)}
                </div>
              </>
            )}
    </>
  );
}
