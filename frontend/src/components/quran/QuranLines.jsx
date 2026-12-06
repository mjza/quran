import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatQuranText } from "../../quranText.js";
import {
  arabicNumber,
  formatAyaNumber,
  formatTranslationAyaNumber,
} from "../../utils/numberFormatting.js";

function splitFormattedText(parts) {
  const tokens = [];
  let pendingWhitespace = "";

  for (const part of parts) {
    if (typeof part !== "string") {
      if (part.className === "sign" && tokens.length) {
        const previousToken = tokens[tokens.length - 1];
        previousToken.trailingSigns = [
          ...(previousToken.trailingSigns || []),
          {
            className: part.className,
            text: `${pendingWhitespace}${part.text}`,
          },
        ];
      } else {
        tokens.push({
          leading: pendingWhitespace,
          text: part.text,
          className: part.className,
          trailing: "",
        });
      }
      pendingWhitespace = "";
      continue;
    }

    let cursor = 0;
    for (const match of part.matchAll(/\S+/gu)) {
      tokens.push({
        leading: pendingWhitespace + part.slice(cursor, match.index),
        text: match[0],
        trailing: "",
      });
      pendingWhitespace = "";
      cursor = match.index + match[0].length;
    }
    pendingWhitespace += part.slice(cursor);
  }

  if (pendingWhitespace && tokens.length) {
    tokens[tokens.length - 1].trailing += pendingWhitespace;
  }
  return tokens;
}

function buildQuranStreams(
  verses,
  suras,
  showSigns,
  juzStarts,
  translationDirection,
) {
  const arabicItems = [];
  const arabicTokens = [];
  const basmalaTranslations = [];
  const translationTokens = [];
  let arabicIndex = 0;
  let translationIndex = 0;
  let hasTranslation = false;

  for (const verse of verses) {
    if (
      verse.aya === 0 ||
      (verse.aya === 1 && (verse.sura === 1 || verse.sura === 9))
    ) {
      const sura = suras.find((item) => item.number === verse.sura);
      arabicItems.push({
        kind: "heading",
        key: `heading-${verse.sura}:${verse.aya}`,
        sura: verse.sura,
        title: `سورة ${sura?.arabicName || arabicNumber(verse.sura)}`,
      });
    }

    const isJuzStart = juzStarts.some(
      (start) => start.startSura === verse.sura && start.startAya === verse.aya,
    );
    const verseTokens = splitFormattedText(
      formatQuranText(verse.text, { showSigns, isJuzStart }),
    ).map((token) => ({
      ...token,
      index: arabicIndex++,
      verse,
      isAyaNumber: false,
    }));

    if (verse.aya === 0) {
      arabicItems.push({
        kind: "basmala",
        key: `basmala-${verse.sura}`,
        verse,
        tokens: verseTokens,
      });
    } else {
      const lastToken = verseTokens[verseTokens.length - 1];
      if (lastToken) {
        lastToken.text = lastToken.text.replace(/\s+$/u, "");
        lastToken.trailing = lastToken.trailing.replace(/\s+$/u, "");
        lastToken.endingMarker = formatAyaNumber(verse.aya);
        lastToken.endingSpace = true;
      } else {
        verseTokens.push({
          index: arabicIndex++,
          leading: " ",
          text: formatAyaNumber(verse.aya),
          trailing: " ",
          className: "ayaNumber",
          verse,
          isAyaNumber: true,
        });
      }
      for (const token of verseTokens) {
        arabicItems.push({ kind: "token", token });
      }
    }
    arabicTokens.push(...verseTokens);

    if (
      (verse.aya === 0 || (verse.sura === 1 && verse.aya === 1)) &&
      verse.translation
    ) {
      basmalaTranslations.push(verse);
    } else if (verse.translation) {
      const textTokens = splitFormattedText([verse.translation.trimEnd()]);
      if (hasTranslation && textTokens.length) {
        textTokens[0].leading = ` ${textTokens[0].leading}`;
      }
      for (const token of textTokens) {
        translationTokens.push({
          ...token,
          index: translationIndex++,
          verse,
        });
      }
      if (verse.aya > 0) {
        translationTokens.push({
          index: translationIndex++,
          leading: "\u00a0",
          text: formatTranslationAyaNumber(verse.aya, translationDirection),
          trailing: "",
          className: "translation-aya-number",
          verse,
        });
      }
      hasTranslation = true;
    }
  }

  return {
    arabicItems,
    arabicTokens,
    basmalaTranslations,
    translationTokens,
  };
}

function renderToken(token, measure = false) {
  return (
    <Fragment key={token.index}>
      <span
        className={[
          token.className,
          token.trailingSigns?.length && "sign-attached",
          token.endingMarker && "aya-end-token",
        ]
          .filter(Boolean)
          .join(" ")}
        data-quran-token={measure ? token.index : undefined}
      >
        {`${token.leading}${token.text}${token.trailing}`}
        {token.trailingSigns?.map((sign, index) => (
          <span
            className={sign.className}
            key={`token-sign-${token.index}-${index}`}
          >
            {sign.text}
          </span>
        ))}
        {token.endingMarker && (
          <span className="ayaNumber" aria-hidden="true">
            {" "}
            {token.endingMarker}
          </span>
        )}
        {token.endingSpace && " "}
      </span>
      {token.endingMarker && <wbr />}
    </Fragment>
  );
}

function renderSuraHeading(item) {
  return (
    <div key={item.key} className="sura-heading-frame" lang="ar" dir="rtl">
      <span>{item.title}</span>
    </div>
  );
}

function measureTokenLines(node, tokens) {
  if (!node) {
    return [];
  }

  const lineHeight = Number.parseFloat(getComputedStyle(node).lineHeight);
  const threshold = Number.isFinite(lineHeight) ? lineHeight / 2 : 12;
  const lineMap = [];
  let line = -1;
  let lineTop = null;
  const tokenNodes = new Map(
    Array.from(node.querySelectorAll("[data-quran-token]"), (tokenNode) => [
      Number(tokenNode.dataset.quranToken),
      tokenNode,
    ]),
  );

  for (const token of tokens) {
    const tokenNode = tokenNodes.get(token.index);
    const textNode = tokenNode?.firstChild;
    if (!textNode || !token.text.length) {
      continue;
    }
    const range = document.createRange();
    range.setStart(textNode, token.leading.length);
    range.setEnd(textNode, token.leading.length + token.text.length);
    const top = range.getBoundingClientRect().top;

    if (lineTop === null || top - lineTop > threshold) {
      line += 1;
      lineTop = top;
    }
    lineMap[token.index] = line;
  }

  return lineMap;
}

const FIXED_ARABIC_LINE_COUNT = 15;
const OPENING_PAGE_ARABIC_LINE_COUNT = 5;
const TATWEEL_JOINING_LETTERS = new Set(
  "\u0628\u062a\u062b\u062c\u062d\u062e\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063a\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u064a\u0626",
);
const PERSIAN_TATWEEL_JOINING_LETTERS = new Set([
  ...TATWEEL_JOINING_LETTERS,
  "\u067e",
  "\u0686",
  "\u0698",
  "\u06a9",
  "\u06af",
  "\u06cc",
]);

function measureTokenWidths(node, tokens) {
  if (!node) {
    return { widths: [], contentWidth: 0, tatweelWidth: 0 };
  }

  const tokenNodes = new Map(
    Array.from(node.querySelectorAll("[data-quran-token]"), (tokenNode) => [
      Number(tokenNode.dataset.quranToken),
      tokenNode,
    ]),
  );
  const widths = [];
  for (const token of tokens) {
    const tokenNode = tokenNodes.get(token.index);
    if (tokenNode) {
      widths[token.index] = tokenNode.getBoundingClientRect().width;
    }
  }

  const style = getComputedStyle(node);
  const contentWidth =
    node.clientWidth -
    Number.parseFloat(style.paddingLeft) -
    Number.parseFloat(style.paddingRight);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context) {
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  }
  const measuredTatweelWidth = context?.measureText("\u0640").width || 0;
  const fontSize = Number.parseFloat(style.fontSize);

  return {
    widths,
    contentWidth,
    tatweelWidth: measuredTatweelWidth || fontSize * 0.4,
    canvasFont: context?.font || null,
    measureText: context
      ? (text) => context.measureText(text).width
      : null,
  };
}

function tokenWidth(token, widths) {
  const measuredWidth = widths[token.index];
  return Number.isFinite(measuredWidth) && measuredWidth > 0
    ? measuredWidth
    : Math.max(Array.from(token.text).length, 1);
}

function splitTokensIntoLines(
  tokens,
  lineCount,
  widths,
  preferAyaBoundaries = false,
  maximumLineWidth = Number.POSITIVE_INFINITY,
  preferredAyaEndNumbers = [],
) {
  if (lineCount < 1 || tokens.length < lineCount) {
    return null;
  }

  const prefixWidths = [0];
  for (const token of tokens) {
    prefixWidths.push(
      prefixWidths[prefixWidths.length - 1] + tokenWidth(token, widths),
    );
  }

  const partitions = Array.from({ length: lineCount + 1 }, () =>
    Array(tokens.length + 1).fill(-1),
  );
  let previousWidths = Array(tokens.length + 1).fill(Number.POSITIVE_INFINITY);
  let previousAyaSplits = Array(tokens.length + 1).fill(
    Number.POSITIVE_INFINITY,
  );
  let previousAyaAlignmentMisses = Array(tokens.length + 1).fill(
    Number.POSITIVE_INFINITY,
  );
  previousWidths[0] = 0;
  previousAyaSplits[0] = 0;
  previousAyaAlignmentMisses[0] = 0;
  for (let linesUsed = 1; linesUsed <= lineCount; linesUsed += 1) {
    const currentWidths = Array(tokens.length + 1).fill(
      Number.POSITIVE_INFINITY,
    );
    const currentAyaSplits = Array(tokens.length + 1).fill(
      Number.POSITIVE_INFINITY,
    );
    const currentAyaAlignmentMisses = Array(tokens.length + 1).fill(
      Number.POSITIVE_INFINITY,
    );
    const lastEnd = tokens.length - (lineCount - linesUsed);
    for (let end = linesUsed; end <= lastEnd; end += 1) {
      for (let start = linesUsed - 1; start < end; start += 1) {
        if (!Number.isFinite(previousWidths[start])) {
          continue;
        }
        const lineWidth = prefixWidths[end] - prefixWidths[start];
        if (lineWidth > maximumLineWidth) {
          continue;
        }
        const maximumWidth = Math.max(previousWidths[start], lineWidth);
        const splitsAya =
          preferAyaBoundaries &&
          start > 0 &&
          tokens[start - 1].verse === tokens[start].verse;
        const ayaSplits = previousAyaSplits[start] + Number(splitsAya);
        const preferredAyaEnd = preferredAyaEndNumbers[linesUsed - 1];
        const matchesPreferredAyaEnd =
          preferredAyaEnd != null &&
          tokens[end - 1].className === "translation-aya-number" &&
          tokens[end - 1].verse.aya === preferredAyaEnd;
        const ayaAlignmentMisses =
          previousAyaAlignmentMisses[start] +
          Number(preferredAyaEnd != null && !matchesPreferredAyaEnd);
        if (
          (preferAyaBoundaries &&
            (ayaAlignmentMisses < currentAyaAlignmentMisses[end] ||
              (ayaAlignmentMisses === currentAyaAlignmentMisses[end] &&
                (ayaSplits < currentAyaSplits[end] ||
                  (ayaSplits === currentAyaSplits[end] &&
                    maximumWidth < currentWidths[end] - 0.1))))) ||
          (!preferAyaBoundaries && maximumWidth < currentWidths[end] - 0.1)
        ) {
          currentWidths[end] = maximumWidth;
          currentAyaSplits[end] = ayaSplits;
          currentAyaAlignmentMisses[end] = ayaAlignmentMisses;
          partitions[linesUsed][end] = start;
        }
      }
    }
    previousWidths = currentWidths;
    previousAyaSplits = currentAyaSplits;
    previousAyaAlignmentMisses = currentAyaAlignmentMisses;
  }

  const lines = Array(lineCount);
  let end = tokens.length;
  for (let linesUsed = lineCount; linesUsed > 0; linesUsed -= 1) {
    const start = partitions[linesUsed][end];
    if (start < 0) {
      return null;
    }
    lines[linesUsed - 1] = tokens.slice(start, end);
    end = start;
  }
  return lines;
}

function buildFixedArabicLineMap(
  items,
  widths,
  contentWidth,
  lineCount,
  pageNumber,
) {
  const segments = [];
  let currentTokens = [];
  let currentKind = "text";
  const flushTokens = () => {
    if (currentTokens.length) {
      segments.push({ kind: currentKind, tokens: currentTokens });
      currentTokens = [];
      currentKind = "text";
    }
  };

  for (const item of items) {
    if (item.kind === "heading") {
      flushTokens();
      if (pageNumber > 2) {
        segments.push({ kind: "heading", item });
      }
    } else if (item.kind === "basmala") {
      flushTokens();
      segments.push({ kind: "basmala", tokens: item.tokens });
    } else if (
      pageNumber === 1 &&
      item.token.verse.sura === 1 &&
      item.token.verse.aya === 1
    ) {
      if (currentKind !== "basmala-verse") {
        flushTokens();
        currentKind = "basmala-verse";
      }
      currentTokens.push(item.token);
      if (item.token.endingMarker || item.token.isAyaNumber) {
        flushTokens();
      }
    } else {
      if (currentKind === "basmala-verse") {
        flushTokens();
      }
      currentTokens.push(item.token);
    }
  }
  flushTokens();

  const reservedLineCount = segments.filter(
    (segment) =>
      segment.kind === "heading" ||
      segment.kind === "basmala" ||
      segment.kind === "basmala-verse",
  ).length;
  const textSegments = segments.filter((segment) => segment.kind === "text");
  const availableTextLines = lineCount - reservedLineCount;
  if (
    availableTextLines < textSegments.length ||
    (textSegments.length === 0 && availableTextLines > 0)
  ) {
    return null;
  }

  const textWidth = textSegments.reduce(
    (total, segment) =>
      total +
      segment.tokens.reduce(
        (width, token) => width + tokenWidth(token, widths),
        0,
      ),
    0,
  );
  if (contentWidth <= 0 || textWidth > contentWidth * availableTextLines) {
    return null;
  }

  const lineCounts = segments.map((segment) =>
    segment.kind === "text" ? 1 : 0,
  );
  let remainingLines =
    availableTextLines - lineCounts.reduce((total, count) => total + count, 0);
  while (remainingLines > 0) {
    let bestIndex = -1;
    let bestWidthPerLine = -1;
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index];
      if (
        segment.kind !== "text" ||
        lineCounts[index] >= segment.tokens.length
      ) {
        continue;
      }
      const segmentWidth = segment.tokens.reduce(
        (width, token) => width + tokenWidth(token, widths),
        0,
      );
      const widthPerLine = segmentWidth / lineCounts[index];
      if (widthPerLine > bestWidthPerLine) {
        bestIndex = index;
        bestWidthPerLine = widthPerLine;
      }
    }
    if (bestIndex < 0) {
      return null;
    }
    lineCounts[bestIndex] += 1;
    remainingLines -= 1;
  }

  const lineMap = [];
  let lineIndex = 0;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (segment.kind === "heading") {
      lineIndex += 1;
      continue;
    }
    if (segment.kind !== "text") {
      for (const token of segment.tokens) {
        lineMap[token.index] = lineIndex;
      }
      lineIndex += 1;
      continue;
    }

    const lines = splitTokensIntoLines(
      segment.tokens,
      lineCounts[index],
      widths,
    );
    if (!lines) {
      return null;
    }
    for (const line of lines) {
      const lineWidth = line.reduce(
        (width, token) => width + tokenWidth(token, widths),
        0,
      );
      if (lineWidth > contentWidth + 0.5) {
        return null;
      }
      for (const token of line) {
        lineMap[token.index] = lineIndex;
      }
      lineIndex += 1;
    }
  }

  return lineIndex === lineCount ? lineMap : null;
}

function tatweelInsertionPoints(
  text,
  joiningLetters = TATWEEL_JOINING_LETTERS,
) {
  const characters = Array.from(text);
  const points = [];
  for (let index = 0; index < characters.length; index += 1) {
    if (!joiningLetters.has(characters[index])) {
      continue;
    }
    let nextIndex = index + 1;
    while (
      nextIndex < characters.length &&
      /\p{M}/u.test(characters[nextIndex])
    ) {
      nextIndex += 1;
    }
    const marks = characters.slice(index + 1, nextIndex);
    const hasKasraSmallYeh =
      marks.includes("\u0650") &&
      (marks.includes("\u06e6") || characters[nextIndex] === "\u06e6");
    if (
      characters[index] === "\u0647" &&
      (marks.includes("\u064f") || hasKasraSmallYeh)
    ) {
      continue;
    }
    if (
      nextIndex < characters.length &&
      /\p{Script=Arabic}/u.test(characters[nextIndex])
    ) {
      points.push(nextIndex);
    }
  }
  return points;
}

function insertTatweel(text, insertions) {
  const characters = Array.from(text);
  let output = "";
  for (let index = 0; index <= characters.length; index += 1) {
    output += "\u0640".repeat(insertions.get(index) || 0);
    if (index < characters.length) {
      output += characters[index];
    }
  }
  return output;
}

function addLineTatweel(
  tokens,
  widths,
  contentWidth,
  tatweelWidth,
  measureText,
  joiningLetters = TATWEEL_JOINING_LETTERS,
  fillRatio = 0.75,
  minimumWordCount = 2,
  maximumInsertionsPerPoint = 2,
) {
  const wordCount = tokens.filter((token) =>
    /\p{Script=Arabic}/u.test(token.text),
  ).length;
  if (
    wordCount < minimumWordCount ||
    tatweelWidth <= 0 ||
    !measureText
  ) {
    return tokens;
  }

  const naturalWidth = tokens.reduce(
    (width, token) => width + tokenWidth(token, widths),
    0,
  );
  const gap = contentWidth - naturalWidth;
  if (gap < tatweelWidth * 2) {
    return tokens;
  }

  const candidates = tokens.flatMap((token) =>
    tatweelInsertionPoints(token.text, joiningLetters).map((position) => ({
      tokenIndex: token.index,
      position,
    })),
  );
  if (!candidates.length) {
    return tokens;
  }

  const insertionCount = Math.min(
    candidates.length * maximumInsertionsPerPoint,
    Math.floor((gap * fillRatio) / tatweelWidth),
  );
  const getInsertions = (count) => {
    const insertionsByToken = new Map();
    for (let index = 0; index < count; index += 1) {
      const candidate = candidates[index % candidates.length];
      let insertions = insertionsByToken.get(candidate.tokenIndex);
      if (!insertions) {
        insertions = new Map();
        insertionsByToken.set(candidate.tokenIndex, insertions);
      }
      insertions.set(
        candidate.position,
        (insertions.get(candidate.position) || 0) + 1,
      );
    }
    return insertionsByToken;
  };
  const getLineText = (insertionsByToken) =>
    tokens
      .map((token) => {
        const insertions = insertionsByToken.get(token.index);
        const text = insertions
          ? insertTatweel(token.text, insertions)
          : token.text;
        const signs = (token.trailingSigns || [])
          .map((sign) => sign.text)
          .join("");
        const ayaNumber = token.endingMarker
          ? ` ${token.endingMarker}`
          : "";
        const endingSpace = token.endingSpace ? " " : "";
        return `${token.leading}${text}${token.trailing}${signs}${ayaNumber}${endingSpace}`;
      })
      .join("");
  // Arabic joining makes a tatweel's rendered width context-dependent.
  const originalCanvasWidth = measureText(getLineText(new Map()));
  if (!Number.isFinite(originalCanvasWidth)) {
    return tokens;
  }

  for (let count = insertionCount; count > 0; count -= 1) {
    const insertionsByToken = getInsertions(count);
    const canvasWidth = measureText(getLineText(insertionsByToken));
    const estimatedWidth =
      naturalWidth + canvasWidth - originalCanvasWidth;
    if (
      Number.isFinite(estimatedWidth) &&
      estimatedWidth <= contentWidth - 1
    ) {
      return tokens.map((token) => {
        const insertions = insertionsByToken.get(token.index);
        return insertions
          ? { ...token, text: insertTatweel(token.text, insertions) }
          : token;
      });
    }
  }
  return tokens;
}

function addPersianLineTatweel(
  tokens,
  widths,
  contentWidth,
  tatweelWidth,
  measureText,
) {
  return addLineTatweel(
    tokens,
    widths,
    contentWidth,
    tatweelWidth,
    measureText,
    PERSIAN_TATWEEL_JOINING_LETTERS,
    0.9,
    1,
    6,
  );
}

export function TranslationPage({ verses, translation, playingTranslation }) {
  const translationStyle = {
    "--translation-font-family":
      translation?.fontList.join(", ") || '"Segoe UI", Tahoma, sans-serif',
    direction: translation?.direction || "rtl",
  };

  return (
    <div
      className={`quran-text translation-page-text${
        translation?.noJustify ? " translation-no-justify" : ""
      }`}
      lang={translation?.languageCode || "fa"}
      dir={translation?.direction || "rtl"}
      style={translationStyle}
    >
      {verses
        .filter((verse) => verse.translation)
        .map((verse) => (
          <Fragment key={`translation-page-${verse.sura}:${verse.aya}`}>
            <span
              className={
                playingTranslation?.sura === verse.sura &&
                playingTranslation?.aya === verse.aya
                  ? "translation-playing"
                  : undefined
              }
            >
              {verse.translation.trimEnd()}
              {verse.aya > 0 && (
                <span className="translation-aya-number">
                  {"\u00a0"}
                  {formatTranslationAyaNumber(
                    verse.aya,
                    translation?.direction || "rtl",
                  )}
                </span>
              )}
            </span>{" "}
          </Fragment>
        ))}
    </div>
  );
}

export function QuranLines({
  verses,
  suras,
  translation,
  showTranslation,
  showTranslationOnHover,
  showTranslationAtEnd,
  showSigns,
  juzStarts,
  fontScale,
  quranFont,
  pageNumber,
  location,
  playingTranslation,
  navigate,
  navigateOnKeyDown,
}) {
  const arabicMeasureRef = useRef(null);
  const translationMeasureRef = useRef(null);
  const [lineMaps, setLineMaps] = useState(null);
  const streams = useMemo(
    () =>
      buildQuranStreams(
        verses,
        suras,
        showSigns,
        juzStarts,
        translation?.direction || "rtl",
      ),
    [verses, suras, showSigns, juzStarts, translation?.direction],
  );
  const translationTokensBySura = useMemo(() => {
    const groups = new Map();
    for (const token of streams.translationTokens) {
      const tokens = groups.get(token.verse.sura) || [];
      tokens.push(token);
      groups.set(token.verse.sura, tokens);
    }
    return groups;
  }, [streams.translationTokens]);
  const fontStyle = {
    "--arabic-scale": fontScale,
    "--quran-font-family": quranFont,
  };
  const translationStyle = {
    ...fontStyle,
    "--translation-font-family":
      translation?.fontList.join(", ") || '"Segoe UI", Tahoma, sans-serif',
  };
  const [hoveredVerse, setHoveredVerse] = useState(null);
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () => window.innerWidth > 820,
  );

  useEffect(() => {
    const updateViewport = () => setIsDesktopViewport(window.innerWidth > 820);
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useLayoutEffect(() => {
    let active = true;
    const measureLines = () => {
      if (!active) {
        return;
      }
      const arabicMeasureNode = arabicMeasureRef.current;
      if (
        !arabicMeasureNode ||
        arabicMeasureNode.getBoundingClientRect().width === 0
      ) {
        return;
      }
      const fixedDesktopPage = isDesktopViewport && pageNumber >= 1;
      const baseArabicLineCount =
        pageNumber > 2
          ? FIXED_ARABIC_LINE_COUNT
          : OPENING_PAGE_ARABIC_LINE_COUNT;
      const arabicMeasurements = measureTokenWidths(
        arabicMeasureRef.current,
        streams.arabicTokens,
      );
      const translationMeasurements = showTranslation
        ? measureTokenWidths(
            translationMeasureRef.current,
            streams.translationTokens,
          )
        : null;
      let fixedArabicLineMap = null;
      if (arabicMeasurements) {
        for (
          let lineCount = baseArabicLineCount;
          lineCount <= streams.arabicItems.length;
          lineCount += 1
        ) {
          fixedArabicLineMap = buildFixedArabicLineMap(
            streams.arabicItems,
            arabicMeasurements.widths,
            arabicMeasurements.contentWidth,
            lineCount,
            pageNumber,
          );
          if (fixedArabicLineMap) {
            break;
          }
        }
      }
      const nextLineMaps = {
        arabic:
          fixedArabicLineMap ||
          measureTokenLines(arabicMeasureRef.current, streams.arabicTokens),
        translation: showTranslation
          ? measureTokenLines(
              translationMeasureRef.current,
              streams.translationTokens,
            )
          : [],
        fixedArabic: Boolean(fixedArabicLineMap),
        arabicTokenWidths: arabicMeasurements?.widths || [],
        arabicContentWidth: arabicMeasurements?.contentWidth || 0,
        arabicTatweelWidth: arabicMeasurements?.tatweelWidth || 0,
        arabicCanvasFont: arabicMeasurements?.canvasFont || null,
        arabicMeasureText: arabicMeasurements?.measureText || null,
        translationTokenWidths: translationMeasurements?.widths || [],
        translationContentWidth: translationMeasurements?.contentWidth || 0,
        translationTatweelWidth: translationMeasurements?.tatweelWidth || 0,
        translationCanvasFont: translationMeasurements?.canvasFont || null,
        translationMeasureText:
          translationMeasurements?.measureText || null,
      };

      setLineMaps((current) => {
        const sameMap = (left, right) =>
          left.length === right.length &&
          left.every((value, index) => value === right[index]);
        const sameWidths = (left, right) =>
          left.length === right.length &&
          left.every((value, index) => Math.abs(value - right[index]) < 0.1);
        if (
          current &&
          sameMap(current.arabic, nextLineMaps.arabic) &&
          sameMap(current.translation, nextLineMaps.translation) &&
          current.fixedArabic === nextLineMaps.fixedArabic &&
          sameWidths(
            current.arabicTokenWidths,
            nextLineMaps.arabicTokenWidths,
          ) &&
          sameWidths(
            current.translationTokenWidths,
            nextLineMaps.translationTokenWidths,
          ) &&
          Math.abs(
            current.arabicContentWidth - nextLineMaps.arabicContentWidth,
          ) < 0.1 &&
          Math.abs(
            current.arabicTatweelWidth - nextLineMaps.arabicTatweelWidth,
          ) < 0.1 &&
          current.arabicCanvasFont === nextLineMaps.arabicCanvasFont &&
          Math.abs(
            current.translationContentWidth -
              nextLineMaps.translationContentWidth,
          ) < 0.1 &&
          Math.abs(
            current.translationTatweelWidth -
              nextLineMaps.translationTatweelWidth,
          ) < 0.1 &&
          current.translationCanvasFont ===
            nextLineMaps.translationCanvasFont
        ) {
          return current;
        }
        return nextLineMaps;
      });
    };

    measureLines();
    const observer = new ResizeObserver(measureLines);
    const observedNodes = [
      arabicMeasureRef.current,
      showTranslation ? translationMeasureRef.current : null,
    ];
    for (const node of observedNodes) {
      if (node) {
        observer.observe(node);
      }
    }
    window.addEventListener("resize", measureLines);
    document.fonts?.ready.then(() => {
      if (active) {
        measureLines();
      }
    });
    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("resize", measureLines);
    };
  }, [
    streams,
    showTranslation,
    fontScale,
    quranFont,
    pageNumber,
    isDesktopViewport,
    translation?.id,
  ]);

  const seenVerses = new Set();
  const renderAyaFragment = (tokens, key) => {
    const verse = tokens[0].verse;
    const verseKey = `${verse.sura}:${verse.aya}`;
    const isFirstFragment = !seenVerses.has(verseKey);
    seenVerses.add(verseKey);
    const active = verse.sura === location.sura && verse.aya === location.aya;
    const hovered = hoveredVerse === verseKey;
    const hasHoverTranslation =
      showTranslationOnHover && !showTranslation && verse.translation;
    const tooltipId = `translation-tooltip-${key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;

    return (
      <span
        key={key}
        className={`aya ${active ? "aya-selected" : ""} ${
          hovered ? "aya-hovered" : ""
        }`}
        id={isFirstFragment ? `verse-${verse.sura}-${verse.aya}` : undefined}
        data-verse-location={verseKey}
        aria-describedby={hasHoverTranslation ? tooltipId : undefined}
        lang="ar"
        dir="rtl"
        role={isFirstFragment ? "button" : undefined}
        tabIndex={isFirstFragment ? 0 : undefined}
        onClick={() => navigate(verse.sura, verse.aya)}
        onKeyDown={
          isFirstFragment
            ? (event) => navigateOnKeyDown(event, verse.sura, verse.aya)
            : undefined
        }
        onMouseEnter={() => setHoveredVerse(verseKey)}
        onMouseLeave={() =>
          setHoveredVerse((current) => (current === verseKey ? null : current))
        }
        onFocus={() => setHoveredVerse(verseKey)}
        onBlur={() =>
          setHoveredVerse((current) => (current === verseKey ? null : current))
        }
      >
        {tokens.map((token) => renderToken(token))}
        {hasHoverTranslation && (
          <span
            className="translation-hover-popup"
            id={tooltipId}
            role="tooltip"
            lang={translation?.languageCode || "fa"}
            dir={translation?.direction || "rtl"}
            style={translationStyle}
          >
            <span className="translation-hover-heading">
              <strong>{translation?.name || "Translation"}</strong>
              <span>
                {verse.sura}:{verse.aya}
              </span>
            </span>
            <span className="translation-hover-text">{verse.translation}</span>
          </span>
        )}
      </span>
    );
  };

  let pendingHeadings = [];
  let currentArabicLine = null;
  const arabicLines = [];
  const headingsByLine = [];
  const addArabicLine = (tokens, kind = "arabic") => {
    const lineIndex = arabicLines.length;
    headingsByLine[lineIndex] = pendingHeadings;
    pendingHeadings = [];
    arabicLines.push({ kind, tokens });
  };
  const flushArabicLine = () => {
    if (currentArabicLine) {
      addArabicLine(currentArabicLine.tokens, currentArabicLine.kind);
      currentArabicLine = null;
    }
  };

  for (const item of streams.arabicItems) {
    if (item.kind === "heading") {
      flushArabicLine();
      if (lineMaps?.fixedArabic && pageNumber > 2) {
        addArabicLine([item], "heading");
      } else {
        pendingHeadings.push(item);
      }
    } else if (item.kind === "basmala") {
      flushArabicLine();
      addArabicLine(item.tokens, "basmala");
    } else if (
      pageNumber === 1 &&
      item.token.verse.sura === 1 &&
      item.token.verse.aya === 1
    ) {
      if (currentArabicLine && currentArabicLine.kind !== "basmala-verse") {
        flushArabicLine();
      }
      if (!currentArabicLine) {
        currentArabicLine = {
          line: "basmala-verse",
          tokens: [],
          kind: "basmala-verse",
        };
      }
      currentArabicLine.tokens.push(item.token);
      if (item.token.endingMarker || item.token.isAyaNumber) {
        flushArabicLine();
      }
    } else {
      const line = lineMaps?.arabic[item.token.index] ?? 0;
      if (currentArabicLine && currentArabicLine.line !== line) {
        flushArabicLine();
      }
      if (!currentArabicLine) {
        currentArabicLine = {
          line,
          tokens: [],
          kind: "arabic",
        };
      }
      currentArabicLine.tokens.push(item.token);
    }
  }
  flushArabicLine();
  if (pendingHeadings.length) {
    headingsByLine[arabicLines.length] = pendingHeadings;
  }

  const arabicTextLineCountsBySura = new Map();
  const arabicAyaLineEndsBySura = new Map();
  for (const line of arabicLines) {
    if (line.kind !== "arabic") {
      continue;
    }
    const sura = line.tokens[0].verse.sura;
    arabicTextLineCountsBySura.set(
      sura,
      (arabicTextLineCountsBySura.get(sura) || 0) + 1,
    );
    let lastMarkedAya = null;
    for (let index = line.tokens.length - 1; index >= 0; index -= 1) {
      const token = line.tokens[index];
      if (token.endingMarker || token.isAyaNumber) {
        lastMarkedAya = token.verse.aya;
        break;
      }
    }
    const ayaLineEnds = arabicAyaLineEndsBySura.get(sura) || [];
    ayaLineEnds.push(lastMarkedAya);
    arabicAyaLineEndsBySura.set(sura, ayaLineEnds);
  }

  const translationLinesBySura = new Map();
  if (showTranslation) {
    for (const token of streams.translationTokens) {
      const line = lineMaps?.translation[token.index] ?? 0;
      let lines = translationLinesBySura.get(token.verse.sura);
      if (!lines) {
        lines = [];
        translationLinesBySura.set(token.verse.sura, lines);
      }
      let current = lines[lines.length - 1];
      if (!current || current.line !== line) {
        current = { line, tokens: [] };
        lines.push(current);
      }
      current.tokens.push(token);
    }

    for (const [sura, lines] of translationLinesBySura) {
      const arabicLineCount = arabicTextLineCountsBySura.get(sura) || 0;
      const tokens = translationTokensBySura.get(sura) || [];
      const measurementsAvailable =
        (lineMaps?.translationTokenWidths?.length || 0) >= tokens.length;
      const lastLineWidth = lines[lines.length - 1]?.tokens.reduce(
        (width, token) =>
          width + tokenWidth(token, lineMaps?.translationTokenWidths || []),
        0,
      );
      const shouldExtend =
        arabicLineCount > 0 &&
        lines.length <= arabicLineCount &&
        measurementsAvailable &&
        lineMaps.translationContentWidth > 0 &&
        lastLineWidth <
          lineMaps.translationContentWidth -
            lineMaps.translationTatweelWidth * 2;
      if (!shouldExtend) {
        continue;
      }

      if (tokens.length >= arabicLineCount && measurementsAvailable) {
        const hasReadableLines = (candidateLines) =>
          candidateLines?.every(
            (line) =>
              line.filter(
                (token) => token.className !== "translation-aya-number",
              ).length > 1,
          );
        const ayaAlignedLines = splitTokensIntoLines(
          tokens,
          arabicLineCount,
          lineMaps.translationTokenWidths,
          true,
          lineMaps.translationContentWidth + 0.5,
          arabicAyaLineEndsBySura.get(sura),
        );
        const widthBalancedLines =
          hasReadableLines(ayaAlignedLines) && ayaAlignedLines
            ? ayaAlignedLines
            : splitTokensIntoLines(
                tokens,
                arabicLineCount,
                lineMaps.translationTokenWidths,
                false,
                lineMaps.translationContentWidth + 0.5,
              );
        const balancedLines = hasReadableLines(widthBalancedLines)
          ? widthBalancedLines
          : null;
        if (balancedLines) {
          translationLinesBySura.set(
            sura,
            balancedLines.map((line, index) => ({
              line: index,
              tokens: line,
              addTatweel: true,
            })),
          );
          continue;
        }
      }

      translationLinesBySura.set(
        sura,
        lines.map((line) => ({ ...line, addTatweel: true })),
      );
    }
  }

  const renderTranslationLine = (line, index, sura, isLastLine) => {
    const verseGroups = [];
    const addTranslationTatweel =
      line.addTatweel && translation?.languageCode === "fa";
    const displayTokens = addTranslationTatweel
      ? addPersianLineTatweel(
          line.tokens,
          lineMaps.translationTokenWidths,
          lineMaps.translationContentWidth,
          lineMaps.translationTatweelWidth,
          lineMaps.translationMeasureText,
        )
      : line.tokens;
    for (const token of displayTokens) {
      const current = verseGroups[verseGroups.length - 1];
      if (
        !current ||
        current.verse.sura !== token.verse.sura ||
        current.verse.aya !== token.verse.aya
      ) {
        verseGroups.push({ verse: token.verse, tokens: [token] });
      } else {
        current.tokens.push(token);
      }
    }

    return (
      <div
        className={`translation-line ${
          addTranslationTatweel ? "translation-extended" : ""
        } ${
          translation?.noJustify ? "translation-no-justify" : ""
        } ${isLastLine ? "last-in-stream" : ""}`}
        lang={translation?.languageCode || "fa"}
        dir={translation?.direction || "rtl"}
        style={translationStyle}
        key={`translation-line-${sura}-${index}`}
      >
        {verseGroups.map((group, groupIndex) => {
          const isPlaying =
            playingTranslation?.sura === group.verse.sura &&
            playingTranslation?.aya === group.verse.aya;
          return (
            <span
              className={isPlaying ? "translation-playing" : undefined}
              key={`translation-aya-${sura}-${index}-${groupIndex}`}
            >
              {group.tokens.map((token) => renderToken(token))}
            </span>
          );
        })}
      </div>
    );
  };

  const renderMeasuredArabicLine = (line, index, isLastLine) => {
    if (line.kind === "heading") {
      return renderSuraHeading(line.tokens[0]);
    }
    if (line.kind === "basmala") {
      return (
        <div className="arabic-line basmala-line" key={`arabic-line-${index}`}>
          <span className="basmala" lang="ar" dir="rtl">
            {line.tokens.map((token) => renderToken(token))}
          </span>
        </div>
      );
    }
    if (line.kind === "basmala-verse") {
      return (
        <div className="arabic-line basmala-line" key={`arabic-line-${index}`}>
          <span className="basmala" lang="ar" dir="rtl">
            {renderAyaFragment(
              line.tokens,
              `basmala-verse-${line.tokens[0].verse.sura}:${line.tokens[0].verse.aya}`,
            )}
          </span>
        </div>
      );
    }

    const displayTokens =
      line.kind === "arabic" && lineMaps && quranFont !== "saleem"
        ? addLineTatweel(
            line.tokens,
            lineMaps.arabicTokenWidths,
            lineMaps.arabicContentWidth,
            lineMaps.arabicTatweelWidth,
            lineMaps.arabicMeasureText,
          )
        : line.tokens;
    const verseGroups = [];
    for (const token of displayTokens) {
      const current = verseGroups[verseGroups.length - 1];
      if (!current || current.verse !== token.verse) {
        verseGroups.push({ verse: token.verse, tokens: [token] });
      } else {
        current.tokens.push(token);
      }
    }
    return (
      <div
        className={`arabic-line arabic-tatweel-justified ${
          isLastLine ? "last-in-stream" : ""
        }`}
        key={`arabic-line-${index}`}
      >
        {verseGroups.map((verseGroup, verseIndex) =>
          renderAyaFragment(
            verseGroup.tokens,
            `line-${index}-aya-${verseGroup.verse.sura}:${verseGroup.verse.aya}-${verseIndex}`,
          ),
        )}
      </div>
    );
  };

  const renderBasmalaTranslation = (arabicLine) => {
    const basmalaTranslation = streams.basmalaTranslations.find(
      (verse) =>
        verse.sura === arabicLine.tokens[0].verse.sura &&
        verse.aya === arabicLine.tokens[0].verse.aya,
    );
    if (!showTranslation || !basmalaTranslation) {
      return null;
    }

    return (
      <div
        className={`translation-basmala ${
          translation?.noJustify ? "translation-no-justify" : ""
        }`}
        lang={translation?.languageCode || "fa"}
        dir={translation?.direction || "rtl"}
        style={translationStyle}
        key={`translation-basmala-${basmalaTranslation.sura}:${basmalaTranslation.aya}`}
      >
        {basmalaTranslation.translation.trimEnd()}
        {arabicLine.kind === "basmala-verse" && (
          <span className="translation-aya-number">
            {"\u00a0"}
            {formatTranslationAyaNumber(
              basmalaTranslation.aya,
              translation?.direction || "rtl",
            )}
          </span>
        )}
      </div>
    );
  };

  function renderTranslationAtEnd() {
    return (
      <div
        className={`translation-end-page ${
          translation?.noJustify ? "translation-no-justify" : ""
        }`}
        lang={translation?.languageCode || "fa"}
        dir={translation?.direction || "rtl"}
        style={translationStyle}
      >
        <p className="translation-end-text">
          {verses
            .filter((verse) => verse.translation)
            .map((verse) => (
              <Fragment key={`translation-end-${verse.sura}:${verse.aya}`}>
                {verse.translation.trimEnd()}
                {verse.aya > 0 && (
                  <span className="translation-aya-number">
                    {"\u00a0"}
                    {formatTranslationAyaNumber(
                      verse.aya,
                      translation?.direction || "rtl",
                    )}
                  </span>
                )}{" "}
              </Fragment>
            ))}
        </p>
      </div>
    );
  }

  const output = [];
  const arabicSections = [];
  for (let index = 0; index < arabicLines.length; index += 1) {
    const line = arabicLines[index];
    const sura =
      line.kind === "heading" ? line.tokens[0].sura : line.tokens[0].verse.sura;
    let section = arabicSections[arabicSections.length - 1];
    if (!section || section.sura !== sura) {
      section = { sura, lineIndexes: [] };
      arabicSections.push(section);
    }
    section.lineIndexes.push(index);
  }

  for (const section of arabicSections) {
    const sectionTranslationLines =
      translationLinesBySura.get(section.sura) || [];
    let translationIndex = 0;
    for (const arabicIndex of section.lineIndexes) {
      headingsByLine[arabicIndex]?.forEach((heading) =>
        output.push(renderSuraHeading(heading)),
      );
      const arabicLine = arabicLines[arabicIndex];
      output.push(
        renderMeasuredArabicLine(
          arabicLine,
          arabicIndex,
          arabicIndex === arabicLines.length - 1,
        ),
      );

      if (
        arabicLine.kind === "basmala" ||
        arabicLine.kind === "basmala-verse"
      ) {
        const basmalaTranslation = renderBasmalaTranslation(arabicLine);
        if (basmalaTranslation) {
          output.push(basmalaTranslation);
        }
      } else if (
        arabicLine.kind !== "heading" &&
        translationIndex < sectionTranslationLines.length
      ) {
        output.push(
          renderTranslationLine(
            sectionTranslationLines[translationIndex],
            translationIndex,
            section.sura,
            translationIndex === sectionTranslationLines.length - 1,
          ),
        );
        translationIndex += 1;
      }
    }

    while (translationIndex < sectionTranslationLines.length) {
      output.push(
        renderTranslationLine(
          sectionTranslationLines[translationIndex],
          translationIndex,
          section.sura,
          translationIndex === sectionTranslationLines.length - 1,
        ),
      );
      translationIndex += 1;
    }
  }
  headingsByLine[arabicLines.length]?.forEach((heading) =>
    output.push(renderSuraHeading(heading)),
  );

  return (
    <>
      <div
        ref={arabicMeasureRef}
        className="quran-text quran-line-measure"
        style={fontStyle}
        aria-hidden="true"
      >
        {streams.arabicItems.map((item) => {
          if (item.kind === "heading") {
            return renderSuraHeading(item);
          }
          if (item.kind === "basmala") {
            return (
              <div className="basmala-row" key={item.key}>
                <span className="basmala" lang="ar" dir="rtl">
                  {item.tokens.map((token) => renderToken(token, true))}
                </span>
              </div>
            );
          }
          return renderToken(item.token, true);
        })}
      </div>
      <div
        ref={translationMeasureRef}
        className="quran-text quran-line-measure translation-stream-measure"
        lang={translation?.languageCode || "fa"}
        dir={translation?.direction || "rtl"}
        style={translationStyle}
        aria-hidden="true"
      >
        {showTranslation &&
          Array.from(translationTokensBySura, ([sura, tokens]) => (
            <div className="translation-measure-sura" key={sura}>
              {tokens.map((token) => renderToken(token, true))}
            </div>
          ))}
      </div>
      <div
        className={`quran-text${
          quranFont === "saleem" ? " quran-font-saleem" : ""
        }`}
        style={translationStyle}
      >
        {lineMaps && output}
        {!showTranslation && showTranslationAtEnd && renderTranslationAtEnd()}
      </div>
    </>
  );
}

