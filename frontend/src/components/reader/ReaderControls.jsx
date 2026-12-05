import { ReaderNavigation } from "./ReaderNavigation.jsx";
import { ReaderSettings } from "./ReaderSettings.jsx";
import { ReaderSearchPanel } from "./ReaderSearchPanel.jsx";

export function ReaderControls(props) {
  const {
    t,
    isRtlLanguage,
    uiLanguage,
    mobilePanel,
    searchQuery,
    updateSearchQuery,
    searchQuran,
    isSearching,
    searchHasSubmitted,
    setSearchHasSubmitted,
    setSearchError,
    navigationProps,
    settingsProps,
    searchPanelProps,
  } = props;
  return (
        <aside
          id="mobile-control-panel"
          className={`control-panel${
            mobilePanel ? ` mobile-panel-open mobile-panel-${mobilePanel}` : ""
          }`}
          aria-label={t("Reader controls")}
          dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
        >
          <form
            className="desktop-search-form"
            role="search"
            onSubmit={searchQuran}
          >
            <label className="field-label" htmlFor="desktop-search-input">
              {t("Search Quran and selected translation")}
            </label>
            <div className="location-fields desktop-search-fields">
              <input
                id="desktop-search-input"
                type="search"
                value={searchQuery}
                onChange={(event) => updateSearchQuery(event.target.value)}
                placeholder={t("Search a word or phrase")}
              />
              <button
                className="go-button desktop-search-button"
                type="submit"
                disabled={isSearching}
                aria-label={t("Search")}
                title={t("Search")}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle
                    cx="10.8"
                    cy="10.8"
                    r="6.8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <path
                    d="m16 16 5 5"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </button>
            </div>
          </form>
          <button
            className="desktop-search-back"
            type="button"
            disabled={!searchHasSubmitted}
            onClick={() => {
              setSearchHasSubmitted(false);
              setSearchError("");
            }}
          >
            {"<"} {t("Back to Quran Page")}
          </button>
          <div className="control-divider desktop-search-divider" />
          <ReaderNavigation {...navigationProps} />
          <ReaderSettings {...settingsProps} />
          <ReaderSearchPanel {...searchPanelProps} />
        </aside>
  );
}
