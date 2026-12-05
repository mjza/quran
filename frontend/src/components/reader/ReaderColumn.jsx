import { FixedTranslationBox } from "../quran/PageOverlays.jsx";
import { DesktopSearchResults } from "./DesktopSearchResults.jsx";
import { QuranReaderPage } from "./QuranReaderPage.jsx";

export function ReaderColumn(props) {
  const {
    t,
    isDesktopViewport,
    searchHasSubmitted,
    loading,
    reader,
    desktopSearchProps,
    quranPageProps,
    readerColumnRef,
    showFixedTranslation,
    location,
    selectedTranslation,
    fixedTranslationVerse,
    isRtlLanguage,
    uiLanguage,
    setTranslationDisplay,
  } = props;
  return (
<section
          className="reader-column"
          aria-label={t("Quran text")}
          ref={readerColumnRef}
        >
          <DesktopSearchResults {...desktopSearchProps} />
          {(!isDesktopViewport || !searchHasSubmitted) && loading && (
            <div className="loading-state">
              {t("Loading local Quran text…")}
            </div>
          )}
          <QuranReaderPage {...quranPageProps} />
          {!searchHasSubmitted && showFixedTranslation && isDesktopViewport && (
            <FixedTranslationBox
              containerRef={readerColumnRef}
              location={location}
              translation={selectedTranslation}
              verse={fixedTranslationVerse}
              isRtl={isRtlLanguage(uiLanguage)}
              onClose={() => setTranslationDisplay("none")}
              t={t}
            />
          )}
        </section>
  );
}
