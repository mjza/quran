import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  EDITIONS,
  HEZB_PORTION_FRACTIONS,
  NUMBERING_SYSTEMS,
  READER_PREFERENCES_KEY,
  SAKTAH_VERSES,
  SEARCH_PAGE_SIZE,
} from "./reader/config.js";
import { readHash, readUiLanguage } from "./reader/browserLocation.js";
import {
  arabicNumberName,
  normalizeArabicDigits,
  renderHighlightedSearchText,
} from "./reader/formatting.jsx";
import { readSavedPreferences } from "./reader/preferences.js";
import { useAudioPlayer } from "./hooks/useAudioPlayer.js";
import { useQuranSearch } from "./hooks/useQuranSearch.js";
import { useReaderData } from "./hooks/useReaderData.js";
import { AppHeader } from "./components/reader/AppHeader.jsx";
import { MobileReaderHeader } from "./components/reader/MobileReaderHeader.jsx";
import { ReaderControls } from "./components/reader/ReaderControls.jsx";
import { ReaderColumn } from "./components/reader/ReaderColumn.jsx";
import { MobileBottomNav } from "./components/reader/MobileBottomNav.jsx";
import { arabicNumber } from "./utils/numberFormatting.js";
import {
  getLanguageFlagCode,
  getLanguageLabel,
  hasUiTranslation,
  isRtlLanguage,
  TRANSLATION_LANGUAGES,
  translateUi,
} from "./i18n.js";

function App() {
  const [savedPreferences] = useState(readSavedPreferences);
  const [uiLanguage, setUiLanguage] = useState(() =>
    readUiLanguage(savedPreferences.uiLanguage),
  );
  const t = (text, variables) => translateUi(uiLanguage, text, variables);
  const numberFormatter = useMemo(() => {
    const numberingSystem = NUMBERING_SYSTEMS[uiLanguage];
    const locale = numberingSystem
      ? `${uiLanguage}-u-nu-${numberingSystem}`
      : uiLanguage;
    return new Intl.NumberFormat(locale);
  }, [uiLanguage]);
  const [location, setLocation] = useState(() =>
    readHash(savedPreferences.location),
  );
  const [isNarrowMobileViewport, setIsNarrowMobileViewport] = useState(
    () => window.innerWidth < 600,
  );
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () => window.innerWidth >= 1024,
  );
  const [edition, setEdition] = useState(savedPreferences.edition);
  const [reciter, setReciter] = useState(savedPreferences.reciter);
  const [translationId, setTranslationId] = useState(
    savedPreferences.translationId,
  );
  const [translationDisplay, setTranslationDisplay] = useState(
    savedPreferences.translationDisplay,
  );
  const [mobilePanel, setMobilePanel] = useState(null);
  const [mobileNavigationMode, setMobileNavigationMode] = useState("sura");
  const [mobileReaderView, setMobileReaderView] = useState("quran");
  const mobileReaderViewRef = useRef(mobileReaderView);
  mobileReaderViewRef.current = mobileReaderView;
  const previousIsDesktopViewportRef = useRef(isDesktopViewport);
  const [isDarkMode, setIsDarkMode] = useState(savedPreferences.isDarkMode);
  const [mobilePageError, setMobilePageError] = useState("");
  const {
    searchQuery,
    searchResults,
    searchTotalResults,
    searchTotalAyas,
    searchPage,
    isSearching,
    searchHasSubmitted,
    searchHasSubmittedRef,
    searchError,
    searchQuran,
    searchPageCount,
    changeSearchPage,
    updateSearchQuery,
    setSearchHasSubmitted,
    setSearchError,
  } = useQuranSearch({ edition, translationId });
  const showTranslation = translationDisplay === "inline";
  const showTranslationOnHover = translationDisplay === "hover";
  const showTranslationAtEnd = translationDisplay === "end";
  const showFixedTranslation = translationDisplay === "fixed";
  const showTranslationOnEntirePage = translationDisplay === "page";
  const [showSigns, setShowSigns] = useState(savedPreferences.showSigns);
  const [showArabicSuraNames, setShowArabicSuraNames] = useState(
    savedPreferences.showArabicSuraNames,
  );
  const [playTranslation, setPlayTranslation] = useState(
    savedPreferences.playTranslation,
  );
  const [fontScale, setFontScale] = useState(savedPreferences.fontScale);
  const [quranFont, setQuranFont] = useState(savedPreferences.quranFont);
  const [pageInput, setPageInput] = useState("1");
  const [isPageInputFocused, setIsPageInputFocused] = useState(false);
  const [error, setError] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(savedPreferences.audioVolume);
  const [playbackRate, setPlaybackRate] = useState(
    savedPreferences.playbackRate,
  );
  const [ayaRepeatCount, setAyaRepeatCount] = useState(
    savedPreferences.ayaRepeatCount,
  );
  const [audioTrack, setAudioTrack] = useState("recitation");
  const [basmalaPlayed, setBasmalaPlayed] = useState(false);
  const navigate = useCallback((sura, aya, { replace = false } = {}) => {
    const targetAya = aya === 0 ? 1 : aya;
    const hash = `#${sura}:${targetAya}`;
    if (window.location.hash !== hash) {
      window.history[replace ? "replaceState" : "pushState"](null, "", hash);
    }
    setBasmalaPlayed(false);
    if (!replace) {
      setIsPlaying(false);
      setAudioTrack("recitation");
    }
    setLocation({ sura, aya: targetAya });
  }, []);
  const {
    reader,
    suras,
    juzStarts,
    hezbStarts,
    reciters,
    translations,
    loading,
    isPageNavigationLoading,
    goToPage,
    changePage,
  } = useReaderData({
    location,
    edition,
    translationId,
    savedPreferences,
    setReciter,
    setTranslationId,
    navigate,
    setError,
    setPageInput,
  });

  useEffect(() => {
    const updateViewport = () => {
      setIsNarrowMobileViewport(window.innerWidth < 600);
      setIsDesktopViewport(window.innerWidth >= 1024);
    };
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useLayoutEffect(() => {
    const wasDesktopViewport = previousIsDesktopViewportRef.current;
    previousIsDesktopViewportRef.current = isDesktopViewport;

    if (isDesktopViewport) {
      if (!wasDesktopViewport) {
        setMobilePanel(null);
      }
      if (
        !wasDesktopViewport &&
        mobileReaderViewRef.current === "translation"
      ) {
        setTranslationDisplay("page");
      }
      setMobileReaderView("quran");
    } else {
      if (wasDesktopViewport) {
        setMobilePanel(searchHasSubmittedRef.current ? "search" : null);
      }
      if (translationDisplay === "hover" || translationDisplay === "fixed") {
        setTranslationDisplay("none");
      } else if (showTranslationOnEntirePage) {
        setMobileReaderView("translation");
        setTranslationDisplay("none");
      }
    }
  }, [isDesktopViewport, showTranslationOnEntirePage, translationDisplay]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = isDarkMode ? "dark" : "light";
    return () => root.removeAttribute("data-theme");
  }, [isDarkMode]);

  useEffect(() => {
    document.documentElement.lang = uiLanguage;
  }, [uiLanguage]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        READER_PREFERENCES_KEY,
        JSON.stringify({
          location,
          edition,
          reciter,
          translationId,
          translationDisplay,
          isDarkMode,
          uiLanguage,
          showSigns,
          showArabicSuraNames,
          playTranslation,
          fontScale,
          quranFont,
          audioVolume,
          playbackRate,
          ayaRepeatCount,
        }),
      );
    } catch (error) {
      console.error("Could not save reader preferences.", error);
    }
  }, [
    location,
    edition,
    reciter,
    translationId,
    translationDisplay,
    isDarkMode,
    uiLanguage,
    showSigns,
    showArabicSuraNames,
    playTranslation,
    fontScale,
    quranFont,
    audioVolume,
    playbackRate,
    ayaRepeatCount,
  ]);

  const selectedTranslation = translations.find(
    (item) => item.id === translationId,
  );
  const fixedTranslationVerse = reader?.verses.find(
    (verse) => verse.sura === location.sura && verse.aya === location.aya,
  );
  const readerColumnRef = useRef(null);
  const availableTranslations = translations
    .filter((item) => item.available)
    .sort(
      (a, b) =>
        a.languageName.localeCompare(b.languageName) ||
        a.name.localeCompare(b.name),
    );

  const currentSura = useMemo(
    () => suras.find((item) => item.number === location.sura),
    [suras, location.sura],
  );
  const {
    audioRef,
    audioVolumeRef,
    isAudioMuted,
    currentAudioUrl,
    currentAudioFileName,
    handleAudioEnded,
    handleAudioPause,
    toggleAudioPlayback,
    toggleAudioMute,
    changeAudioVolume,
  } = useAudioPlayer({
    location,
    currentSura,
    reader,
    reciter,
    translationId,
    audioTrack,
    setAudioTrack,
    playTranslation,
    navigate,
    isPlaying,
    setIsPlaying,
    audioVolume,
    setAudioVolume,
    playbackRate,
    ayaRepeatCount,
    audioProgress,
    setAudioProgress,
    audioDuration,
    setAudioDuration,
    basmalaPlayed,
    setBasmalaPlayed,
    setError,
  });
  const pageMarginMarkers = useMemo(() => {
    const markers = [];
    for (const verse of reader?.verses || []) {
      const juz = juzStarts.find(
        (start) =>
          start.startSura === verse.sura && start.startAya === verse.aya,
      );
      const hezb = hezbStarts.find(
        (start) =>
          start.startSura === verse.sura && start.startAya === verse.aya,
      );
      if (
        (!juz && !hezb) ||
        (juz && juz.number === 1 && hezb && hezb.number === 1)
      ) {
        continue;
      }

      const lines = [];
      if (juz) {
        lines.push(`جزء\n${arabicNumber(juz.number)}`);
      }
      if (hezb) {
        const quarterLabel = [
          "حزب",
          "ربع\nالحزب",
          "نصف\nالحزب",
          "ثلاثة\nأرباع\nالحزب",
        ][hezb.quarter];
        lines.push(`${quarterLabel}\n${arabicNumber(hezb.hizb)}`);
      }
      markers.push({
        key: `${verse.sura}-${verse.aya}`,
        sura: verse.sura,
        aya: verse.aya,
        lines,
      });
    }
    return markers;
  }, [reader?.verses, juzStarts, hezbStarts]);
  const leftPageMarkers = useMemo(() => {
    const markers = [];
    for (const verse of reader?.verses || []) {
      const locationKey = `${verse.sura}:${verse.aya}`;
      const marker = { sura: verse.sura, aya: verse.aya };
      if (verse.text.includes("\u06E9")) {
        markers.push({
          ...marker,
          key: `${locationKey}-sajdah`,
          variant: "sajdah",
          lines: ["سجدة", "\n"],
        });
      }
      if (SAKTAH_VERSES.has(locationKey)) {
        markers.push({
          ...marker,
          key: `${locationKey}-saktah`,
          variant: "saktah",
          lines: ["سکة", "لطیفه"],
        });
      }
    }
    return markers;
  }, [reader?.verses]);
  const currentJuz = useMemo(() => {
    let juz = "";
    for (const start of juzStarts) {
      if (
        location.sura < start.startSura ||
        (location.sura === start.startSura && location.aya < start.startAya)
      ) {
        break;
      }
      juz = start.number;
    }
    return juz;
  }, [juzStarts, location.sura, location.aya]);
  const headerSeparator = isNarrowMobileViewport ? "\n" : "  ";
  const currentSuraHeader = currentSura
    ? `سورة ${currentSura.arabicName}${
        currentSura.revelationType
          ? `${headerSeparator}(${currentSura.revelationType === "Meccan" ? "مكية" : "مدنية"})`
          : ""
      }`
    : `سورة ${arabicNumber(location.sura)}`;
  const currentJuzNumber = reader?.current.juz || 1;
  const currentJuzName = arabicNumberName(currentJuzNumber);
  const currentJuzHeader = `جزء ${currentJuzName}${headerSeparator}(${arabicNumber(currentJuzNumber)})`;
  const currentHezbPortion = useMemo(() => {
    let portion = "";
    for (const start of hezbStarts) {
      if (
        location.sura < start.startSura ||
        (location.sura === start.startSura && location.aya < start.startAya)
      ) {
        break;
      }
      portion = start.number;
    }
    return portion;
  }, [hezbStarts, location.sura, location.aya]);
  useEffect(() => {
    const syncLocation = () => {
      const preferences = readSavedPreferences();
      const nextLocation = readHash(preferences.location);
      const hash = `#${nextLocation.sura}:${nextLocation.aya}`;
      const nextLanguage = readUiLanguage(preferences.uiLanguage);
      const canonicalPath = `/${nextLanguage}/`;
      if (
        window.location.pathname !== canonicalPath ||
        window.location.hash !== hash
      ) {
        window.history.replaceState(
          null,
          "",
          `${canonicalPath}${window.location.search}${hash}`,
        );
      }
      setUiLanguage(nextLanguage);
      setBasmalaPlayed(false);
      setLocation(nextLocation);
    };
    syncLocation();
    const onHashChange = () => syncLocation();
    const onPopState = () => syncLocation();
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  const changeJuz = (value) => {
    const juz = juzStarts.find((item) => item.number === Number(value));
    if (juz) {
      navigate(juz.startSura, juz.startAya);
    }
  };

  const changeHezbPortion = (value) => {
    const portion = hezbStarts.find((item) => item.number === Number(value));
    if (portion) {
      navigate(portion.startSura, portion.startAya);
    }
  };

  const submitLocation = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    navigate(Number(data.get("sura")), Number(data.get("aya")));
    setMobilePanel(null);
  };

  const openMobileNavigation = (mode) => {
    setMobileNavigationMode(mode);
    setMobilePageError("");
    setMobilePanel("navigation");
  };

  const isMobilePageNavigationOpen =
    mobilePanel === "navigation" && mobileNavigationMode === "page";
  const toggleMobilePageNavigation = () => {
    if (isMobilePageNavigationOpen) {
      setMobilePanel(null);
      return;
    }

    openMobileNavigation("page");
  };

  const selectMobilePanel = (panel) => {
    setMobilePanel(panel);
  };

  const closeMobilePanel = () => {
    setMobilePanel(null);
  };

  const activeMobilePage =
    mobilePanel === "search" || mobilePanel === "settings"
      ? mobilePanel
      : mobileReaderView;

  const submitMobilePage = (event) => {
    event.preventDefault();
    const normalizedPage = normalizeArabicDigits(pageInput);
    const pageNumber = Number(normalizedPage);
    if (
      !normalizedPage ||
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      pageNumber > 604
    ) {
      setMobilePageError("Enter a page number from 1 to 604.");
      return;
    }

    setMobilePageError("");
    setPageInput(String(pageNumber));
    goToPage(pageNumber);
    setMobilePanel(null);
  };

  const commitPageInput = () => {
    setIsPageInputFocused(false);
    if (!reader) {
      return;
    }

    const normalizedPageInput = normalizeArabicDigits(pageInput);
    const pageNumber = Number(normalizedPageInput);
    if (
      normalizedPageInput &&
      Number.isInteger(pageNumber) &&
      pageNumber >= 1 &&
      pageNumber <= 604 &&
      pageNumber !== reader.page.number
    ) {
      setPageInput(String(pageNumber));
      goToPage(pageNumber);
    } else {
      setPageInput(String(reader.page.number));
    }
  };

  const navigateOnKeyDown = (event, sura, aya) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      navigate(sura, aya);
    }
  };

  const navigationProps = {
    t,
    location,
    mobileNavigationMode,
    setMobileNavigationMode,
    setMobilePageError,
    currentJuz,
    numberFormatter,
    juzStarts,
    changeJuz,
    setMobilePanel,
    hezbStarts,
    currentHezbPortion,
    changeHezbPortion,
    isRtlLanguage,
    uiLanguage,
    suras,
    showArabicSuraNames,
    setShowArabicSuraNames,
    currentSura,
    navigate,
    submitLocation,
    pageInput,
    setPageInput,
    mobilePageError,
    submitMobilePage,
    HEZB_PORTION_FRACTIONS,
  };
  const settingsProps = {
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
    reciter,
    setReciter,
    reciters,
    isRtlLanguage,
    uiLanguage,
    playTranslation,
    selectedTranslation,
    audioTrack,
    audioRef,
    audioDuration,
    audioProgress,
    setAudioProgress,
    toggleAudioPlayback,
    toggleAudioMute,
    audioVolumeRef,
    isAudioMuted,
    audioVolume,
    changeAudioVolume,
    playbackRate,
    setPlaybackRate,
    ayaRepeatCount,
    setAyaRepeatCount,
    currentAudioUrl,
    currentAudioFileName,
    isPlaying,
    setAudioDuration,
    handleAudioPause,
    handleAudioEnded,
    setError,
    isDarkMode,
    setIsDarkMode,
    TRANSLATION_LANGUAGES,
    hasUiTranslation,
    setUiLanguage,
    error,
  };
  const searchPanelProps = {
    t,
    searchQuran,
    searchQuery,
    updateSearchQuery,
    isSearching,
    searchError,
    searchHasSubmitted,
    searchResults,
    searchTotalResults,
    searchTotalAyas,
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
  };
  const desktopSearchProps = {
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
    showArabicSuraNames,
    navigate,
    setSearchHasSubmitted,
    setSearchError,
    setMobilePanel,
    renderHighlightedSearchText,
    arabicNumber,
    translationDisplay,
    isRtlLanguage,
    uiLanguage,
    searchPageCount,
    changeSearchPage,
    SEARCH_PAGE_SIZE,
  };
  const quranPageProps = {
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
  };
  const readerColumnProps = {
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
  };
  const mobileReaderHeaderProps = {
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
  };
  const mobileBottomNavProps = {
    t,
    isRtlLanguage,
    uiLanguage,
    mobilePanel,
    activeMobilePage,
    setMobileReaderView,
    setMobilePanel,
    isPlaying,
    audioDuration,
    audioProgress,
    toggleAudioPlayback,
    selectMobilePanel,
  };

  return (
    <div
      className="app-shell"
      data-theme={isDarkMode ? "dark" : "light"}
      lang={uiLanguage}
    >
      <AppHeader
        t={t}
        isRtlLanguage={isRtlLanguage}
        uiLanguage={uiLanguage}
        navigate={navigate}
      />

      <MobileReaderHeader {...mobileReaderHeaderProps} />

      <main
        className={`workspace${
          isRtlLanguage(uiLanguage) ? " workspace-rtl" : ""
        }${mobilePanel ? ` mobile-view-${mobilePanel}` : ""}`}
      >
        <ReaderControls
          t={t}
          isRtlLanguage={isRtlLanguage}
          uiLanguage={uiLanguage}
          mobilePanel={mobilePanel}
          searchQuery={searchQuery}
          updateSearchQuery={updateSearchQuery}
          searchQuran={searchQuran}
          isSearching={isSearching}
          searchHasSubmitted={searchHasSubmitted}
          setSearchHasSubmitted={setSearchHasSubmitted}
          setSearchError={setSearchError}
          navigationProps={navigationProps}
          settingsProps={settingsProps}
          searchPanelProps={searchPanelProps}
        />

        <ReaderColumn {...readerColumnProps} />
      </main>
      <footer className="reader-footer">
        Copyright © Almubin.app{" "}
        {new Date().getFullYear() === 2026
          ? "2026"
          : `2026–${new Date().getFullYear()}`}
      </footer>
      <MobileBottomNav {...mobileBottomNavProps} />
    </div>
  );
}

export default App;
