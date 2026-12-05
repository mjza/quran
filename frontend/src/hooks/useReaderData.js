import { useCallback, useEffect, useRef, useState } from "react";
import { PAGE_NAVIGATION_CLICK_COOLDOWN_MS } from "../reader/config.js";
import { requestJson } from "../services/api.js";

export function useReaderData({
  location,
  edition,
  translationId,
  savedPreferences,
  setReciter,
  setTranslationId,
  navigate,
  setError,
  setPageInput,
}) {
  const [reader, setReader] = useState(null);
  const [suras, setSuras] = useState([]);
  const [juzStarts, setJuzStarts] = useState([]);
  const [hezbStarts, setHezbStarts] = useState([]);
  const [reciters, setReciters] = useState([]);
  const [translations, setTranslations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isPageNavigationLoading, setIsPageNavigationLoading] = useState(false);
  const pageCacheRef = useRef(new Map());
  const pageRequestsRef = useRef(new Map());
  const activePageRef = useRef(null);
  const pageNavigationRequestRef = useRef(0);
  const pageNavigationLoadingRef = useRef(false);
  const pageNavigationLastStartedAtRef = useRef(0);
  const pageNavigationTargetRef = useRef(null);

  const activateReaderPage = useCallback((data, selectedEdition, selectedTranslationId) => {
    const pageNumber = data.page.number;
    activePageRef.current = {
      edition: selectedEdition,
      translationId: selectedTranslationId,
      pageNumber,
    };

    for (const [key, cachedPage] of pageCacheRef.current) {
      if (
        cachedPage.edition !== selectedEdition ||
        cachedPage.translationId !== selectedTranslationId ||
        Math.abs(cachedPage.page.number - pageNumber) > 1
      ) {
        pageCacheRef.current.delete(key);
      }
    }

    pageCacheRef.current.set(
      `${selectedEdition}:${selectedTranslationId}:${pageNumber}`,
      data,
    );
  }, []);

  const loadPageData = useCallback((pageNumber, selectedEdition, selectedTranslationId) => {
    const key = `${selectedEdition}:${selectedTranslationId}:${pageNumber}`;
    const cachedPage = pageCacheRef.current.get(key);
    if (cachedPage) {
      return Promise.resolve(cachedPage);
    }

    const existingRequest = pageRequestsRef.current.get(key);
    if (existingRequest) {
      return existingRequest;
    }

    const request = (async () => {
      const bounds = await requestJson(`/api/pages/${pageNumber}`);
      const data = await requestJson(
        `/api/reader?sura=${bounds.startSura}&aya=${bounds.startAya}&edition=${selectedEdition}&translation=${encodeURIComponent(selectedTranslationId)}`,
      );
      const readerData = {
        ...data,
        edition: selectedEdition,
        translationId: selectedTranslationId,
      };
      const activePage = activePageRef.current;
      if (
        !activePage ||
        (activePage.edition === selectedEdition &&
          activePage.translationId === selectedTranslationId &&
          Math.abs(activePage.pageNumber - pageNumber) <= 1)
      ) {
        pageCacheRef.current.set(key, readerData);
      }
      return readerData;
    })();

    pageRequestsRef.current.set(key, request);
    request.then(
      () => {
        if (pageRequestsRef.current.get(key) === request) {
          pageRequestsRef.current.delete(key);
        }
      },
      () => {
        if (pageRequestsRef.current.get(key) === request) {
          pageRequestsRef.current.delete(key);
        }
      },
    );
    return request;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      requestJson("/api/suras", controller.signal),
      requestJson("/api/juz", controller.signal),
      requestJson("/api/hezb", controller.signal),
      requestJson("/api/reciters", controller.signal),
      requestJson("/api/translations", controller.signal),
    ])
      .then(
        ([chapterList, juzList, hezbList, reciterList, translationList]) => {
          const installedTranslations = translationList.filter(
            (item) => item.available,
          );
          setSuras(chapterList);
          setJuzStarts(juzList);
          setHezbStarts(hezbList);
          setReciters(reciterList);
          setTranslations(installedTranslations);
          setReciter(
            reciterList.some((item) => item.id === savedPreferences.reciter)
              ? savedPreferences.reciter
              : reciterList[0]?.id || "",
          );
          setTranslationId(
            installedTranslations.find(
              (item) => item.id === savedPreferences.translationId,
            )?.id ||
              installedTranslations.find((item) => item.id === "fa.fooladvand")
                ?.id ||
              installedTranslations[0]?.id ||
              "",
          );
        },
      )
      .catch((requestError) => {
        if (requestError.name !== "AbortError") {
          setError(requestError.message);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (location.sura < 1 || location.sura > 114 || location.aya < 1) {
      setError(
        "The address must use a valid sura and aya, for example #112:1.",
      );
      setLoading(false);
      return undefined;
    }

    const alreadyLoaded =
      reader?.edition === edition &&
      reader?.translationId === translationId &&
      reader.verses.some(
        (verse) => verse.sura === location.sura && verse.aya === location.aya,
      );
    if (alreadyLoaded) {
      setLoading(false);
      return undefined;
    }

    const cachedPage = Array.from(pageCacheRef.current.values()).find(
      (pageData) =>
        pageData.edition === edition &&
        pageData.translationId === translationId &&
        pageData.verses.some(
          (verse) => verse.sura === location.sura && verse.aya === location.aya,
        ),
    );
    if (cachedPage) {
      activateReaderPage(cachedPage, edition, translationId);
      setReader(cachedPage);
      setLoading(false);
      setError("");
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");
    requestJson(
      `/api/reader?sura=${location.sura}&aya=${location.aya}&edition=${edition}&translation=${encodeURIComponent(translationId)}`,
      controller.signal,
    )
      .then((data) => {
        const readerData = { ...data, edition, translationId };
        activateReaderPage(readerData, edition, translationId);
        setReader(readerData);
        setLoading(false);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") {
          setError(requestError.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [
    location.sura,
    location.aya,
    edition,
    translationId,
    reader,
    activateReaderPage,
  ]);

  useEffect(() => {
    if (
      !reader ||
      reader.edition !== edition ||
      reader.translationId !== translationId
    ) {
      return;
    }

    for (const pageNumber of [reader.page.number - 1, reader.page.number + 1]) {
      if (pageNumber < 1 || pageNumber > 604) {
        continue;
      }
      loadPageData(pageNumber, edition, translationId).catch((requestError) => {
        setError(
          `Could not preload page ${pageNumber}: ${requestError.message}`,
        );
      });
    }
  }, [reader, edition, translationId, loadPageData]);

  useEffect(() => {
    if (
      isPageNavigationLoading &&
      reader?.page.number === pageNavigationTargetRef.current
    ) {
      pageNavigationLoadingRef.current = false;
      pageNavigationTargetRef.current = null;
      setIsPageNavigationLoading(false);
    }
  }, [reader, isPageNavigationLoading]);

  useEffect(() => {
    const activeVerse = document.getElementById(
      `verse-${location.sura}-${location.aya}`,
    );
    activeVerse?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [reader, location.sura, location.aya]);

  useEffect(() => {
    if (reader) {
      setPageInput(String(reader.page.number));
    }
  }, [reader]);

  const goToPage = async (pageNumber) => {
    if (
      reader?.page.number === pageNumber &&
      reader.edition === edition &&
      reader.translationId === translationId
    ) {
      return;
    }

    const now = Date.now();
    if (
      pageNavigationLoadingRef.current ||
      now - pageNavigationLastStartedAtRef.current <
        PAGE_NAVIGATION_CLICK_COOLDOWN_MS
    ) {
      return;
    }

    pageNavigationLoadingRef.current = true;
    pageNavigationLastStartedAtRef.current = now;
    setIsPageNavigationLoading(true);
    const requestId = ++pageNavigationRequestRef.current;
    setError("");
    try {
      const pageData = await loadPageData(pageNumber, edition, translationId);
      if (requestId !== pageNavigationRequestRef.current) {
        return;
      }
      pageNavigationTargetRef.current = pageData.page.number;
      activateReaderPage(pageData, edition, translationId);
      setReader(pageData);
      setLoading(false);
      navigate(pageData.page.start.sura, pageData.page.start.aya);
    } catch (requestError) {
      if (requestId !== pageNavigationRequestRef.current) {
        return;
      }
      pageNavigationLoadingRef.current = false;
      pageNavigationLastStartedAtRef.current = 0;
      pageNavigationTargetRef.current = null;
      setIsPageNavigationLoading(false);
      setError(requestError.message);
      setLoading(false);
    }
  };

  const changePage = (offset) => {
    const pageNumber = reader?.page.number + offset;
    if (pageNumber >= 1 && pageNumber <= 604) {
      goToPage(pageNumber);
    }
  };

  return {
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
  };
}
