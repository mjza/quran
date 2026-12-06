import { useLayoutEffect, useMemo, useRef, useState } from "react";

export function QuranPageMarginMarkers({
  markers,
  pageNumber,
  variant = "hezb",
  mobileMarkers,
}) {
  const railRef = useRef(null);
  const [positions, setPositions] = useState([]);
  const [mobileOffsets, setMobileOffsets] = useState([]);
  const allMarkers = useMemo(
    () => [
      ...markers.map((marker) => ({ ...marker, mobileOnly: false })),
      ...(mobileMarkers || []).map((marker) => ({
        ...marker,
        mobileOnly: true,
      })),
    ],
    [markers, mobileMarkers],
  );

  useLayoutEffect(() => {
    let active = true;
    const rail = railRef.current;
    const pageContent = rail?.parentElement;
    const frame = pageContent?.querySelector(".quran-frame-middle");
    if (!pageContent || !frame) {
      return;
    }

    const updatePositions = () => {
      if (!active) {
        return;
      }

      const pageContentTop = pageContent.getBoundingClientRect().top;
      const nextPositions = allMarkers.flatMap((marker) => {
        const verse = frame.querySelector(
          `#verse-${marker.sura}-${marker.aya}`,
        );
        const markerVariant = marker.variant || variant;
        const target =
          markerVariant === "sajdah"
            ? frame.querySelector(
                `.quran-text .aya[data-verse-location="${marker.sura}:${marker.aya}"] .internal-sign`,
              )
            : verse;
        const targetRect = target?.getClientRects()[0];
        return targetRect
          ? [
              {
                marker,
                top: targetRect.top - pageContentTop + targetRect.height / 2,
              },
            ]
          : [];
      });
      setPositions(nextPositions);
    };

    updatePositions();
    const observer = new ResizeObserver(updatePositions);
    observer.observe(pageContent);
    observer.observe(frame);
    window.addEventListener("resize", updatePositions);
    document.fonts?.ready.then(updatePositions);

    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("resize", updatePositions);
    };
  }, [allMarkers, pageNumber]);

  useLayoutEffect(() => {
    if (window.innerWidth > 1023 || !positions.length) {
      setMobileOffsets((current) => (current.length ? [] : current));
      return;
    }

    const rail = railRef.current;
    if (!rail) {
      return;
    }

    const entries = positions.flatMap(({ marker, top }, index) => {
      const markerElement = rail.querySelector(
        `[data-marker-index="${index}"]`,
      );
      const text = markerElement?.querySelector(
        ".quran-page-margin-marker-text",
      );
      const height = text?.getBoundingClientRect().height || 0;
      return height
        ? [{ index, marker, top, height }]
        : [];
    });
    const sortedEntries = entries.sort(
      (a, b) =>
        a.top - b.top ||
        Number(b.marker.mobileOnly) - Number(a.marker.mobileOnly),
    );
    const offsets = Array(positions.length).fill(0);
    const gap = 6;
    let cluster = [];
    let clusterBottom = -Infinity;

    const placeCluster = () => {
      if (cluster.length > 1) {
        const stacked = [...cluster].sort(
          (a, b) =>
            Number(b.marker.mobileOnly) - Number(a.marker.mobileOnly) ||
            a.top - b.top,
        );
        const totalHeight =
          stacked.reduce((total, entry) => total + entry.height, 0) +
          gap * (stacked.length - 1);
        const center =
          cluster.reduce((total, entry) => total + entry.top, 0) /
          cluster.length;
        let cursor = center - totalHeight / 2;

        for (const entry of stacked) {
          const nextCenter = cursor + entry.height / 2;
          offsets[entry.index] = nextCenter - entry.top;
          cursor = nextCenter + entry.height / 2 + gap;
        }
      }

      cluster = [];
      clusterBottom = -Infinity;
    };

    for (const entry of sortedEntries) {
      const top = entry.top - entry.height / 2;
      const bottom = entry.top + entry.height / 2;
      if (cluster.length && top > clusterBottom + gap) {
        placeCluster();
      }
      cluster.push(entry);
      clusterBottom = Math.max(clusterBottom, bottom);
    }
    placeCluster();

    setMobileOffsets((current) =>
      current.length === offsets.length &&
      current.every((offset, index) => Math.abs(offset - offsets[index]) < 0.1)
        ? current
        : offsets,
    );
  }, [positions]);

  return (
    <div
      className="quran-page-margin-rail"
      ref={railRef}
      aria-hidden={!allMarkers.length}
    >
      {positions.map(({ marker, top }, index) => {
        const markerVariant = marker.variant || variant;
        return (
          <div
            className={`quran-page-margin-marker${
              markerVariant === "hezb"
                ? ""
                : ` quran-page-margin-marker-${markerVariant}`
            }${marker.mobileOnly ? " quran-page-margin-marker-mobile-only" : ""}`}
            key={marker.key}
            data-marker-index={index}
            style={{ top: `${top + (mobileOffsets[index] || 0)}px` }}
            role="img"
            aria-label={marker.lines.join(", ")}
          >
            <span className="quran-page-margin-marker-text" dir="rtl" lang="ar">
              {marker.lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function FixedTranslationBox({
  containerRef,
  location,
  translation,
  verse,
  isRtl,
  onClose,
  t,
}) {
  const [position, setPosition] = useState(null);

  useLayoutEffect(() => {
    let active = true;
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const updatePosition = () => {
      if (!active) {
        return;
      }

      const verseElement = container.querySelector(
        `#verse-${location.sura}-${location.aya}`,
      );
      const page = container.querySelector(".quran-page-frame-column");
      const tokenElement = verseElement?.firstElementChild;
      const textNode = tokenElement?.firstChild;
      const text = textNode?.textContent || "";
      const firstWord = /\S+/u.exec(text);
      let wordRect;

      if (textNode && firstWord) {
        const range = document.createRange();
        range.setStart(textNode, firstWord.index);
        range.setEnd(textNode, firstWord.index + firstWord[0].length);
        wordRect = range.getBoundingClientRect();
      } else {
        wordRect = verseElement?.getClientRects()[0];
      }

      if (!wordRect || !page) {
        setPosition(null);
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const pageRect = page.getBoundingClientRect();
      const nextPosition = {
        side: isRtl ? "right" : "left",
        offset: isRtl
          ? containerRect.right - pageRect.left + 12
          : pageRect.right - containerRect.left + 12,
        top: wordRect.top - containerRect.top,
      };
      setPosition((current) =>
        current &&
        current.side === nextPosition.side &&
        Math.abs(current.offset - nextPosition.offset) < 0.1 &&
        Math.abs(current.top - nextPosition.top) < 0.1
          ? current
          : nextPosition,
      );
    };

    updatePosition();
    const observer = new ResizeObserver(updatePosition);
    observer.observe(container);
    const page = container.querySelector(".quran-page");
    if (page) {
      observer.observe(page);
    }
    window.addEventListener("resize", updatePosition);
    document.fonts?.ready.then(() => {
      if (active) {
        updatePosition();
      }
    });

    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("resize", updatePosition);
    };
  }, [
    containerRef,
    location.sura,
    location.aya,
    verse,
    translation?.id,
    isRtl,
  ]);

  if (!verse?.translation || !position) {
    return null;
  }

  return (
    <aside
      className="fixed-translation-box"
      lang={translation?.languageCode || "fa"}
      dir={translation?.direction || "rtl"}
      style={{
        [position.side]: `${position.offset}px`,
        top: `${position.top}px`,
        "--translation-font-family":
          translation?.fontList.join(", ") || '"Segoe UI", Tahoma, sans-serif',
      }}
      aria-label={t("Fixed translation")}
      aria-live="polite"
    >
      <div className="fixed-translation-heading" dir={isRtl ? "rtl" : "ltr"}>
        <strong>{translation?.name || "Translation"}</strong>
        <span>
          {verse.sura}:{verse.aya}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close fixed translation box")}
        >
          ×
        </button>
      </div>
      <p>{verse.translation}</p>
    </aside>
  );
}

