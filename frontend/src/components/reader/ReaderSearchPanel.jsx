export function ReaderSearchPanel(props) {
  const {
    t,
    searchQuran,
    searchQuery,
    updateSearchQuery,
    isSearching,
    searchError,
    searchHasSubmitted,
    searchResults,
    searchTotalResults,
    numberFormatter,
    suras,
    showArabicSuraNames,
    navigate,
    setSearchHasSubmitted,
    setMobilePanel,
    selectedTranslation,
    renderHighlightedSearchText,
    arabicNumber,
    isRtlLanguage,
    uiLanguage,
    searchPageCount,
    changeSearchPage,
    searchPage,
    SEARCH_PAGE_SIZE,
  } = props;
  const resultRangeStart =
    searchTotalResults > 0 ? (searchPage - 1) * SEARCH_PAGE_SIZE + 1 : 0;
  const resultRangeEnd = Math.min(
    searchPage * SEARCH_PAGE_SIZE,
    searchTotalResults,
  );
  return (
    <div className="control-search">
      <form className="mobile-search-form" role="search" onSubmit={searchQuran}>
        <label className="field-label" htmlFor="mobile-search-input">
          {t("Search Quran and selected translation")}
        </label>
        <div className="location-fields">
          <input
            id="mobile-search-input"
            type="search"
            value={searchQuery}
            onChange={(event) => updateSearchQuery(event.target.value)}
            placeholder={t("Search a word or phrase")}
          />
          <button className="go-button" type="submit" disabled={isSearching}>
            {isSearching ? "…" : t("Search")}
          </button>
        </div>
      </form>
      {searchError && (
        <div className="error-banner" role="alert">
          {t(searchError)}
        </div>
      )}
      {isSearching && (
        <p className="mobile-search-status" role="status">
          {t("Searching…")}
        </p>
      )}
      {!isSearching && !searchError && searchPageCount > 1 && (
        <nav
          className="search-results-pagination mobile-search-pagination"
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
      {searchHasSubmitted && !isSearching && !searchError && (
        <p className="mobile-search-status" role="status">
          {searchResults.length
            ? t("Results {{x}} to {{y}} of {{total}} results", {
                x: numberFormatter.format(resultRangeStart),
                y: numberFormatter.format(resultRangeEnd),
                total: numberFormatter.format(searchTotalResults),
              })
            : t("No results found.")}
        </p>
      )}
      <div className="mobile-search-results">
        {searchResults.map((result, index) => {
          const resultSura = suras.find((item) => item.number === result.sura);
          const rowNumber = (searchPage - 1) * SEARCH_PAGE_SIZE + index + 1;
          return (
            <button
              className="mobile-search-result"
              type="button"
              key={`${result.sura}:${result.aya}`}
              onClick={() => {
                navigate(result.sura, result.aya);
                setSearchHasSubmitted(false);
                setMobilePanel(null);
              }}
            >
              <span className="mobile-search-result-heading">
                <span
                  className="mobile-search-result-number"
                  aria-hidden="true"
                >
                  {`${numberFormatter.format(rowNumber)}.`}
                </span>
                <span className="mobile-search-result-location">
                  {`${t("Sura")} `}
                  <span
                    lang={showArabicSuraNames ? "ar" : "en"}
                    dir={showArabicSuraNames ? "rtl" : "ltr"}
                  >
                    {showArabicSuraNames
                      ? resultSura?.arabicName ||
                        numberFormatter.format(result.sura)
                      : resultSura?.name || numberFormatter.format(result.sura)}
                  </span>
                  {` · ${t("Aya")} `}
                  {numberFormatter.format(result.aya)}
                  {` · ${t("Page")} `}
                  {numberFormatter.format(result.page)}
                </span>
              </span>
              <span className="mobile-search-result-arabic" lang="ar" dir="rtl">
                {renderHighlightedSearchText(result.text, searchQuery)}{" "}
                <span className="mobile-search-result-aya-reference ayaNumber">
                  {`\u200e﴿${
                    resultSura?.arabicName || arabicNumber(result.sura)
                  }، ${arabicNumber(result.aya)}﴾\u200f`}
                </span>
              </span>
              {result.translation && (
                <span
                  className="mobile-search-result-translation"
                  lang={selectedTranslation?.languageCode || "fa"}
                  dir={selectedTranslation?.direction || "rtl"}
                >
                  {renderHighlightedSearchText(result.translation, searchQuery)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
