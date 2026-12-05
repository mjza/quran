import { useEffect, useRef } from "react";
import "./AudioSpeedControl.css";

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

export function AudioSpeedControl({
  playbackRate,
  onPlaybackRateChange,
  t,
  className = "",
  direction,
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
        <svg viewBox="0 0 24 18" aria-hidden="true">
          <path d="M4 17a8 8 0 0 1 16 0" />
          <path d="m6.3 11.3 1.4 1.4M12 8v2M17.7 11.3l-1.4 1.4" />
          <path d="m12 16 3.5-4.5" />
        </svg>
        <span className="audio-speed-label">{rateLabel}</span>
      </summary>
      <div className="audio-volume-popover audio-speed-popover" dir={direction}>
        <div className="audio-slider-heading">
          <div className="audio-volume-label">
            <span>{t("Speed")}</span>
            <output dir="ltr">{rateLabel}</output>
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
          <div className="audio-speed-stops" aria-hidden="true">
            <span dir="ltr">2.0×</span>
            <span dir="ltr">1.0×</span>
            <span dir="ltr">0.25×</span>
          </div>
        </div>
      </div>
    </details>
  );
}
