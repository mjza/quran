export function MobileReaderHeader(props) {
  const {
    t,
    mobilePanel,
    closeMobilePanel,
    searchQuery,
    updateSearchQuery,
    searchQuran,
    isSearching,
    isRtlLanguage,
    uiLanguage,
    currentSuraHeader,
    openMobileNavigation,
    toggleMobilePageNavigation,
    isMobilePageNavigationOpen,
    changePage,
    isPageNavigationLoading,
    reader,
    isPageInputFocused,
    pageInput,
    setIsPageInputFocused,
    setPageInput,
    commitPageInput,
    currentJuzHeader,
    arabicNumber,
    normalizeArabicDigits,
  } = props;
  const changeMobilePage = (offset) => {
    if (mobilePanel === "navigation") {
      closeMobilePanel();
    }
    changePage(offset);
  };

  if (mobilePanel === "settings") {
    return (
      <header
        className="mobile-reader-header mobile-reader-settings-header"
        dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
      >
        <div className="mobile-settings-title">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-label="Settings"
          >
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          <span>{t("Settings")}</span>
        </div>
        <button
          className="mobile-settings-close"
          type="button"
          onClick={closeMobilePanel}
          aria-label={t("Close")}
          title={t("Close")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="m6 6 12 12M18 6 6 18"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="2"
            />
          </svg>
        </button>
      </header>
    );
  }

  if (mobilePanel === "search") {
    return (
      <header className="mobile-reader-header mobile-reader-search-header">
        <form
          className="mobile-header-search-form"
          role="search"
          dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
          onSubmit={searchQuran}
        >
          <div className="location-fields">
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => updateSearchQuery(event.target.value)}
              placeholder={t("Search a word or phrase")}
              aria-label={t("Search Quran and selected translation")}
            />
            <button
              className="go-button mobile-header-search-button"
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
      </header>
    );
  }

  return (
    <header className="mobile-reader-header">
      <button
        className="mobile-reader-sura"
        type="button"
        onClick={() => openMobileNavigation("sura")}
      >
        <strong dir="rtl">{currentSuraHeader}</strong>
      </button>
      <div className="mobile-page-navigation" dir="ltr">
        <button
          type="button"
          onClick={() => changeMobilePage(1)}
          disabled={isPageNavigationLoading || reader?.page.number === 604}
          aria-label={t("Next page")}
          title={t("Next page")}
        >
          ◄
        </button>
        <div className="mobile-page-selector">
          <input
            className="mobile-page-number"
            type="text"
            inputMode="numeric"
            value={
              isPageInputFocused
                ? pageInput
                : arabicNumber(normalizeArabicDigits(pageInput))
            }
            disabled={isPageNavigationLoading}
            onFocus={() => setIsPageInputFocused(true)}
            onChange={(event) => setPageInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            onBlur={commitPageInput}
            aria-label={t("Page number")}
          />
          <button
            className="mobile-page-navigation-toggle"
            type="button"
            onClick={toggleMobilePageNavigation}
            aria-label={t("Open page navigation")}
            title={t("Open page navigation")}
            aria-expanded={isMobilePageNavigationOpen}
          >
            ▼
          </button>
        </div>
        <button
          type="button"
          onClick={() => changeMobilePage(-1)}
          disabled={isPageNavigationLoading || reader?.page.number === 1}
          aria-label={t("Previous page")}
          title={t("Previous page")}
        >
          ►
        </button>
      </div>
      <button
        className="mobile-reader-juz"
        type="button"
        onClick={() => openMobileNavigation("juz")}
      >
        <strong dir="rtl">{currentJuzHeader}</strong>
      </button>
    </header>
  );
}
