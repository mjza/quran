import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { formatQuranText } from "./quranText.js";

const EDITIONS = [
  ["quran_text_uthmani", "Uthmani"],
  ["quran_text_uthmani_min", "Uthmani (compact)"],
  ["quran_text_simple", "Simple"],
  ["quran_text_simple_clean", "Simple (clean)"],
  ["quran_text_simple_min", "Simple (compact)"],
  ["quran_text_simple_plain", "Simple (plain)"],
];
const HEZB_PORTION_LABELS = [
  "Hezb {{hezb}}",
  "Hezb {{hezb}} \u00BC",
  "Hezb {{hezb}} \u00BD",
  "Hezb {{hezb}} \u00BE",
];
const PAGE_NAVIGATION_CLICK_COOLDOWN_MS = 500;
const SAKTAH_VERSES = new Set(["18:1", "36:52", "75:27", "83:14"]);

function hasBasmalaAya(sura) {
  return sura !== 1 && sura !== 9;
}

function playbackRateToSliderPosition(rate) {
  return rate <= 1 ? ((rate - 0.25) / 0.75) * 50 : 50 + ((rate - 1) / 1) * 50;
}

function sliderPositionToPlaybackRate(position) {
  const rawRate =
    position <= 50
      ? 0.25 + (position / 50) * 0.75
      : 1 + ((position - 50) / 50) * 1;
  return Number((0.25 + Math.round((rawRate - 0.25) / 0.05) * 0.05).toFixed(2));
}

function AudioSpeedControl({
  playbackRate,
  onPlaybackRateChange,
  className = "",
}) {
  const controlRef = useRef(null);
  const rateLabel = `${playbackRate.toFixed(2)}×`;

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      const control = controlRef.current;
      if (control?.open && !control.contains(event.target)) {
        control.open = false;
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  const handleSpeedKeyDown = (event) => {
    let nextRate;
    if (event.key === "ArrowUp" || event.key === "ArrowRight") {
      nextRate = Math.min(2, playbackRate + 0.05);
    } else if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
      nextRate = Math.max(0.25, playbackRate - 0.05);
    } else if (event.key === "Home") {
      nextRate = 0.25;
    } else if (event.key === "End") {
      nextRate = 2;
    } else {
      return;
    }

    event.preventDefault();
    onPlaybackRateChange(Number(nextRate.toFixed(2)));
  };

  return (
    <details
      className={`audio-speed-control ${className}`.trim()}
      ref={controlRef}
    >
      <summary
        className="audio-control-button audio-speed-button"
        aria-label={`Playback speed, ${rateLabel}`}
        title="Playback speed"
      >
        {rateLabel}
      </summary>
      <div className="audio-volume-popover audio-speed-popover">
        <div className="audio-slider-heading">
          <div className="audio-volume-label">
            <span>Speed</span>
            <output>{rateLabel}</output>
          </div>
          <button
            className="audio-slider-reset"
            type="button"
            aria-label="Reset playback speed to 1.00×"
            onClick={() => onPlaybackRateChange(1)}
          >
            Reset
          </button>
        </div>
        <div className="audio-speed-picker">
          <div className="audio-speed-stops" aria-hidden="true">
            <span>2.0×</span>
            <span>1.0×</span>
            <span>0.25×</span>
          </div>
          <input
            className="audio-volume-slider audio-speed-slider"
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={playbackRateToSliderPosition(playbackRate)}
            aria-label="Playback speed"
            aria-valuemin="0.25"
            aria-valuemax="2"
            aria-valuenow={playbackRate}
            aria-valuetext={`${rateLabel} speed`}
            onChange={(event) =>
              onPlaybackRateChange(
                sliderPositionToPlaybackRate(Number(event.target.value)),
              )
            }
            onKeyDown={handleSpeedKeyDown}
          />
        </div>
      </div>
    </details>
  );
}

function arabicNumber(value) {
  return String(value).replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[digit]);
}

function normalizeArabicDigits(value) {
  return String(value).replace(/[٠-٩۰-۹]/g, (digit) => {
    const digitCode = digit.charCodeAt(0);
    return String(digitCode - (digitCode >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

function arabicNumberName(value) {
  const ordinalNames = [
    "الاول",
    "الثاني",
    "الثالث",
    "الرابع",
    "الخامس",
    "السادس",
    "السابع",
    "الثامن",
    "التاسع",
    "العاشر",
  ];
  const tensNames = ["عشر", "العشرون", "الثلاثون"];
  if (value < 1 || value >= 40) return "";
  if (value <= 10) return ordinalNames[value - 1];

  const remainder = value % 10;
  const tens = parseInt(value / 10);
  ordinalNames[0] = "الحادي";
  return (
    (remainder > 0
      ? ordinalNames[remainder - 1] + (tens > 1 ? " و" : " ")
      : "") + tensNames[tens - 1]
  );
}

function formatAyaNumber(value) {
  return `\u200e﴿${arabicNumber(value)}﴾\u200f`;
}

function formatTranslationAyaNumber(value, direction) {
  if (direction === "ltr") {
    return `\u200e﴾${value}﴿\u200f`;
  }
  return formatAyaNumber(value);
}

function readHash() {
  const match = window.location.hash.match(/^#?(\d+):(\d+)$/);
  if (!match) {
    return { sura: 1, aya: 1 };
  }
  const aya = Number(match[2]);
  return { sura: Number(match[1]), aya: aya === 0 ? 1 : aya };
}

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
  joiningLetters = TATWEEL_JOINING_LETTERS,
  fillRatio = 0.75,
  minimumWordCount = 2,
  maximumInsertionsPerPoint = 2,
) {
  const wordCount = tokens.filter((token) =>
    /\p{Script=Arabic}/u.test(token.text),
  ).length;
  if (wordCount < minimumWordCount || tatweelWidth <= 0) {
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
  const insertionsByToken = new Map();
  for (let index = 0; index < insertionCount; index += 1) {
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

  return tokens.map((token) => {
    const insertions = insertionsByToken.get(token.index);
    return insertions
      ? { ...token, text: insertTatweel(token.text, insertions) }
      : token;
  });
}

function addPersianLineTatweel(tokens, widths, contentWidth, tatweelWidth) {
  return addLineTatweel(
    tokens,
    widths,
    contentWidth,
    tatweelWidth,
    PERSIAN_TATWEEL_JOINING_LETTERS,
    0.9,
    1,
    6,
  );
}

function QuranLines({
  verses,
  suras,
  translation,
  showTranslation,
  showTranslationOnHover,
  showTranslationAtEnd,
  showSigns,
  juzStarts,
  fontScale,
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
  const fontStyle = { "--arabic-scale": fontScale };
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
      const fixedDesktopPage = isDesktopViewport && pageNumber >= 1;
      const baseArabicLineCount =
        pageNumber > 2
          ? FIXED_ARABIC_LINE_COUNT
          : OPENING_PAGE_ARABIC_LINE_COUNT;
      const arabicMeasurements = fixedDesktopPage
        ? measureTokenWidths(arabicMeasureRef.current, streams.arabicTokens)
        : null;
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
        translationTokenWidths: translationMeasurements?.widths || [],
        translationContentWidth: translationMeasurements?.contentWidth || 0,
        translationTatweelWidth: translationMeasurements?.tatweelWidth || 0,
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
          Math.abs(
            current.translationContentWidth -
              nextLineMaps.translationContentWidth,
          ) < 0.1 &&
          Math.abs(
            current.translationTatweelWidth -
              nextLineMaps.translationTatweelWidth,
          ) < 0.1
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

  const renderContinuousArabic = () => {
    const output = [];
    for (let index = 0; index < streams.arabicItems.length; ) {
      const item = streams.arabicItems[index];
      if (item.kind === "heading") {
        output.push(renderSuraHeading(item));
        index += 1;
      } else if (item.kind === "basmala") {
        output.push(
          <div className="basmala-row" key={item.key}>
            <span className="basmala" lang="ar" dir="rtl">
              {item.tokens.map((token) => renderToken(token))}
            </span>
          </div>,
        );
        index += 1;
      } else if (
        pageNumber === 1 &&
        item.token.verse.sura === 1 &&
        item.token.verse.aya === 1
      ) {
        const tokens = [];
        while (
          index < streams.arabicItems.length &&
          streams.arabicItems[index].kind === "token" &&
          streams.arabicItems[index].token.verse === item.token.verse
        ) {
          tokens.push(streams.arabicItems[index].token);
          index += 1;
        }
        output.push(
          <div className="basmala-row" key="basmala-verse-1">
            <span className="basmala" lang="ar" dir="rtl">
              {renderAyaFragment(tokens, "basmala-verse-1")}
            </span>
          </div>,
        );
      } else {
        const tokens = [];
        while (
          index < streams.arabicItems.length &&
          streams.arabicItems[index].kind === "token" &&
          streams.arabicItems[index].token.verse === item.token.verse
        ) {
          tokens.push(streams.arabicItems[index].token);
          index += 1;
        }
        output.push(
          renderAyaFragment(
            tokens,
            `aya-${item.token.verse.sura}:${item.token.verse.aya}`,
          ),
        );
      }
    }
    return output;
  };

  const isFixedDesktopPage = isDesktopViewport && pageNumber >= 1;
  if (!showTranslation && !isFixedDesktopPage) {
    return (
      <div className="quran-text" style={fontStyle}>
        {renderContinuousArabic()}
        {!showTranslation && showTranslationAtEnd && renderTranslationAtEnd()}
      </div>
    );
  }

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
      lineMaps?.fixedArabic && line.kind === "arabic"
        ? addLineTatweel(
            line.tokens,
            lineMaps.arabicTokenWidths,
            lineMaps.arabicContentWidth,
            lineMaps.arabicTatweelWidth,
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
        className={`arabic-line ${
          lineMaps?.fixedArabic ? "fixed-justified" : ""
        } ${isLastLine ? "last-in-stream" : ""}`}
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
      <div className="quran-text" style={translationStyle}>
        {lineMaps && output}
        {!showTranslation && showTranslationAtEnd && renderTranslationAtEnd()}
      </div>
    </>
  );
}

async function requestJson(url, signal) {
  const response = await fetch(url, { signal });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error || "The request could not be completed.");
  }
  return body;
}

function SearchableSuraSelect({ suras, selectedSura, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const filteredSuras = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return suras.filter((sura) =>
      sura.name.toLowerCase().includes(normalizedQuery),
    );
  }, [query, suras]);

  useEffect(() => {
    setIsOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, [selectedSura?.number]);

  const selectSura = (sura) => {
    onChange(sura.number);
    setIsOpen(false);
    setQuery("");
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setQuery("");
        setActiveIndex(0);
      } else {
        setActiveIndex((index) =>
          Math.min(index + 1, filteredSuras.length - 1),
        );
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && isOpen) {
      event.preventDefault();
      if (filteredSuras[activeIndex]) {
        selectSura(filteredSuras[activeIndex]);
      }
    } else if (event.key === "Escape" && isOpen) {
      setIsOpen(false);
      setQuery("");
    }
  };

  return (
    <div className="sura-picker">
      <input
        id="sura-select"
        className="sura-search-input"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls="sura-options"
        aria-activedescendant={
          isOpen && filteredSuras[activeIndex]
            ? `sura-option-${filteredSuras[activeIndex].number}`
            : undefined
        }
        placeholder={selectedSura?.name || "Search suras"}
        value={isOpen ? query : selectedSura?.name || ""}
        onFocus={() => {
          setIsOpen(true);
          setQuery("");
          setActiveIndex(0);
        }}
        onBlur={() => {
          setIsOpen(false);
          setQuery("");
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      {isOpen && (
        <div className="sura-options" id="sura-options" role="listbox">
          {filteredSuras.length ? (
            filteredSuras.map((sura, index) => (
              <div
                id={`sura-option-${sura.number}`}
                className={`sura-option${index === activeIndex ? " active" : ""}`}
                key={sura.number}
                role="option"
                aria-selected={sura.number === selectedSura?.number}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectSura(sura)}
              >
                {String(sura.number).padStart(3, "0")} · {sura.name}
              </div>
            ))
          ) : (
            <div className="sura-no-results" role="status">
              No suras found
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QuranPageMarginMarkers({
  markers,
  pageNumber,
  variant = "hezb",
  mobileMarkers,
}) {
  const railRef = useRef(null);
  const [positions, setPositions] = useState([]);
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
        const verseRect = verse?.getClientRects()[0];
        return verseRect
          ? [
              {
                marker,
                top: verseRect.top - pageContentTop + verseRect.height / 2,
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

  return (
    <div
      className="quran-page-margin-rail"
      ref={railRef}
      aria-hidden={!allMarkers.length}
    >
      {positions.map(({ marker, top }) => {
        const markerVariant = marker.variant || variant;
        return (
          <div
            className={`quran-page-margin-marker${
              markerVariant === "hezb"
                ? ""
                : ` quran-page-margin-marker-${markerVariant}`
            }${marker.mobileOnly ? " quran-page-margin-marker-mobile-only" : ""}`}
            key={marker.key}
            style={{ top: `${top}px` }}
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

function FixedTranslationBox({
  containerRef,
  location,
  translation,
  verse,
  onClose,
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
        left: pageRect.right - containerRect.left + 12,
        top: wordRect.top - containerRect.top,
      };
      setPosition((current) =>
        current &&
        Math.abs(current.left - nextPosition.left) < 0.1 &&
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
  }, [containerRef, location.sura, location.aya, verse, translation?.id]);

  if (!verse?.translation || !position) {
    return null;
  }

  return (
    <aside
      className="fixed-translation-box"
      lang={translation?.languageCode || "fa"}
      dir={translation?.direction || "rtl"}
      style={{
        left: `${position.left}px`,
        top: `${position.top}px`,
        "--translation-font-family":
          translation?.fontList.join(", ") || '"Segoe UI", Tahoma, sans-serif',
      }}
      aria-label="Fixed translation"
      aria-live="polite"
    >
      <div className="fixed-translation-heading">
        <strong>{translation?.name || "Translation"}</strong>
        <span>
          {verse.sura}:{verse.aya}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close fixed translation box"
        >
          ×
        </button>
      </div>
      <p>{verse.translation}</p>
    </aside>
  );
}

function App() {
  const [location, setLocation] = useState(readHash);
  const [reader, setReader] = useState(null);
  const [suras, setSuras] = useState([]);
  const [juzStarts, setJuzStarts] = useState([]);
  const [hezbStarts, setHezbStarts] = useState([]);
  const [reciters, setReciters] = useState([]);
  const [translations, setTranslations] = useState([]);
  const [edition, setEdition] = useState(EDITIONS[0][0]);
  const [reciter, setReciter] = useState("");
  const [translationId, setTranslationId] = useState("fa.fooladvand");
  const [translationDisplay, setTranslationDisplay] = useState("none");
  const [mobilePanel, setMobilePanel] = useState(null);
  const [mobileNavigationMode, setMobileNavigationMode] = useState("sura");
  const [mobileReaderView, setMobileReaderView] = useState("quran");
  const [mobilePageError, setMobilePageError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchHasSubmitted, setSearchHasSubmitted] = useState(false);
  const [searchError, setSearchError] = useState("");
  const showTranslation = translationDisplay === "inline";
  const showTranslationOnHover = translationDisplay === "hover";
  const showTranslationAtEnd = translationDisplay === "end";
  const showFixedTranslation = translationDisplay === "fixed";
  const [showSigns, setShowSigns] = useState(true);
  const [playTranslation, setPlayTranslation] = useState(false);
  const [fontScale, setFontScale] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [isPageInputFocused, setIsPageInputFocused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isPageNavigationLoading, setIsPageNavigationLoading] = useState(false);
  const [error, setError] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioTrack, setAudioTrack] = useState("recitation");
  const [basmalaPlayed, setBasmalaPlayed] = useState(false);
  const audioRef = useRef(null);
  const audioVolumeRef = useRef(null);
  const searchRequestRef = useRef(null);
  const previousAudioVolumeRef = useRef(1);
  const pageCacheRef = useRef(new Map());
  const pageRequestsRef = useRef(new Map());
  const activePageRef = useRef(null);
  const pageNavigationRequestRef = useRef(0);
  const pageNavigationLoadingRef = useRef(false);
  const pageNavigationLastStartedAtRef = useRef(0);
  const pageNavigationTargetRef = useRef(null);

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

  const activateReaderPage = useCallback(
    (data, selectedEdition, selectedTranslationId) => {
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
    },
    [],
  );

  const loadPageData = useCallback(
    (pageNumber, selectedEdition, selectedTranslationId) => {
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
    },
    [],
  );

  const currentSura = useMemo(
    () => suras.find((item) => item.number === location.sura),
    [suras, location.sura],
  );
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
  const isBasmalaPrelude =
    audioTrack === "recitation" &&
    location.aya === 1 &&
    hasBasmalaAya(location.sura) &&
    !basmalaPlayed;
  const audioUrl = isBasmalaPrelude
    ? `/api/audio/1/1${reciter ? `?reciter=${encodeURIComponent(reciter)}` : ""}`
    : `/api/audio/${location.sura}/${location.aya}${reciter ? `?reciter=${encodeURIComponent(reciter)}` : ""}`;
  const audioFileName = isBasmalaPrelude
    ? `${location.sura}-0-${reciter}`
    : `${location.sura}-${location.aya}-${reciter}`;
  const translationAudioUrl = `/api/translation-audio/${location.sura}/${location.aya}?translation=${encodeURIComponent(translationId)}`;
  const translationAudioFileName = `${location.sura}-${location.aya}-${translationId}`;
  const currentAudioUrl =
    audioTrack === "translation" ? translationAudioUrl : audioUrl;
  const currentAudioFileName =
    audioTrack === "translation" ? translationAudioFileName : audioFileName;
  const isAudioMuted = audioVolume === 0;

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      const volumeControl = audioVolumeRef.current;
      if (volumeControl?.open && !volumeControl.contains(event.target)) {
        volumeControl.open = false;
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  useEffect(() => {
    const player = audioRef.current;
    if (!player) {
      return;
    }

    player.volume = audioVolume;
    player.muted = isAudioMuted;
    player.playbackRate = playbackRate;
  }, [currentAudioUrl, audioVolume, isAudioMuted, playbackRate]);

  useEffect(() => {
    setAudioProgress(0);
    setAudioDuration(0);
  }, [currentAudioUrl]);

  useEffect(() => {
    const player = audioRef.current;
    if (!isPlaying || !player || !player.paused) {
      return;
    }

    player.play().catch((playError) => {
      if (audioRef.current === player) {
        setIsPlaying(false);
        setError(`Audio could not be played: ${playError.message}`);
      }
    });
  }, [currentAudioUrl, isPlaying]);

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

  useEffect(() => {
    const syncLocation = () => {
      const nextLocation = readHash();
      const hash = `#${nextLocation.sura}:${nextLocation.aya}`;
      if (window.location.hash !== hash) {
        window.history.replaceState(null, "", hash);
      }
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
          setReciter(reciterList[0]?.id || "");
          setTranslationId(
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

  const advancePlayback = () => {
    const lastAya = currentSura?.ayaCount;
    setAudioTrack("recitation");
    if (!lastAya) {
      setIsPlaying(false);
      return;
    }
    if (location.aya < lastAya) {
      navigate(location.sura, location.aya + 1, { replace: true });
    } else if (location.sura < 114) {
      const nextSura = location.sura + 1;
      navigate(nextSura, 1, { replace: true });
    } else {
      setIsPlaying(false);
    }
  };

  const handleAudioEnded = () => {
    if (isBasmalaPrelude) {
      setBasmalaPlayed(true);
      return;
    }

    if (audioTrack === "translation") {
      advancePlayback();
      return;
    }

    const currentVerse = reader?.verses.find(
      (verse) => verse.sura === location.sura && verse.aya === location.aya,
    );
    if (playTranslation && currentVerse?.translation) {
      setAudioTrack("translation");
      return;
    }
    advancePlayback();
  };

  const handleAudioPause = (event) => {
    if (!event.currentTarget.ended) {
      setIsPlaying(false);
    }
  };

  const toggleAudioPlayback = () => {
    const player = audioRef.current;
    if (!player) {
      return;
    }

    if (player.paused) {
      setError("");
      setIsPlaying(true);
    } else {
      player.pause();
    }
  };

  const toggleAudioMute = () => {
    if (isAudioMuted) {
      setAudioVolume(previousAudioVolumeRef.current || 1);
    } else {
      previousAudioVolumeRef.current = audioVolume;
      setAudioVolume(0);
    }
  };

  const changeAudioVolume = (value) => {
    const volume = Number(value);
    if (volume > 0) {
      previousAudioVolumeRef.current = volume;
    }
    setAudioVolume(volume);
  };

  const changeJuz = (event) => {
    const juz = juzStarts.find(
      (item) => item.number === Number(event.target.value),
    );
    if (juz) {
      navigate(juz.startSura, juz.startAya);
    }
  };

  const changeHezbPortion = (event) => {
    const portion = hezbStarts.find(
      (item) => item.number === Number(event.target.value),
    );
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

  const selectMobilePanel = (panel) => {
    setMobilePanel(panel);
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

  const searchQuran = async (event) => {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchError("Enter a word or phrase to search.");
      return;
    }

    searchRequestRef.current?.abort();
    const controller = new AbortController();
    searchRequestRef.current = controller;
    setIsSearching(true);
    setSearchHasSubmitted(true);
    setSearchError("");
    try {
      const { results } = await requestJson(
        `/api/search?q=${encodeURIComponent(query)}&edition=${edition}&translation=${encodeURIComponent(translationId)}`,
        controller.signal,
      );
      if (searchRequestRef.current === controller) {
        setSearchResults(results);
      }
    } catch (requestError) {
      if (
        requestError.name !== "AbortError" &&
        searchRequestRef.current === controller
      ) {
        setSearchError(requestError.message);
      }
    } finally {
      if (searchRequestRef.current === controller) {
        searchRequestRef.current = null;
        setIsSearching(false);
      }
    }
  };

  const navigateOnKeyDown = (event, sura, aya) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      navigate(sura, aya);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <a
          className="brand"
          href="#1:1"
          aria-label="Almubin home"
          onClick={(event) => {
            event.preventDefault();
            navigate(1, 1);
          }}
        >
          <span className="brand-mark" aria-hidden="true"></span>
          <span>
            <strong>Al-Mubin</strong>
            <small>Recite & Listen to Quran ۞</small>
          </span>
        </a>
        <div className="topbar-meta">
          <span>
            <strong>۞ تِلْكَ ءَايَٰتُ ٱلْكِتَٰبِ ٱلْمُبِينِ ۞</strong>
            <small>۞ These are the verses of the clear Quran. ۞</small>
          </span>
        </div>
      </header>

      <header className="mobile-reader-header">
        <button
          className="mobile-reader-sura"
          type="button"
          onClick={() => openMobileNavigation("sura")}
        >
          <span>Sura</span>
          <strong dir="rtl">
            {currentSura?.arabicName || arabicNumber(location.sura)}
          </strong>
        </button>
        <div className="mobile-page-navigation" dir="ltr">
          <button
            type="button"
            onClick={() => changePage(1)}
            disabled={
              isPageNavigationLoading || reader?.page.number === 604
            }
            aria-label="Next page"
          >
            ◄
          </button>
          <button
            className="mobile-page-number"
            type="button"
            onClick={() => openMobileNavigation("page")}
            aria-label="Choose sura, aya, page, or juz"
          >
            {arabicNumber(reader?.page.number || 1)}
          </button>
          <button
            type="button"
            onClick={() => changePage(-1)}
            disabled={isPageNavigationLoading || reader?.page.number === 1}
            aria-label="Previous page"
          >
            ►
          </button>
        </div>
        <button
          className="mobile-reader-juz"
          type="button"
          onClick={() => openMobileNavigation("juz")}
        >
          <span>Juz</span>
          <strong>{arabicNumber(currentJuz || 1)}</strong>
        </button>
      </header>

      <main
        className={`workspace${
          mobilePanel ? ` mobile-view-${mobilePanel}` : ""
        }`}
      >
        <aside
          id="mobile-control-panel"
          className={`control-panel${
            mobilePanel ? ` mobile-panel-open mobile-panel-${mobilePanel}` : ""
          }`}
          aria-label="Reader controls"
        >
          <div className="control-navigation">
            <div className="panel-heading">
              <span className="eyebrow">READING POSITION</span>
              <span className="position-badge">
                {location.sura}:{location.aya}
              </span>
            </div>

            <div
              className="mobile-navigation-tabs"
              aria-label="Navigation type"
            >
              {[
                ["sura", "Sura"],
                ["aya", "Aya"],
                ["page", "Page"],
                ["juz", "Juz"],
              ].map(([mode, label]) => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={mobileNavigationMode === mode}
                  onClick={() => {
                    setMobileNavigationMode(mode);
                    setMobilePageError("");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              className="mobile-navigation-controls"
              data-navigation-mode={mobileNavigationMode}
            >
              <div className="location-form" data-navigation-mode="juz">
                <label className="field-label" htmlFor="juz-select">
                  Juz
                </label>
                <select
                  id="juz-select"
                  value={currentJuz}
                  onChange={(event) => {
                    changeJuz(event);
                    setMobilePanel(null);
                  }}
                >
                  {juzStarts.map((juz) => (
                    <option key={juz.number} value={juz.number}>
                      Juz {juz.number}
                    </option>
                  ))}
                </select>
              </div>

              <div className="location-form" data-navigation-mode="juz">
                <label className="field-label" htmlFor="hezb-select">
                  Hezb
                </label>
                <select
                  id="hezb-select"
                  value={currentHezbPortion}
                  onChange={(event) => {
                    changeHezbPortion(event);
                    setMobilePanel(null);
                  }}
                >
                  {hezbStarts.map((portion) => (
                    <option key={portion.number} value={portion.number}>
                      {HEZB_PORTION_LABELS[portion.quarter].replaceAll(
                        "{{hezb}}",
                        portion.hizb,
                      )}
                    </option>
                  ))}
                </select>
              </div>

              <div className="location-form" data-navigation-mode="sura">
                <label className="field-label" htmlFor="sura-select">
                  Sura
                </label>
                <SearchableSuraSelect
                  suras={suras}
                  selectedSura={currentSura}
                  onChange={(sura) => {
                    navigate(sura, 1);
                    setMobilePanel(null);
                  }}
                />
              </div>

              <form
                className="location-form"
                data-navigation-mode="aya"
                key={`${location.sura}:${location.aya}`}
                onSubmit={submitLocation}
              >
                <label className="field-label" htmlFor="sura-input">
                  Go to aya
                </label>
                <div className="location-fields">
                  <input
                    id="sura-input"
                    name="sura"
                    type="number"
                    min="1"
                    max="114"
                    defaultValue={location.sura}
                    aria-label="Sura number"
                  />
                  <span>:</span>
                  <input
                    name="aya"
                    type="number"
                    min="1"
                    max={currentSura?.ayaCount}
                    defaultValue={location.aya}
                    aria-label="Aya number"
                  />
                  <button className="go-button" type="submit">
                    Go
                  </button>
                </div>
              </form>

              <form
                className="location-form mobile-page-form"
                data-navigation-mode="page"
                onSubmit={submitMobilePage}
              >
                <label className="field-label" htmlFor="mobile-page-input">
                  Page
                </label>
                <div className="location-fields">
                  <input
                    id="mobile-page-input"
                    type="text"
                    inputMode="numeric"
                    value={pageInput}
                    onChange={(event) => {
                      setPageInput(event.target.value);
                      setMobilePageError("");
                    }}
                    aria-label="Page number"
                  />
                  <button className="go-button" type="submit">
                    Go
                  </button>
                </div>
                {mobilePageError && (
                  <div className="navigation-error" role="alert">
                    {mobilePageError}
                  </div>
                )}
              </form>
            </div>
          </div>

          <div className="control-settings">
            <div className="control-divider" />
            <span className="eyebrow">TEXT & DISPLAY</span>
            <label className="field-label" htmlFor="edition-select">
              Arabic text
            </label>
            <select
              id="edition-select"
              value={edition}
              onChange={(event) => setEdition(event.target.value)}
            >
              {EDITIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <label className="check-row">
              <input
                type="checkbox"
                checked={showSigns}
                onChange={(event) => setShowSigns(event.target.checked)}
              />
              <span>Show recitation signs</span>
            </label>

            <label className="field-label" htmlFor="translation-select">
              Translation
            </label>
            <select
              id="translation-select"
              value={translationId}
              onChange={(event) => {
                setTranslationId(event.target.value);
                setIsPlaying(false);
                setAudioTrack("recitation");
                setPlayTranslation(false);
              }}
            >
              {availableTranslations.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                  className={item.popular ? "popular-translation" : undefined}
                >
                  {item.languageName}: {item.name} {item.hasAudio ? "♫" : ""}
                </option>
              ))}
            </select>
            <fieldset className="translation-display-group">
              <legend className="field-label">Translation display</legend>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="none"
                  checked={translationDisplay === "none"}
                  onChange={() => setTranslationDisplay("none")}
                />
                <span>Hide translation</span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="fixed"
                  checked={showFixedTranslation}
                  onChange={() => setTranslationDisplay("fixed")}
                />
                <span>Fixed translation box</span>
              </label>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="inline"
                  checked={showTranslation}
                  onChange={() => setTranslationDisplay("inline")}
                />
                <span>
                  Show inline translation: (
                  {selectedTranslation?.languageName || "—"})
                </span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="hover"
                  checked={showTranslationOnHover}
                  onChange={() => setTranslationDisplay("hover")}
                />
                <span>Show translation on verse hover</span>
              </label>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="end"
                  checked={showTranslationAtEnd}
                  onChange={() => setTranslationDisplay("end")}
                />
                <span>Show translation at end of page</span>
              </label>
            </fieldset>

            <div className="font-size-control">
              <span className="field-label">Text size</span>
              <div>
                <button
                  type="button"
                  aria-label="Decrease text size"
                  onClick={() =>
                    setFontScale((size) => Math.max(0.8, size - 0.1))
                  }
                >
                  −
                </button>
                <span>{Math.round(fontScale * 100)}%</span>
                <button
                  type="button"
                  aria-label="Increase text size"
                  onClick={() =>
                    setFontScale((size) => Math.min(1.5, size + 0.1))
                  }
                >
                  +
                </button>
              </div>
            </div>

            <div className="control-divider" />
            <span className="eyebrow">RECITATION</span>
            <label className="field-label" htmlFor="reciter-select">
              Reciter
            </label>
            <select
              id="reciter-select"
              value={reciter}
              onChange={(event) => setReciter(event.target.value)}
            >
              {reciters.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <label className="check-row translation-audio-toggle">
              <input
                type="checkbox"
                checked={playTranslation}
                disabled={!selectedTranslation?.hasAudio}
                onChange={(event) => {
                  const enabled = event.target.checked;
                  setPlayTranslation(enabled);
                  if (!enabled && audioTrack === "translation") {
                    setAudioTrack("recitation");
                  }
                }}
              />
              <span>
                Play {selectedTranslation?.languageName || "translation"} audio
                after each aya
              </span>
            </label>
            <div className="audio-player">
              <button
                className="audio-control-button"
                type="button"
                aria-label={isPlaying ? "Pause audio" : "Play audio"}
                title={isPlaying ? "Pause" : "Play"}
                onClick={toggleAudioPlayback}
              >
                {isPlaying ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 5h4v14H6zm8 0h4v14h-4z" fill="currentColor" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 4v16l13-8z" fill="currentColor" />
                  </svg>
                )}
              </button>
              <input
                className="audio-progress"
                type="range"
                min="0"
                max={audioDuration || 0}
                step="0.1"
                value={Math.min(audioProgress, audioDuration)}
                aria-label="Audio progress"
                disabled={!audioDuration}
                style={{
                  "--audio-progress": `${
                    audioDuration ? (audioProgress / audioDuration) * 100 : 0
                  }%`,
                }}
                onChange={(event) => {
                  const player = audioRef.current;
                  if (player) {
                    player.currentTime = Number(event.target.value);
                    setAudioProgress(player.currentTime);
                  }
                }}
              />
              <details className="audio-volume" ref={audioVolumeRef}>
                <summary
                  className="audio-control-button audio-mute-button"
                  aria-label={`Volume controls, ${
                    isAudioMuted
                      ? "muted"
                      : `${Math.round(audioVolume * 100)} percent`
                  }`}
                  title="Volume"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor" />
                    {isAudioMuted ? (
                      <path
                        d="m16 9 5 6m0-6-5 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                    ) : (
                      <path
                        d="M15 9a5 5 0 0 1 0 6m2-9a9 9 0 0 1 0 12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                    )}
                  </svg>
                </summary>
                <div className="audio-volume-popover">
                  <div className="audio-slider-heading">
                    <div className="audio-volume-label">
                      <span>Volume</span>
                      <output>{Math.round(audioVolume * 100)}%</output>
                    </div>
                    <button
                      className="audio-slider-reset"
                      type="button"
                      aria-label="Reset volume to 100 percent"
                      onClick={() => changeAudioVolume(1)}
                    >
                      Reset
                    </button>
                  </div>
                  <input
                    className="audio-volume-slider"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={audioVolume}
                    aria-label="Volume"
                    onChange={(event) => changeAudioVolume(event.target.value)}
                  />
                </div>
              </details>
              <AudioSpeedControl
                className="audio-speed-control-inline"
                playbackRate={playbackRate}
                onPlaybackRateChange={setPlaybackRate}
              />
              <a
                className="audio-control-button audio-download"
                href={currentAudioUrl}
                download={currentAudioFileName}
                aria-label="Download audio"
                title="Download audio"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </a>
              <details className="audio-overflow">
                <summary
                  className="audio-control-button"
                  aria-label="More audio options"
                  title="More audio options"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="5" r="1.7" fill="currentColor" />
                    <circle cx="12" cy="12" r="1.7" fill="currentColor" />
                    <circle cx="12" cy="19" r="1.7" fill="currentColor" />
                  </svg>
                </summary>
                <div className="audio-overflow-menu">
                  <AudioSpeedControl
                    className="audio-speed-control-overflow"
                    playbackRate={playbackRate}
                    onPlaybackRateChange={setPlaybackRate}
                  />
                  <a
                    href={currentAudioUrl}
                    download={currentAudioFileName}
                    className="audio-overflow-download"
                  >
                    Download audio
                  </a>
                  <button
                    className="audio-overflow-mute"
                    type="button"
                    aria-pressed={isAudioMuted}
                    onClick={toggleAudioMute}
                  >
                    {isAudioMuted ? "Unmute audio" : "Mute audio"}
                  </button>
                </div>
              </details>
              <audio
                className="audio-element"
                key={currentAudioUrl}
                ref={audioRef}
                preload="none"
                src={currentAudioUrl}
                onPlay={() => setIsPlaying(true)}
                onLoadedMetadata={(event) => {
                  const duration = event.currentTarget.duration;
                  setAudioDuration(Number.isFinite(duration) ? duration : 0);
                }}
                onTimeUpdate={(event) => {
                  setAudioProgress(event.currentTarget.currentTime);
                }}
                onDurationChange={(event) => {
                  const duration = event.currentTarget.duration;
                  setAudioDuration(Number.isFinite(duration) ? duration : 0);
                }}
                onPause={handleAudioPause}
                onEnded={handleAudioEnded}
                onError={() => {
                  setIsPlaying(false);
                  setError(
                    audioTrack === "translation"
                      ? "Translation audio is not available for this aya."
                      : "This aya audio file is not available in the selected local recitation.",
                  );
                }}
              >
                Your browser does not support audio playback.
              </audio>
            </div>
            {error && (
              <>
                <div className="control-divider" />
                <div className="error-banner" role="alert">
                  {error}
                </div>
              </>
            )}
          </div>

          <div className="control-search">
              <form
                className="mobile-search-form"
                role="search"
                onSubmit={searchQuran}
              >
                <label className="field-label" htmlFor="mobile-search-input">
                  Search Quran and selected translation
                </label>
                <div className="location-fields">
                  <input
                    id="mobile-search-input"
                    type="search"
                    value={searchQuery}
                    onChange={(event) => {
                      searchRequestRef.current?.abort();
                      setSearchQuery(event.target.value);
                      setSearchResults([]);
                      setSearchHasSubmitted(false);
                      setSearchError("");
                    }}
                    placeholder="Search a word or phrase"
                  />
                  <button
                    className="go-button"
                    type="submit"
                    disabled={isSearching}
                  >
                    {isSearching ? "…" : "Search"}
                  </button>
                </div>
              </form>
              {searchError && (
                <div className="error-banner" role="alert">
                  {searchError}
                </div>
              )}
              {isSearching && (
                <p className="mobile-search-status" role="status">
                  Searching…
                </p>
              )}
              {searchHasSubmitted && !isSearching && !searchError && (
                <p className="mobile-search-status" role="status">
                  {searchResults.length
                    ? `${searchResults.length} results (maximum 50)`
                    : "No results found."}
                </p>
              )}
              <div className="mobile-search-results">
                {searchResults.map((result) => {
                  const resultSura = suras.find(
                    (item) => item.number === result.sura,
                  );
                  return (
                    <button
                      className="mobile-search-result"
                      type="button"
                      key={`${result.sura}:${result.aya}`}
                      onClick={() => {
                        navigate(result.sura, result.aya);
                        setMobilePanel(null);
                      }}
                    >
                      <span className="mobile-search-result-location">
                        {resultSura?.arabicName || arabicNumber(result.sura)}
                        {" · "}
                        {result.sura}:{result.aya}
                        {" · Page "}
                        {result.page}
                      </span>
                      <span
                        className="mobile-search-result-arabic"
                        lang="ar"
                        dir="rtl"
                      >
                        {result.text}
                      </span>
                      {result.translation && (
                        <span
                          className="mobile-search-result-translation"
                          lang={selectedTranslation?.languageCode || "fa"}
                          dir={selectedTranslation?.direction || "rtl"}
                        >
                          {result.translation}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
          </div>
        </aside>

        <section
          className="reader-column"
          aria-label="Quran text"
          ref={readerColumnRef}
        >
          {loading && (
            <div className="loading-state">Loading local Quran text…</div>
          )}
          {!loading && reader && (
            <div
              className={`quran-page${
                mobileReaderView === "translation" ? " translation-only" : ""
              }`}
            >
              <div className="quran-page-header">
                <div className="quran-page-header-margin" aria-hidden="true" />
                <div className="quran-page-header-content">
                  <div className="quran-sura-name" dir="rtl">
                    <strong>
                      {currentSura
                        ? `سورة ${currentSura.arabicName}`
                        : `سورة ${arabicNumber(location.sura)}`}
                      {currentSura?.revelationType &&
                        ` (${currentSura.revelationType == "Meccan" ? "مكية" : "مدنية"}`}
                      )
                    </strong>
                  </div>
                  <div className="quran-page-navigation" dir="ltr">
                    <button
                      type="button"
                      onClick={() => changePage(1)}
                      disabled={
                        isPageNavigationLoading || reader.page.number === 604
                      }
                      aria-label="Next page"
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
                        onBlur={() => {
                          setIsPageInputFocused(false);
                          const normalizedPageInput =
                            normalizeArabicDigits(pageInput);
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
                        }}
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
                    >
                      ►
                    </button>
                  </div>
                  <div className="quran-juz-name" dir="rtl">
                    <strong>
                      جزء {arabicNumberName(reader.current.juz)}
                      &nbsp;({arabicNumber(reader.current.juz)})
                    </strong>
                  </div>
                </div>
                <div className="quran-page-header-margin" aria-hidden="true" />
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
                    <QuranLines
                      verses={reader.verses}
                      suras={suras}
                      translation={selectedTranslation}
                      showTranslation={
                        showTranslation || mobileReaderView === "translation"
                      }
                      showTranslationOnHover={
                        showTranslationOnHover &&
                        mobileReaderView !== "translation"
                      }
                      showTranslationAtEnd={
                        showTranslationAtEnd &&
                        mobileReaderView !== "translation"
                      }
                      showSigns={showSigns}
                      juzStarts={juzStarts}
                      fontScale={fontScale}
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
                  >
                    ►
                  </button>
                </div>
                <div aria-hidden="true" />
              </div>
            </div>
          )}
          {showFixedTranslation && (
            <FixedTranslationBox
              containerRef={readerColumnRef}
              location={location}
              translation={selectedTranslation}
              verse={fixedTranslationVerse}
              onClose={() => setTranslationDisplay("none")}
            />
          )}
        </section>
      </main>
      <footer className="reader-footer">
        Copyright © Almubin.app{" "}
        {new Date().getFullYear() === 2026
          ? "2026"
          : `2026–${new Date().getFullYear()}`}
      </footer>
      <nav className="mobile-bottom-nav" aria-label="Reader navigation">
        <button
          type="button"
          className={activeMobilePage === "quran" ? "active" : ""}
          aria-pressed={activeMobilePage === "quran"}
          onClick={() => {
            setMobileReaderView("quran");
            setMobilePanel(null);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22.5zm0 0V21m4-14h8m-8 4h8"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
          </svg>
          <span>Quran</span>
        </button>
        <button
          type="button"
          className={activeMobilePage === "translation" ? "active" : ""}
          aria-pressed={activeMobilePage === "translation"}
          onClick={() => {
            setMobileReaderView("translation");
            setMobilePanel(null);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v14H8l-4 4zM8 8h8m-8 4h6"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
          </svg>
          <span>Translation</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-play${isPlaying ? " active" : ""}`}
          aria-label={isPlaying ? "Pause recitation" : "Play recitation"}
          title={isPlaying ? "Pause" : "Play"}
          aria-pressed={isPlaying}
          onClick={() => {
            setMobilePanel(null);
            toggleAudioPlayback();
          }}
        >
          {isPlaying ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 5h4v14H7zm6 0h4v14h-4z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5v14l11-7z" fill="currentColor" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className={activeMobilePage === "search" ? "active" : ""}
          aria-expanded={mobilePanel === "search"}
          aria-controls="mobile-control-panel"
          onClick={() => selectMobilePanel("search")}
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
          <span>Search</span>
        </button>
        <button
          type="button"
          className={activeMobilePage === "settings" ? "active" : ""}
          aria-expanded={mobilePanel === "settings"}
          aria-controls="mobile-control-panel"
          onClick={() => selectMobilePanel("settings")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 6h16M4 12h16M4 18h16"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.8"
            />
          </svg>
          <span>Settings</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
