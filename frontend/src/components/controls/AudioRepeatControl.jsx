import { useEffect, useRef } from "react";
import "./AudioRepeatControl.css";

const REPEAT_OPTIONS = [
  { label: "1t", translation: "Once" },
  { label: "2t", translation: "Twice" },
  { label: "3t", translation: "Three times" },
  { label: "4t", translation: "Four times" },
  { label: "5t", translation: "Five times" },
  { label: "∞t", translation: "Always" },
];

export function AudioRepeatControl({
  ayaRepeatCount,
  onAyaRepeatCountChange,
  t,
  className = "",
  direction,
}) {
  const controlRef = useRef(null);
  const sliderValue = ayaRepeatCount === 0 ? 6 : ayaRepeatCount;
  const repeatOption = REPEAT_OPTIONS[sliderValue - 1];
  const repeatLabel = repeatOption.label;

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

  return (
    <details
      className={`audio-repeat-control ${className}`.trim()}
      ref={controlRef}
    >
      <summary
        className="audio-control-button audio-repeat-button"
        aria-label={`${t("Repeat aya")}, ${repeatLabel}`}
        title={t("Repeat aya")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.5 7.5A7.5 7.5 0 0 0 6 7" />
          <path d="M6 7V4.5M6 7h2.5" />
          <path d="M5.5 16.5A7.5 7.5 0 0 0 18 17" />
          <path d="M18 17v2.5M18 17h-2.5" />
        </svg>
        <span className="audio-repeat-label">{repeatLabel}</span>
      </summary>
      <div
        className="audio-volume-popover audio-repeat-popover"
        dir={direction}
      >
        <div className="audio-slider-heading">
          <div className="audio-volume-label">
            <span>{t("Repeat aya")}</span>
            <output>{t(repeatOption.translation)}</output>
          </div>
          <button
            className="audio-slider-reset"
            type="button"
            aria-label={t("Reset aya repeat to 1t")}
            onClick={() => onAyaRepeatCountChange(1)}
          >
            {t("Reset")}
          </button>
        </div>
        <div className="audio-repeat-picker">
          <input
            className="audio-repeat-slider"
            type="range"
            min="1"
            max="6"
            step="1"
            value={sliderValue}
            aria-label={t("Repeat aya")}
            aria-valuetext={repeatLabel}
            onChange={(event) => {
              const value = Number(event.target.value);
              onAyaRepeatCountChange(value === 6 ? 0 : value);
            }}
          />
          <div className="audio-repeat-stops" aria-hidden="true">
            {[...REPEAT_OPTIONS].reverse().map((option) => (
              <span key={option.label} dir="ltr">
                {option.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
}
