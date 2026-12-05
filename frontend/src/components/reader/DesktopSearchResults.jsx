export function DesktopSearchResults(props) {
  const {
    t,
    isDesktopViewport,
    searchHasSubmitted,
    selectedTranslation,
    numberFormatter,
    isSearching,
    searchTotalResults,
    searchTotalAyas,
    searchQuery,
    searchError,
    searchResults,
    searchPage,
    suras,
    navigate,
    setSearchHasSubmitted,
    setMobilePanel,
    renderHighlightedSearchText,
    arabicNumber,
    translationDisplay,
    isRtlLanguage,
    uiLanguage,
    searchPageCount,
    changeSearchPage,
    SEARCH_PAGE_SIZE,
  } = props;
  return (
    <>
          {isDesktopViewport && searchHasSubmitted && (
            <section
              className="quran-page desktop-search-page"
              aria-label={t("Search results")}
              dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
            >
              <header className="quran-page-header search-results-page-header">
                <strong>{t("Search results")}</strong>
              </header>
              <div
                className="search-results-content"
                style={{
                  "--translation-font-family":
                    selectedTranslation?.fontList.join(", ") ||
                    '"Segoe UI", Tahoma, sans-serif',
                }}
              >
                <div className="search-results-summary-row">
                  <p className="search-results-summary" role="status">
                    {isSearching
                      ? t("Searching…")
                      : `${numberFormatter.format(searchTotalResults)} ${t("results in")} ${numberFormatter.format(searchTotalAyas)} ${t("ayas")}`}
                  </p>
                  <span className="search-results-query" dir="auto">
                    {searchQuery}
                  </span>
                </div>
                {searchError && (
                  <p
                    className="search-results-message error-banner"
                    role="alert"
                  >
                    {searchError}
                  </p>
                )}
                {!isSearching && !searchError && searchTotalResults === 0 && (
                  <p className="search-results-message">
                    {t("No results found.")}
                  </p>
                )}
                {!isSearching && !searchError && searchResults.length > 0 && (
                  <div className="desktop-search-results">
                    {searchResults.map((result, index) => {
                      const rowNumber =
                        (searchPage - 1) * SEARCH_PAGE_SIZE + index + 1;
                      const resultSura = suras.find(
                        (item) => item.number === result.sura,
                      );
                      return (
                        <button
                          className="desktop-search-result"
                          type="button"
                          key={`${result.sura}:${result.aya}`}
                          aria-label={`${t("Open search result")} ${numberFormatter.format(rowNumber)}, ${numberFormatter.format(result.sura)}:${numberFormatter.format(result.aya)}`}
                          onClick={() => {
                            navigate(result.sura, result.aya);
                            setSearchHasSubmitted(false);
                            setMobilePanel(null);
                          }}
                        >
                          <span
                            className="desktop-search-result-number"
                            aria-hidden="true"
                          >
                            {numberFormatter.format(rowNumber)}
                          </span>
                          <span className="desktop-search-result-content">
                            <span className="desktop-search-result-location">
                              {t("Page")} {numberFormatter.format(result.page)}
                            </span>
                            <span
                              className="desktop-search-result-arabic"
                              lang="ar"
                              dir="rtl"
                            >
                              {renderHighlightedSearchText(
                                result.text,
                                searchQuery,
                              )}{" "}
                              <span className="desktop-search-result-aya-reference ayaNumber">
                                {`\u200e﴿${
                                  resultSura?.arabicName ||
                                  arabicNumber(result.sura)
                                }، ${arabicNumber(result.aya)}﴾\u200f`}
                              </span>
                            </span>
                            {translationDisplay !== "none" &&
                              result.translation && (
                                <span
                                  className="desktop-search-result-translation"
                                  lang={
                                    selectedTranslation?.languageCode || "fa"
                                  }
                                  dir={selectedTranslation?.direction || "rtl"}
                                >
                                  {renderHighlightedSearchText(
                                    result.translation,
                                    searchQuery,
                                  )}
                                </span>
                              )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {!isSearching && !searchError && searchPageCount > 1 && (
                  <nav
                    className="search-results-pagination"
                    aria-label={t("Search result pages")}
                  >
                    <button
                      type="button"
                      onClick={() => changeSearchPage(searchPage - 1)}
                      disabled={searchPage === 1}
                      aria-label={t("Previous search results")}
                      title={t("Previous")}
                    >
                      {isRtlLanguage(uiLanguage) ? "►" : "◄"}
                    </button>
                    <span>
                      {t("Page")} {numberFormatter.format(searchPage)} {t("of")}{" "}
                      {numberFormatter.format(searchPageCount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => changeSearchPage(searchPage + 1)}
                      disabled={searchPage === searchPageCount}
                      aria-label={t("Next search results")}
                      title={t("Next")}
                    >
                      {isRtlLanguage(uiLanguage) ? "◄" : "►"}
                    </button>
                  </nav>
                )}
              </div>
            </section>
          )}
    </>
  );
}
