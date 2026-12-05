import { QuranLines, TranslationPage } from "../quran/QuranLines.jsx";
import { QuranPageMarginMarkers } from "../quran/PageOverlays.jsx";

export function QuranReaderPage(props) {
  const {
    t,
    isDesktopViewport,
    searchHasSubmitted,
    loading,
    reader,
    isPageNavigationLoading,
    changePage,
    currentSuraHeader,
    currentJuzHeader,
    pageInput,
    isPageInputFocused,
    setIsPageInputFocused,
    setPageInput,
    commitPageInput,
    leftPageMarkers,
    pageMarginMarkers,
    showTranslationOnEntirePage,
    mobileReaderView,
    selectedTranslation,
    audioTrack,
    isPlaying,
    location,
    showTranslation,
    showTranslationOnHover,
    showTranslationAtEnd,
    showSigns,
    suras,
    juzStarts,
    fontScale,
    quranFont,
    navigate,
    navigateOnKeyDown,
    arabicNumber,
    normalizeArabicDigits,
  } = props;
  return (
    <>
          {(!isDesktopViewport || !searchHasSubmitted) &&
            !loading &&
            reader && (
              <div className="quran-page">
                <div className="quran-page-header">
                  <div
                    className="quran-page-header-margin"
                    aria-hidden="true"
                  />
                  <div className="quran-page-header-content">
                    <div className="quran-sura-name" dir="rtl">
                      <strong>{currentSuraHeader}</strong>
                    </div>
                    <div className="quran-page-navigation" dir="ltr">
                      <button
                        type="button"
                        onClick={() => changePage(1)}
                        disabled={
                          isPageNavigationLoading || reader.page.number === 604
                        }
                        aria-label="Next page"
                        title={t("Next page")}
                      >
                        ◄
                      </button>
                      <label>
                        <span className="visually-hidden">Page number</span>
                        <input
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
                          aria-label="Page number"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => changePage(-1)}
                        disabled={
                          isPageNavigationLoading || reader.page.number === 1
                        }
                        aria-label="Previous page"
                        title={t("Previous page")}
                      >
                        ►
                      </button>
                    </div>
                    <div className="quran-juz-name" dir="rtl">
                      <strong>{currentJuzHeader}</strong>
                    </div>
                  </div>
                  <div
                    className="quran-page-header-margin"
                    aria-hidden="true"
                  />
                </div>
                <div className="quran-page-content">
                  <QuranPageMarginMarkers
                    markers={leftPageMarkers}
                    pageNumber={reader.page.number}
                  />
                  <div className="quran-page-frame-column">
                    <div
                      className={`page-navigation-progress${
                        isPageNavigationLoading ? " is-loading" : ""
                      }`}
                      role="progressbar"
                      aria-label="Loading page"
                      aria-hidden={!isPageNavigationLoading}
                    />
                    <div
                      className="quran-frame quran-frame-top"
                      aria-hidden="true"
                    />
                    <div className="quran-frame quran-frame-middle">
                      {showTranslationOnEntirePage ||
                      (!isDesktopViewport &&
                        mobileReaderView === "translation") ? (
                        <TranslationPage
                          verses={reader.verses}
                          translation={selectedTranslation}
                          playingTranslation={
                            audioTrack === "translation" && isPlaying
                              ? location
                              : null
                          }
                        />
                      ) : (
                        <QuranLines
                          verses={reader.verses}
                          suras={suras}
                          translation={selectedTranslation}
                          showTranslation={showTranslation}
                          showTranslationOnHover={showTranslationOnHover}
                          showTranslationAtEnd={showTranslationAtEnd}
                          showSigns={showSigns}
                          juzStarts={juzStarts}
                          fontScale={fontScale}
                          quranFont={quranFont}
                          pageNumber={reader.page.number}
                          location={location}
                          playingTranslation={
                            audioTrack === "translation" && isPlaying
                              ? location
                              : null
                          }
                          navigate={navigate}
                          navigateOnKeyDown={navigateOnKeyDown}
                        />
                      )}
                    </div>
                    <div
                      className="quran-frame quran-frame-bottom"
                      aria-hidden="true"
                    />
                  </div>
                  <QuranPageMarginMarkers
                    markers={pageMarginMarkers}
                    mobileMarkers={leftPageMarkers}
                    pageNumber={reader.page.number}
                  />
                </div>
                <div className="quran-page-footer" dir="ltr">
                  <div aria-hidden="true" />
                  <div className="quran-page-footer-content">
                    <button
                      type="button"
                      onClick={() => changePage(1)}
                      disabled={
                        isPageNavigationLoading || reader.page.number === 604
                      }
                      aria-label="Next page"
                      title={t("Next page")}
                    >
                      ◄
                    </button>
                    <span>{arabicNumber(reader.page.number)}</span>
                    <button
                      type="button"
                      onClick={() => changePage(-1)}
                      disabled={
                        isPageNavigationLoading || reader.page.number === 1
                      }
                      aria-label="Previous page"
                      title={t("Previous page")}
                    >
                      ►
                    </button>
                  </div>
                  <div aria-hidden="true" />
                </div>
              </div>
            )}
    </>
  );
}
