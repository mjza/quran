export function MobileReaderHeader(props) {
  const {
    t,
    currentSuraHeader,
    openMobileNavigation,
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
            onClick={() => changePage(1)}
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
              onClick={() => openMobileNavigation("page")}
              aria-label={t("Open page navigation")}
              title={t("Open page navigation")}
            >
              ▼
            </button>
          </div>
          <button
            type="button"
            onClick={() => changePage(-1)}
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
