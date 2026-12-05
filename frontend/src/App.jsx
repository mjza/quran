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
import { findSearchTextMatches } from "./searchText.js";
import { COUNTRY_FLAG_ASSETS } from "./flagAssets.js";
import {
  getLanguageFlagCode,
  getLanguageLabel,
  hasUiTranslation,
  isRtlLanguage,
  TRANSLATION_LANGUAGES,
  translateUi,
} from "./i18n.js";

const EDITIONS = [
  ["quran_text_uthmani", "Uthmani Diacritics"],
  ["quran_text_uthmani_min", "Uthmani (Reduced diacritics)"],
  ["quran_text_simple", "Simple Diacritics"],
  ["quran_text_simple_clean", "Simple (No diacritics)"],
  ["quran_text_simple_min", "Simple (Reduced diacritics)"],
  ["quran_text_simple_plain", "Simple (Full diacritics)"],
];
const READER_PREFERENCES_KEY = "al-mubin-reader-preferences";
const TRANSLATION_DISPLAY_OPTIONS = [
  "none",
  "inline",
  "hover",
  "fixed",
  "end",
  "page",
];
const HEZB_PORTION_FRACTIONS = ["", "\u00BC", "\u00BD", "\u00BE"];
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
  t,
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
        aria-label={`${t("Playback speed")}, ${rateLabel}`}
        title={t("Playback speed")}
      >
        {rateLabel}
      </summary>
      <div className="audio-volume-popover audio-speed-popover">
        <div className="audio-slider-heading">
          <div className="audio-volume-label">
            <span>{t("Speed")}</span>
            <output>{rateLabel}</output>
          </div>
          <button
            className="audio-slider-reset"
            type="button"
            aria-label={t("Reset playback speed to 1.00×")}
            onClick={() => onPlaybackRateChange(1)}
          >
            {t("Reset")}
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
            aria-label={t("Playback speed")}
            aria-valuemin="0.25"
            aria-valuemax="2"
            aria-valuenow={playbackRate}
            aria-valuetext={`${rateLabel} ${t("speed")}`}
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

function Dropdown({
  id,
  value,
  options,
  onChange,
  label,
  searchPlaceholder,
  emptyMessage,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchRef = useRef(null);
  const optionRefs = useRef([]);
  const selectedOption = options.find((option) => option.value === value);
  const filteredOptions = options.filter((option) =>
    option.searchText
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  const listboxId = `${id}-listbox`;

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPosition(null);
      return;
    }

    const updateMenuPosition = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) {
        return;
      }

      const triggerRect = trigger.getBoundingClientRect();
      const menuHeight = menu.getBoundingClientRect().height;
      const spaceBelow = Math.max(
        0,
        window.innerHeight - triggerRect.bottom - 12,
      );
      const spaceAbove = Math.max(0, triggerRect.top - 12);
      const opensAbove = spaceBelow < menuHeight && spaceAbove > spaceBelow;

      setMenuPosition({
        left: triggerRect.left,
        width: triggerRect.width,
        top: opensAbove ? "auto" : triggerRect.bottom + 4,
        bottom: opensAbove ? window.innerHeight - triggerRect.top + 4 : "auto",
        maxHeight: opensAbove ? spaceAbove : spaceBelow,
      });
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const closeOnOutsideClick = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    searchRef.current?.focus({ preventScroll: true });
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [isOpen]);

  const closeMenu = () => {
    setIsOpen(false);
    setQuery("");
    triggerRef.current?.focus();
  };

  const selectOption = (option) => {
    if (!option || option.disabled) {
      return;
    }
    onChange(option.value);
    closeMenu();
  };

  const focusOption = (index) => {
    if (!filteredOptions.length) {
      return;
    }
    const direction = index >= activeIndex ? 1 : -1;
    let nextIndex = Math.max(0, Math.min(index, filteredOptions.length - 1));
    while (filteredOptions[nextIndex]?.disabled) {
      nextIndex += direction;
      if (nextIndex < 0 || nextIndex >= filteredOptions.length) {
        return;
      }
    }
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const selectedIndex = filteredOptions.findIndex(
        (option) => option.value === value,
      );
      setActiveIndex(Math.max(0, selectedIndex));
      setIsOpen(true);
    }
  };

  return (
    <div
      className="dropdown"
      ref={containerRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false);
          setQuery("");
        }
      }}
    >
      <button
        className="dropdown-trigger"
        id={id}
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={handleTriggerKeyDown}
      >
        {selectedOption?.flagCode &&
          COUNTRY_FLAG_ASSETS[selectedOption.flagCode] && (
            <img
              className="flag-select-flag"
              src={COUNTRY_FLAG_ASSETS[selectedOption.flagCode]}
              alt=""
            />
          )}
        <span className="dropdown-value">{selectedOption?.label || value}</span>
        {selectedOption?.suffix && (
          <span className="dropdown-suffix" aria-hidden="true">
            {selectedOption.suffix}
          </span>
        )}
        <svg
          className="dropdown-chevron"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path
            d="m3.5 5.5 4.5 5 4.5-5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      </button>
      {isOpen && (
        <div className="dropdown-menu" ref={menuRef} style={menuPosition}>
          <input
            className="dropdown-search"
            ref={searchRef}
            type="search"
            value={query}
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                closeMenu();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                focusOption(0);
              } else if (event.key === "Enter" && filteredOptions.length) {
                event.preventDefault();
                selectOption(
                  filteredOptions.find((option) => !option.disabled),
                );
              }
            }}
          />
          <div
            className="dropdown-options"
            id={listboxId}
            role="listbox"
            aria-label={label}
          >
            {filteredOptions.length ? (
              filteredOptions.map((option, index) => (
                <button
                  className={`dropdown-option${
                    option.value === value ? " selected" : ""
                  }${option.popular ? " popular-translation" : ""}`}
                  key={option.value}
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  type="button"
                  disabled={option.disabled}
                  role="option"
                  aria-selected={option.value === value}
                  tabIndex={index === activeIndex ? 0 : -1}
                  onClick={() => selectOption(option)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      focusOption(index + 1);
                    } else if (event.key === "ArrowUp") {
                      event.preventDefault();
                      if (index === 0) {
                        searchRef.current?.focus();
                      } else {
                        focusOption(index - 1);
                      }
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      closeMenu();
                    }
                  }}
                >
                  {option.flagCode && COUNTRY_FLAG_ASSETS[option.flagCode] && (
                    <img
                      className="flag-select-flag"
                      src={COUNTRY_FLAG_ASSETS[option.flagCode]}
                      alt=""
                    />
                  )}
                  <span className="dropdown-option-label">{option.label}</span>
                  {option.suffix && (
                    <span className="dropdown-suffix" aria-hidden="true">
                      {option.suffix}
                    </span>
                  )}
                </button>
              ))
            ) : (
              <div className="dropdown-empty" role="status">
                {emptyMessage}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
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

function renderHighlightedSearchText(text, query) {
  const matches = findSearchTextMatches(text, query);
  if (!matches.length) {
    return text;
  }

  const parts = [];
  let cursor = 0;
  matches.forEach((match, index) => {
    if (match.start > cursor) {
      parts.push(text.slice(cursor, match.start));
    }
    parts.push(
      <mark className="search-match" key={`search-match-${index}`}>
        {text.slice(match.start, match.end)}
      </mark>,
    );
    cursor = match.end;
  });
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}

function formatTranslationAyaNumber(value, direction) {
  if (direction === "ltr") {
    return `\u200e﴾${value}﴿\u200f`;
  }
  return formatAyaNumber(value);
}

function readSavedPreferences() {
  const defaults = {
    location: { sura: 1, aya: 1 },
    edition: EDITIONS[0][0],
    reciter: "",
    translationId: "fa.fooladvand",
    translationDisplay: "none",
    isDarkMode: false,
    uiLanguage: "en",
    showSigns: true,
    playTranslation: false,
    fontScale: 1,
    audioVolume: 1,
    playbackRate: 1,
  };

  try {
    const saved = JSON.parse(
      window.localStorage.getItem(READER_PREFERENCES_KEY) || "{}",
    );
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
      return defaults;
    }

    return {
      location:
        Number.isInteger(saved.location?.sura) &&
        saved.location.sura >= 1 &&
        saved.location.sura <= 114 &&
        Number.isInteger(saved.location?.aya) &&
        saved.location.aya >= 1
          ? saved.location
          : defaults.location,
      edition: EDITIONS.some(([value]) => value === saved.edition)
        ? saved.edition
        : defaults.edition,
      reciter:
        typeof saved.reciter === "string" ? saved.reciter : defaults.reciter,
      translationId:
        typeof saved.translationId === "string"
          ? saved.translationId
          : defaults.translationId,
      translationDisplay: TRANSLATION_DISPLAY_OPTIONS.includes(
        saved.translationDisplay,
      )
        ? saved.translationDisplay
        : defaults.translationDisplay,
      isDarkMode:
        typeof saved.isDarkMode === "boolean"
          ? saved.isDarkMode
          : defaults.isDarkMode,
      uiLanguage:
        typeof saved.uiLanguage === "string" &&
        hasUiTranslation(saved.uiLanguage)
          ? saved.uiLanguage
          : defaults.uiLanguage,
      showSigns:
        typeof saved.showSigns === "boolean"
          ? saved.showSigns
          : defaults.showSigns,
      playTranslation:
        typeof saved.playTranslation === "boolean"
          ? saved.playTranslation
          : defaults.playTranslation,
      fontScale:
        typeof saved.fontScale === "number" &&
        saved.fontScale >= 0.8 &&
        saved.fontScale <= 1.5
          ? saved.fontScale
          : defaults.fontScale,
      audioVolume:
        typeof saved.audioVolume === "number" &&
        saved.audioVolume >= 0 &&
        saved.audioVolume <= 1
          ? saved.audioVolume
          : defaults.audioVolume,
      playbackRate:
        typeof saved.playbackRate === "number" &&
        saved.playbackRate >= 0.25 &&
        saved.playbackRate <= 2
          ? saved.playbackRate
          : defaults.playbackRate,
    };
  } catch (error) {
    console.error("Could not read saved reader preferences.", error);
    return defaults;
  }
}

function readHash(fallbackLocation = { sura: 1, aya: 1 }) {
  const match = window.location.hash.match(/^#?(\d+):(\d+)$/);
  if (!match) {
    return window.location.hash ? { sura: 1, aya: 1 } : fallbackLocation;
  }
  const aya = Number(match[2]);
  return { sura: Number(match[1]), aya: aya === 0 ? 1 : aya };
}

function readUiLanguage(fallbackLanguage = "en") {
  const match = window.location.pathname.match(/^\/([a-z]{2,3})(?:\/|$)/i);
  const language = match?.[1].toLowerCase();
  return hasUiTranslation(language) ? language : fallbackLanguage;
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

function TranslationPage({ verses, translation, playingTranslation }) {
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
      line.kind === "arabic" && lineMaps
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

const SEARCH_PAGE_SIZE = 20;
const NUMBERING_SYSTEMS = {
  ar: "arab",
  fa: "arabext",
  ku: "arabext",
  pa: "arabext",
  ps: "arabext",
  sd: "arabext",
  tg: "arabext",
  ur: "arabext",
};

function App() {
  const [savedPreferences] = useState(readSavedPreferences);
  const [uiLanguage, setUiLanguage] = useState(() =>
    readUiLanguage(savedPreferences.uiLanguage),
  );
  const t = (text) => translateUi(uiLanguage, text);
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
  const [reader, setReader] = useState(null);
  const [suras, setSuras] = useState([]);
  const [juzStarts, setJuzStarts] = useState([]);
  const [hezbStarts, setHezbStarts] = useState([]);
  const [reciters, setReciters] = useState([]);
  const [translations, setTranslations] = useState([]);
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
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchTotalResults, setSearchTotalResults] = useState(0);
  const [searchTotalAyas, setSearchTotalAyas] = useState(0);
  const [searchPage, setSearchPage] = useState(1);
  const [isSearching, setIsSearching] = useState(false);
  const [searchHasSubmitted, setSearchHasSubmitted] = useState(false);
  const searchHasSubmittedRef = useRef(searchHasSubmitted);
  searchHasSubmittedRef.current = searchHasSubmitted;
  const [searchError, setSearchError] = useState("");
  const showTranslation = translationDisplay === "inline";
  const showTranslationOnHover = translationDisplay === "hover";
  const showTranslationAtEnd = translationDisplay === "end";
  const showFixedTranslation = translationDisplay === "fixed";
  const showTranslationOnEntirePage = translationDisplay === "page";
  const [showSigns, setShowSigns] = useState(savedPreferences.showSigns);
  const [playTranslation, setPlayTranslation] = useState(
    savedPreferences.playTranslation,
  );
  const [fontScale, setFontScale] = useState(savedPreferences.fontScale);
  const [pageInput, setPageInput] = useState("1");
  const [isPageInputFocused, setIsPageInputFocused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isPageNavigationLoading, setIsPageNavigationLoading] = useState(false);
  const [error, setError] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(savedPreferences.audioVolume);
  const [playbackRate, setPlaybackRate] = useState(
    savedPreferences.playbackRate,
  );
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
          playTranslation,
          fontScale,
          audioVolume,
          playbackRate,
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
    playTranslation,
    fontScale,
    audioVolume,
    playbackRate,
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

  const performSearch = async (query, pageNumber) => {
    const normalizedQuery = query.trim();
    setSearchHasSubmitted(true);
    if (!normalizedQuery) {
      searchRequestRef.current?.abort();
      searchRequestRef.current = null;
      setIsSearching(false);
      setSearchResults([]);
      setSearchTotalResults(0);
      setSearchTotalAyas(0);
      setSearchPage(1);
      setSearchError("Enter a word or phrase to search.");
      return;
    }

    searchRequestRef.current?.abort();
    const controller = new AbortController();
    searchRequestRef.current = controller;
    setIsSearching(true);
    setSearchPage(pageNumber);
    setSearchError("");
    const pageSize = SEARCH_PAGE_SIZE;
    try {
      const response = await requestJson(
        `/api/search?q=${encodeURIComponent(normalizedQuery)}&edition=${edition}&translation=${encodeURIComponent(translationId)}&page=${pageNumber}&pageSize=${pageSize}`,
        controller.signal,
      );
      if (searchRequestRef.current === controller) {
        setSearchResults(response.results);
        setSearchTotalResults(response.totalResults ?? response.results.length);
        setSearchTotalAyas(
          response.totalAyas ??
            new Set(
              response.results.map((result) => `${result.sura}:${result.aya}`),
            ).size,
        );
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

  const searchQuran = (event) => {
    event.preventDefault();
    void performSearch(searchQuery, 1);
  };

  const searchPageCount = Math.max(
    1,
    Math.ceil(searchTotalResults / SEARCH_PAGE_SIZE),
  );
  const changeSearchPage = (pageNumber) => {
    if (pageNumber >= 1 && pageNumber <= searchPageCount) {
      void performSearch(searchQuery, pageNumber);
    }
  };

  const updateSearchQuery = (query) => {
    searchRequestRef.current?.abort();
    searchRequestRef.current = null;
    setSearchQuery(query);
    setSearchResults([]);
    setSearchTotalResults(0);
    setSearchTotalAyas(0);
    setSearchPage(1);
    setSearchHasSubmitted(false);
    setSearchError("");
    setIsSearching(false);
  };

  const navigateOnKeyDown = (event, sura, aya) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      navigate(sura, aya);
    }
  };

  return (
    <div
      className="app-shell"
      data-theme={isDarkMode ? "dark" : "light"}
      lang={uiLanguage}
    >
      <header
        className="topbar"
        dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
      >
        <a
          className="brand"
          href="#1:1"
          aria-label={t("Almubin home")}
          onClick={(event) => {
            event.preventDefault();
            navigate(1, 1);
          }}
        >
          <span className="brand-mark" aria-hidden="true"></span>
          <span>
            <strong>Al-Mubin</strong>
            <small>{t("Recite & Listen to Quran")} ۞</small>
          </span>
        </a>
        <div className="topbar-meta">
          <span>
            <strong>۞ تِلْكَ ءَايَٰتُ ٱلْكِتَٰبِ ٱلْمُبِينِ ۞</strong>
            <small>۞ {t("These are the verses of the clear Quran.")} ۞</small>
          </span>
        </div>
      </header>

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

      <main
        className={`workspace${
          isRtlLanguage(uiLanguage) ? " workspace-rtl" : ""
        }${mobilePanel ? ` mobile-view-${mobilePanel}` : ""}`}
      >
        <aside
          id="mobile-control-panel"
          className={`control-panel${
            mobilePanel ? ` mobile-panel-open mobile-panel-${mobilePanel}` : ""
          }`}
          aria-label={t("Reader controls")}
          dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
        >
          <form
            className="desktop-search-form"
            role="search"
            onSubmit={searchQuran}
          >
            <label className="field-label" htmlFor="desktop-search-input">
              {t("Search Quran and selected translation")}
            </label>
            <div className="location-fields desktop-search-fields">
              <input
                id="desktop-search-input"
                type="search"
                value={searchQuery}
                onChange={(event) => updateSearchQuery(event.target.value)}
                placeholder={t("Search a word or phrase")}
              />
              <button
                className="go-button desktop-search-button"
                type="submit"
                disabled={isSearching}
                aria-label={t("Search")}
                title={t("Search")}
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
              </button>
            </div>
          </form>
          <button
            className="desktop-search-back"
            type="button"
            disabled={!searchHasSubmitted}
            onClick={() => {
              setSearchHasSubmitted(false);
              setSearchError("");
            }}
          >
            {"<"} {t("Back to Quran Page")}
          </button>
          <div className="control-divider desktop-search-divider" />
          <div className="control-navigation">
            <div className="panel-heading">
              <span className="eyebrow">{t("READING POSITION")}</span>
              <span className="position-badge">
                {location.sura}:{location.aya}
              </span>
            </div>

            <div
              className="mobile-navigation-tabs"
              aria-label={t("Navigation type")}
            >
              {[
                ["sura", t("Sura")],
                ["aya", t("Aya")],
                ["page", t("Page")],
                ["juz", t("Juz")],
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
                  {t("Juz")}
                </label>
                <Dropdown
                  id="juz-select"
                  value={String(currentJuz)}
                  label={t("Juz")}
                  searchPlaceholder={t("Search")}
                  emptyMessage={t("No results found.")}
                  options={juzStarts.map((juz) => ({
                    value: String(juz.number),
                    label: `${t("Juz")} ${numberFormatter.format(juz.number)}`,
                    searchText: `${t("Juz")} ${numberFormatter.format(juz.number)} ${juz.number}`,
                  }))}
                  onChange={(value) => {
                    changeJuz(value);
                    setMobilePanel(null);
                  }}
                />
              </div>

              <div className="location-form" data-navigation-mode="juz">
                <label className="field-label" htmlFor="hezb-select">
                  {t("Hezb")}
                </label>
                <Dropdown
                  id="hezb-select"
                  value={String(currentHezbPortion)}
                  label={t("Hezb")}
                  searchPlaceholder={t("Search")}
                  emptyMessage={t("No results found.")}
                  options={hezbStarts.map((portion) => {
                    const hezbLabel = `${t("Hezb")} ${numberFormatter.format(portion.hizb)}`;
                    const fraction = HEZB_PORTION_FRACTIONS[portion.quarter];
                    const label =
                      fraction && isRtlLanguage(uiLanguage)
                        ? `${fraction} ${hezbLabel}`
                        : `${hezbLabel}${fraction ? ` ${fraction}` : ""}`;
                    return {
                      value: String(portion.number),
                      label,
                      searchText: `${label} ${portion.number}`,
                    };
                  })}
                  onChange={(value) => {
                    changeHezbPortion(value);
                    setMobilePanel(null);
                  }}
                />
              </div>

              <div className="location-form" data-navigation-mode="sura">
                <label className="field-label" htmlFor="sura-select">
                  {t("Sura")}
                </label>
                <Dropdown
                  id="sura-select"
                  value={String(currentSura?.number || "")}
                  label={t("Sura")}
                  searchPlaceholder={t("Search suras")}
                  emptyMessage={t("No results found.")}
                  options={suras.map((sura) => {
                    const label = `${String(sura.number).padStart(3, "0")} · ${sura.name}`;
                    return {
                      value: String(sura.number),
                      label,
                      searchText: `${sura.number} ${sura.name} ${sura.arabicName}`,
                    };
                  })}
                  onChange={(value) => {
                    navigate(Number(value), 1);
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
                  {t("Go to aya")}
                </label>
                <div className="location-fields">
                  <input
                    id="sura-input"
                    name="sura"
                    type="number"
                    min="1"
                    max="114"
                    defaultValue={location.sura}
                    aria-label={t("Sura number")}
                  />
                  <span>:</span>
                  <input
                    name="aya"
                    type="number"
                    min="1"
                    max={currentSura?.ayaCount}
                    defaultValue={location.aya}
                    aria-label={t("Aya number")}
                  />
                  <button className="go-button" type="submit">
                    {t("Go")}
                  </button>
                </div>
              </form>

              <form
                className="location-form mobile-page-form"
                data-navigation-mode="page"
                onSubmit={submitMobilePage}
              >
                <label className="field-label" htmlFor="mobile-page-input">
                  {t("Page")}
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
                    aria-label={t("Page number")}
                  />
                  <button className="go-button" type="submit">
                    {t("Go")}
                  </button>
                </div>
                {mobilePageError && (
                  <div className="navigation-error" role="alert">
                    {t(mobilePageError)}
                  </div>
                )}
              </form>
            </div>
          </div>

          <div className="control-settings">
            <div className="control-divider" />
            <span className="eyebrow">{t("TEXT")}</span>
            <label className="field-label" htmlFor="edition-select">
              {t("Arabic text")}
            </label>
            <Dropdown
              id="edition-select"
              value={edition}
              label={t("Arabic text")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={EDITIONS.map(([value, label]) => ({
                value,
                label: t(label),
                searchText: `${t(label)} ${label} ${value}`,
              }))}
              onChange={setEdition}
            />
            <label className="check-row">
              <input
                type="checkbox"
                checked={showSigns}
                onChange={(event) => setShowSigns(event.target.checked)}
              />
              <span>{t("Show recitation signs")}</span>
            </label>

            <label className="field-label" htmlFor="translation-select">
              {t("Translation")}
            </label>
            <Dropdown
              id="translation-select"
              value={translationId}
              label={t("Translation")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={availableTranslations.map((item) => ({
                value: item.id,
                label: `${getLanguageLabel(item.languageCode, item.languageName)}: ${item.name}`,
                searchText: `${getLanguageLabel(item.languageCode, item.languageName)} ${item.languageName} ${item.name}`,
                flagCode: getLanguageFlagCode(item.languageCode),
                suffix: item.hasAudio ? "♫" : "",
                popular: item.popular,
              }))}
              onChange={(nextTranslationId) => {
                setTranslationId(nextTranslationId);
                setIsPlaying(false);
                setAudioTrack("recitation");
                setPlayTranslation(false);
              }}
            />
            <fieldset className="translation-display-group">
              <legend className="field-label">
                {t("Translation display")}
              </legend>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="none"
                  checked={translationDisplay === "none"}
                  onChange={() => setTranslationDisplay("none")}
                />
                <span>{t("Hide translation")}</span>
              </label>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="inline"
                  checked={showTranslation}
                  onChange={() => setTranslationDisplay("inline")}
                />
                <span>{t("Show inline translation")}</span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="fixed"
                  checked={showFixedTranslation}
                  onChange={() => setTranslationDisplay("fixed")}
                />
                <span>{t("Show fixed translation box")}</span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="hover"
                  checked={showTranslationOnHover}
                  onChange={() => setTranslationDisplay("hover")}
                />
                <span>{t("Show translation on verse hover")}</span>
              </label>
              <label className="check-row translation-display-option">
                <input
                  type="radio"
                  name="translation-display"
                  value="end"
                  checked={showTranslationAtEnd}
                  onChange={() => setTranslationDisplay("end")}
                />
                <span>{t("Show translation at end of page")}</span>
              </label>
              <label className="check-row translation-display-option mobile-translation-option-hidden">
                <input
                  type="radio"
                  name="translation-display"
                  value="page"
                  checked={showTranslationOnEntirePage}
                  onChange={() => setTranslationDisplay("page")}
                />
                <span>{t("Show translation on entire page")}</span>
              </label>
            </fieldset>

            <div className="font-size-control">
              <span className="field-label">{t("Text size")}</span>
              <div>
                <button
                  type="button"
                  aria-label={t("Decrease text size")}
                  onClick={() =>
                    setFontScale((size) => Math.max(0.8, size - 0.1))
                  }
                >
                  −
                </button>
                <span>{Math.round(fontScale * 100)}%</span>
                <button
                  type="button"
                  aria-label={t("Increase text size")}
                  onClick={() =>
                    setFontScale((size) => Math.min(1.5, size + 0.1))
                  }
                >
                  +
                </button>
              </div>
            </div>

            <div className="control-divider" />
            <span className="eyebrow">{t("RECITATION")}</span>
            <label className="field-label" htmlFor="reciter-select">
              {t("Reciter")}
            </label>
            <Dropdown
              id="reciter-select"
              value={reciter}
              label={t("Reciter")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={reciters.map((item) => {
                const name = item.name[
                  isRtlLanguage(uiLanguage) ? "rtl" : "ltr"
                ];
                return {
                  value: item.id,
                  label: name,
                  searchText: name,
                };
              })}
              onChange={setReciter}
            />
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
              <span>{t("Play translation audio after each aya")}</span>
            </label>
            <div className="audio-player" dir="ltr">
              <button
                className="audio-control-button"
                type="button"
                aria-label={t(isPlaying ? "Pause audio" : "Play audio")}
                title={t(isPlaying ? "Pause" : "Play")}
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
                aria-label={t("Audio progress")}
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
                  title={t("Volume")}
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
                      <span>{t("Volume")}</span>
                      <output>{Math.round(audioVolume * 100)}%</output>
                    </div>
                    <button
                      className="audio-slider-reset"
                      type="button"
                      aria-label={t("Reset volume to 100 percent")}
                      onClick={() => changeAudioVolume(1)}
                    >
                      {t("Reset")}
                    </button>
                  </div>
                  <input
                    className="audio-volume-slider"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={audioVolume}
                    aria-label={t("Volume")}
                    onChange={(event) => changeAudioVolume(event.target.value)}
                  />
                </div>
              </details>
              <AudioSpeedControl
                className="audio-speed-control-inline"
                playbackRate={playbackRate}
                onPlaybackRateChange={setPlaybackRate}
                t={t}
              />
              <a
                className="audio-control-button audio-download"
                href={currentAudioUrl}
                download={currentAudioFileName}
                aria-label={t("Download audio")}
                title={t("Download audio")}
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
                  aria-label={t("More audio options")}
                  title={t("More audio options")}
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
                    t={t}
                  />
                  <a
                    href={currentAudioUrl}
                    download={currentAudioFileName}
                    className="audio-overflow-download"
                  >
                    {t("Download audio")}
                  </a>
                  <button
                    className="audio-overflow-mute"
                    type="button"
                    aria-pressed={isAudioMuted}
                    onClick={toggleAudioMute}
                  >
                    {t(isAudioMuted ? "Unmute audio" : "Mute audio")}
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
                      ? t("Translation audio is not available for this aya.")
                      : t(
                          "This aya audio file is not available in the selected local recitation.",
                        ),
                  );
                }}
              >
                {t("Your browser does not support audio playback.")}
              </audio>
            </div>
            <div className="control-divider" />
            <span className="eyebrow">{t("DISPLAY")}</span>
            <div className="theme-control">
              <span className="field-label" id="theme-switch-label">
                {t("Appearance")}:{" "}
                <span id="theme-switch-value">
                  {t(isDarkMode ? "Dark mode" : "Light mode")}
                </span>
              </span>
              <button
                className="theme-switch"
                type="button"
                role="switch"
                aria-checked={isDarkMode}
                aria-label={t(isDarkMode ? "Dark mode" : "Light mode")}
                onClick={() => setIsDarkMode((darkMode) => !darkMode)}
              >
                <span className="theme-mode-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="4" fill="currentColor" />
                    <path
                      d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                </span>
                <span className="theme-switch-track" aria-hidden="true">
                  <span className="theme-switch-thumb" />
                </span>
                <span className="theme-mode-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path
                      d="M20 15.1A8.5 8.5 0 0 1 8.9 4a8.5 8.5 0 1 0 11.1 11.1Z"
                      fill="currentColor"
                    />
                  </svg>
                </span>
              </button>
            </div>
            <label className="field-label" htmlFor="interface-language-select">
              {t("Interface language")}
            </label>
            <Dropdown
              id="interface-language-select"
              value={uiLanguage}
              label={t("Interface language")}
              searchPlaceholder={t("Search")}
              emptyMessage={t("No results found.")}
              options={Object.entries(TRANSLATION_LANGUAGES).map(
                ([code, name]) => ({
                  value: code,
                  label: name,
                  searchText: `${name} ${code}`,
                  flagCode: getLanguageFlagCode(code),
                  disabled: !hasUiTranslation(code),
                }),
              )}
              onChange={(language) => {
                if (!hasUiTranslation(language) || language === uiLanguage) {
                  return;
                }
                setUiLanguage(language);
                window.history.pushState(
                  null,
                  "",
                  `/${language}/${window.location.search}${window.location.hash}`,
                );
              }}
            />
            {error && (
              <>
                <div className="control-divider" />
                <div className="error-banner" role="alert">
                  {t(error)}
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
                <button
                  className="go-button"
                  type="submit"
                  disabled={isSearching}
                >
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
            {searchHasSubmitted && !isSearching && !searchError && (
              <p className="mobile-search-status" role="status">
                {searchResults.length
                  ? `${numberFormatter.format(searchTotalResults)} ${t("results in")} ${numberFormatter.format(searchTotalAyas)} ${t("ayas")}`
                  : t("No results found.")}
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
                      setSearchHasSubmitted(false);
                      setMobilePanel(null);
                    }}
                  >
                    <span className="mobile-search-result-location">
                      {resultSura?.arabicName ||
                        numberFormatter.format(result.sura)}
                      {" · "}
                      {numberFormatter.format(result.sura)}:
                      {numberFormatter.format(result.aya)}
                      {` · ${t("Page")} `}
                      {numberFormatter.format(result.page)}
                    </span>
                    <span
                      className="mobile-search-result-arabic"
                      lang="ar"
                      dir="rtl"
                    >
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
                        {renderHighlightedSearchText(
                          result.translation,
                          searchQuery,
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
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
          </div>
        </aside>

        <section
          className="reader-column"
          aria-label={t("Quran text")}
          ref={readerColumnRef}
        >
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
          {(!isDesktopViewport || !searchHasSubmitted) && loading && (
            <div className="loading-state">
              {t("Loading local Quran text…")}
            </div>
          )}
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
          {showFixedTranslation && isDesktopViewport && (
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
      </main>
      <footer className="reader-footer">
        Copyright © Almubin.app{" "}
        {new Date().getFullYear() === 2026
          ? "2026"
          : `2026–${new Date().getFullYear()}`}
      </footer>
      <nav
        className="mobile-bottom-nav"
        aria-label={t("Reader navigation")}
        dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
      >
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
              d="M174.5 94.21C176.43 93.97 178.72 89.56 180.23 88.05C184.44 83.83 189.73 80.28 195.31 78.16C206.12 74.06 217.56 73.13 229 71.8C239.31 70.59 249.67 68.93 259.82 66.94C265.71 65.79 272.1 63.98 277.71 61.83C280.16 60.89 284.27 58.23 286.96 59.2C289.46 60.1 288.48 63.65 290.5 64.95C292.84 63.77 298.62 60.54 300.75 63.08C303.3 66.1 306.63 82.88 308.15 87.72C313.86 105.93 318.95 124.36 324.13 142.74C325.76 148.53 327.47 154.3 329.13 160.08C329.74 162.22 331.62 165.44 330.84 167.71C330.07 169.94 326.12 170.6 324.17 171.03C318.81 172.2 313.55 174.59 308.26 176.13C285.07 182.86 262.47 191.85 239.17 198.33C240.19 201.35 247.91 205.95 250.59 208.26C256.37 213.24 262.48 217.93 268.42 222.74C270.88 224.73 275.2 226.94 276.84 229.64C278.71 232.72 277.44 239.32 277.44 242.83C277.44 245.88 278.45 251.03 276.91 253.75C274.88 257.34 271.05 253.04 269.4 251.44C265.27 247.43 257.8 238.01 252.71 236.17C248.02 234.48 241.03 241.69 241.28 246.17C241.59 251.61 249.96 257.02 253.6 260.56C259.13 265.93 264.53 271.41 270.07 276.74C272.14 278.74 275.53 281.05 276.92 283.57C278.57 286.6 277.44 292.44 277.44 295.83C277.44 298.93 278.52 311.56 275.65 312.81C272.99 313.97 270.09 310.02 268.39 308.44C262.22 302.72 256.03 297.03 250.07 291.1C232.05 273.15 213.07 256.07 194.52 238.65C190.05 234.45 185.53 230.31 181.17 226C179.36 224.2 176.88 220.96 174.33 220.5C172.39 223.4 168.89 225.8 166.34 228.17C160.3 233.75 154.33 239.52 148.34 245.17C131.78 260.8 115.54 276.84 98.74 292.23C92.81 297.66 87.18 303.33 81.29 308.81C79.62 310.37 76.99 313.97 74.35 312.81C71.62 311.61 72.64 298.53 72.64 295.5C72.64 292.14 71.58 286.64 73.1 283.58C74.32 281.12 77.95 278.68 79.94 276.77C85.3 271.59 90.5 266.23 95.95 261.12C99.88 257.43 108.64 251.46 108.81 245.68C108.93 241.39 101.66 234.56 97.37 236.21C91.89 238.33 84.92 247.38 80.48 251.65C78.84 253.22 74.68 257.48 72.99 253.49C71.87 250.84 72.64 246.67 72.64 243.83C72.64 240.08 71.26 232.99 73.18 229.67C74.52 227.35 78.41 225.34 80.52 223.69C86.92 218.69 93.19 213.45 99.47 208.3C101.81 206.38 110.34 200.82 110.83 198.33C87.56 191.86 64.93 182.86 41.74 176.13C36.37 174.57 30.96 172.05 25.49 170.96C23.68 170.6 19.8 169.8 19.15 167.72C18.42 165.39 20.24 162.27 20.87 160.08C22.53 154.31 24.29 148.53 25.87 142.74C30.92 124.32 36.14 105.9 41.82 87.64C43.43 82.44 46.46 66.81 49.1 63.26C51.14 60.53 57.14 63.61 59.5 64.87C61.46 63.53 60.6 60.08 63.04 59.2C65.73 58.23 69.84 60.89 72.29 61.83C79.4 64.55 87.21 66.25 94.65 67.83C115.51 72.26 144.71 70.7 162.59 82.24C167.68 85.53 170.71 89.7 174.5 94.21ZM66.17 66.16C65.44 68.28 64.71 70.39 63.98 72.5C66.5 74.72 71.1 75.01 74.18 76.25C83.07 79.84 92.79 81.41 102.2 83.2C119.68 86.52 139.2 86.16 155.66 93.19C159.9 94.99 163.84 97.54 167.44 100.41C168.92 101.6 170.04 103.49 171.58 104.5C172.73 102.29 170.44 98.83 169.27 96.92C165.85 91.31 159.68 86.29 153.48 84.07C134.56 77.3 113.98 78.01 94.39 73.81C87.76 72.39 81.16 70.87 74.73 68.8C72.23 67.99 68.73 65.81 66.17 66.16ZM283.5 65.93C279.71 66.75 275.95 68.57 272.25 69.78C265.14 72.09 257.54 73.36 250.17 74.77C232.21 78.2 213.88 78.2 196.53 84.08C189.89 86.33 182.92 92.12 179.86 98.4C179 100.16 177.14 102.72 178.5 104.65C187.49 92.97 203.36 89.54 217.13 87.86C230.96 86.16 244.96 84.41 258.5 81.26C265.7 79.58 272.95 78.06 279.82 75.32C281.75 74.55 284.87 74.4 286.03 72.5C285.18 70.31 284.34 68.12 283.5 65.93ZM53.5 68.94C44.26 100.79 35.03 132.65 25.79 164.5C74.42 180.28 123.04 196.06 171.67 211.83C172.57 209.94 172.04 206.94 172.04 204.83C172.04 191.09 160.4 182.84 148.38 179.16C137.92 175.95 126.3 176.96 115.5 175.79C97.33 173.82 78.94 171.09 61.38 166.16C54.78 164.3 39.58 161.32 34.4 157.75C31.26 155.59 37.27 142.39 37.98 138.83C39.28 132.35 41.86 125.95 43.82 119.64C47.27 108.55 50.08 97.3 53.81 86.3C55.1 82.49 56.21 78.51 57.16 74.6C57.45 73.39 58.79 71.9 57.85 70.62C57.23 69.79 54.53 69.15 53.5 68.94ZM296.5 68.94C295.26 69.19 292.48 69.87 291.96 71.12C291.45 72.32 295.51 84.27 296.19 86.3C299.91 97.29 302.73 108.56 306.18 119.64C308.15 125.96 310.68 132.34 312.01 138.83C312.73 142.37 318.73 155.6 315.6 157.75C310.51 161.26 295.09 164.4 288.58 166.13C270.92 170.83 252.74 173.81 234.5 175.79C223.7 176.96 212.08 175.95 201.62 179.16C189.55 182.86 177.93 191.06 177.93 204.83C177.93 206.93 177.39 209.97 178.32 211.83C226.95 196.06 275.58 180.28 324.21 164.5C314.97 132.65 305.74 100.79 296.5 68.94ZM62.5 78.65C59.72 87.97 56.94 97.29 54.17 106.62C57.38 107.79 69.67 104.62 69.57 109.83C69.48 114.4 55.67 112.84 52.33 112.83C51.24 116.06 50.14 119.28 49.04 122.5C50.76 123.85 55.32 123.01 57.5 123.01C65.06 123.01 72.61 123.01 80.17 123.01C82.78 123.01 89.86 121.65 89.89 125.84C89.91 130.15 82.38 128.87 79.83 128.87C72.84 128.87 52.63 127.55 47.17 129.14C45.72 133.95 44.28 138.76 42.83 143.56C45.61 145.4 61.73 141.49 60.58 147.44C59.24 154.4 39.89 144.96 39.98 153.5C44.18 156.53 60.25 159.73 65.95 161.19C82.5 165.43 99.45 168.06 116.52 169.87C125.83 170.85 135.68 170.23 144.84 172.28C151.73 173.83 158.46 176.16 164.33 180.17C167.05 182.02 169.28 185.5 172.02 186.92C172.02 179.38 172.02 171.85 172.02 164.32C166.63 162.78 159.13 164.07 153.5 164.07C151.35 164.07 147.64 164.58 147.35 161.49C147.07 158.4 150.72 158.14 152.83 158.16C159.19 158.23 165.56 158.08 171.92 158.17C171.92 157.25 171.92 156.33 171.92 155.42C169.13 154.29 159.95 157.16 159.71 152.49C159.45 147.5 168.61 149.11 171.67 149.17C173.2 145.83 172.04 136.21 172.04 132.17C172.04 126.49 173.16 119.54 170.9 114.25C167.24 105.71 158.76 101.2 150.78 97.75C142.46 94.15 133.08 93.92 124.17 92.75C112.5 91.21 100.75 89.45 89.31 86.84C80.14 84.75 71.44 81.37 62.5 78.65ZM287.5 78.96C282.67 80.05 278.06 82.49 273.26 83.8C262.54 86.74 251.51 89.01 240.5 90.75C225.41 93.13 209.77 93.17 195.55 99.07C185.1 103.41 174.21 115.21 178.24 127.5C184.72 129.12 203.39 127.73 211.17 127.73C213.72 127.73 221.28 126.34 221.35 130.49C221.43 135.1 214.05 133.71 211.17 133.71C200.24 133.71 188.81 132.76 177.94 133.83C177.94 151.53 177.94 169.22 177.94 186.92C180.58 185.6 182.89 182.15 185.45 180.28C191.13 176.13 198.61 173.45 205.5 172.22C214.7 170.57 224.2 170.85 233.48 169.87C250.54 168.07 267.49 165.43 284.05 161.19C289.75 159.73 305.82 156.53 310.02 153.5C309.23 150.72 308.44 147.94 307.65 145.17C299.83 144.22 291.39 145.07 283.5 145.07C281.14 145.07 276.05 146.06 275.87 142.5C275.66 138.52 280.56 139.16 283.17 139.16C288.72 139.16 294.28 139.16 299.83 139.16C301.38 139.16 304.64 139.76 305.84 138.83C303.06 130.01 300.28 121.19 297.5 112.36C295.11 112.18 289.78 113.32 289.23 109.84C288.67 106.25 293.38 106.47 295.58 106.5C295.33 105.06 295.08 103.62 294.83 102.18C289.38 100.62 279.76 101.89 273.83 101.89C271.65 101.89 267.41 102.33 267.08 99.16C266.71 95.6 270.79 95.88 273.17 95.88C279.2 95.88 287.03 97.2 292.83 95.67C291.06 90.1 289.28 84.53 287.5 78.96ZM91.85 107.09C96.82 105.54 106.69 106.87 112.17 106.87C114.34 106.87 117.55 106.75 117.47 109.83C117.4 112.51 114.53 112.84 112.5 112.84C107.17 112.84 97.32 114.17 92.51 112.69C90.09 111.95 88.94 107.99 91.85 107.09ZM128.83 204.33C126.75 203.55 120.09 200.76 118.19 201.07C116.23 201.38 110.32 207.17 108.5 208.68C101.93 214.13 95.14 219.28 88.59 224.74C85.82 227.05 80.63 229.52 78.84 232.64C77.34 235.23 78.55 241.55 78.5 244.58C83.58 243.15 88.81 232.66 96.51 230.37C106.59 227.37 117.5 241.61 113.77 250.6C112.14 254.52 108.03 257.33 105.11 260.27C98.98 266.43 92.77 272.6 86.48 278.65C84.3 280.74 80.04 283.54 78.8 286.29C77.41 289.38 78.56 298.8 78.5 302.58C108.66 274.22 138.82 245.86 168.99 217.5C164.77 216.06 160.55 214.61 156.33 213.17C148.56 221.42 140.13 229.22 132.1 237.26C130.11 239.24 126.04 245.32 122.83 242.68C119.45 239.89 125.43 235.85 127.15 233.98C134.23 226.25 141.92 218.59 149.64 211.5C144.87 209.83 140.1 208.17 135.33 206.5C131.35 210.88 126.8 214.92 122.59 219.11C120.9 220.78 118.98 222.99 116.71 220.8C114.71 218.88 116.73 216.72 118.14 215.31C121.31 212.14 126.9 208.33 128.83 204.33ZM271.5 244.66C271.8 241.91 272.67 234.98 271.2 232.61C269.28 229.51 264.29 227.03 261.47 224.7C254.95 219.32 248.39 213.96 241.74 208.74C239.62 207.07 234.42 201.66 232.14 201.09C230.21 200.59 227.65 202.42 225.77 202.87C220.64 204.08 215.64 206.24 210.61 207.8C208.49 208.46 205.23 208.69 203.76 210.5C207.74 215.07 212.42 219.18 216.7 223.46C218.45 225.21 220.35 227.86 217.49 229.7C215.09 231.23 212.59 227.76 211.16 226.33C207.08 222.25 201.36 214.76 196.5 212.07C191.33 213.88 186.15 215.69 180.98 217.5C211.15 245.89 241.33 274.28 271.5 302.67C271.84 299.56 272.49 288.97 271.39 286.35C270.23 283.61 265.71 280.66 263.56 278.6C257.2 272.5 251.1 266.14 244.74 260.1C241.82 257.32 237.54 254.25 236.17 250.31C232.61 240.05 245.7 225.43 256.43 231.37C262.26 234.59 265.61 241.82 271.5 244.66Z"
              transform="matrix(0.07691 0 0 0.09447 -1.45951 -5.57268)"
              fill="currentColor"
              fill-rule="evenodd"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
          </svg>
          <span>{t("Quran")}</span>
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
          <span>{t("Translation")}</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-play${isPlaying ? " active" : ""}${
            isPlaying && audioDuration ? " has-progress" : ""
          }`}
          style={{
            "--audio-progress": `${
              audioDuration
                ? (Math.min(audioProgress, audioDuration) / audioDuration) * 100
                : 0
            }%`,
          }}
          aria-label={t(isPlaying ? "Pause recitation" : "Play recitation")}
          title={t(isPlaying ? "Pause" : "Play")}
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
          <span>{t("Search")}</span>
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
          <span>{t("Settings")}</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
