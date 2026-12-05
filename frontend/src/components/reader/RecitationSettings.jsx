import { AudioSpeedControl } from "../controls/AudioSpeedControl.jsx";
import { AudioRepeatControl } from "../controls/AudioRepeatControl.jsx";
import { Dropdown } from "../controls/Dropdown.jsx";

export function RecitationSettings(props) {
  const {
    t,
    reciter,
    setReciter,
    reciters,
    isRtlLanguage,
    uiLanguage,
    playTranslation,
    selectedTranslation,
    setPlayTranslation,
    audioTrack,
    setAudioTrack,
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
    setIsPlaying,
    setAudioDuration,
    handleAudioPause,
    handleAudioEnded,
    setError,
  } = props;
  const uiDirection = isRtlLanguage(uiLanguage) ? "rtl" : "ltr";
  const resetAudioSettings = () => {
    changeAudioVolume(1);
    setPlaybackRate(1);
    setAyaRepeatCount(1);
  };

  return (
    <>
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
          return {
            value: item.id,
            label: item.name[isRtlLanguage(uiLanguage) ? "rtl" : "ltr"],
            searchText: `${item.name.rtl} ${item.name.ltr}`,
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
          <div className="audio-volume-popover" dir={uiDirection}>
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
            <div className="audio-volume-picker">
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
              <div className="audio-volume-stops" aria-hidden="true">
                <span>100%</span>
                <span>50%</span>
                <span>0%</span>
              </div>
            </div>
          </div>
        </details>
        <AudioSpeedControl
          className="audio-speed-control-inline"
          playbackRate={playbackRate}
          onPlaybackRateChange={setPlaybackRate}
          t={t}
          direction={uiDirection}
        />
        <AudioRepeatControl
          className="audio-repeat-control-inline"
          ayaRepeatCount={ayaRepeatCount}
          onAyaRepeatCountChange={setAyaRepeatCount}
          t={t}
          direction={uiDirection}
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
              direction={uiDirection}
            />
            <AudioRepeatControl
              className="audio-repeat-control-overflow"
              ayaRepeatCount={ayaRepeatCount}
              onAyaRepeatCountChange={setAyaRepeatCount}
              t={t}
              direction={uiDirection}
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
      <div className="audio-settings-reset-row" dir="ltr">
        <button
          className="audio-settings-reset"
          type="button"
          dir={uiDirection}
          onClick={resetAudioSettings}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 6M13.5 2.8V6h-3.2"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
          </svg>
          {t("Reset all audio settings")}
        </button>
      </div>
    </>
  );
}
