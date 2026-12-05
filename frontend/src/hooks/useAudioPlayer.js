import { useEffect, useRef } from "react";
import { hasBasmalaAya } from "../reader/formatting.jsx";

export function useAudioPlayer({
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
}) {
  const audioRef = useRef(null);
  const audioVolumeRef = useRef(null);
  const previousAudioVolumeRef = useRef(1);
  const completedRecitationPlaysRef = useRef(0);
  const repeatTimeoutRef = useRef(null);
  const isRepeatDelayRef = useRef(false);
  const isAudioMuted = audioVolume === 0;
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
    completedRecitationPlaysRef.current = 0;
    if (repeatTimeoutRef.current) {
      window.clearTimeout(repeatTimeoutRef.current);
      repeatTimeoutRef.current = null;
    }
    isRepeatDelayRef.current = false;
  }, [location.sura, location.aya]);

  useEffect(
    () => () => {
      if (repeatTimeoutRef.current) {
        window.clearTimeout(repeatTimeoutRef.current);
      }
    },
    [],
  );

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
      navigate(location.sura + 1, 1, { replace: true });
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

    completedRecitationPlaysRef.current += 1;
    if (
      ayaRepeatCount === 0 ||
      completedRecitationPlaysRef.current < ayaRepeatCount
    ) {
      isRepeatDelayRef.current = true;
      repeatTimeoutRef.current = window.setTimeout(() => {
        repeatTimeoutRef.current = null;
        isRepeatDelayRef.current = false;
        const player = audioRef.current;
        if (!player) {
          setIsPlaying(false);
          return;
        }
        player.currentTime = 0;
        player.play().catch((playError) => {
          if (audioRef.current === player) {
            setIsPlaying(false);
            setError(`Audio could not be played: ${playError.message}`);
          }
        });
      }, 2000);
      return;
    }

    completedRecitationPlaysRef.current = 0;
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

    if (isRepeatDelayRef.current) {
      window.clearTimeout(repeatTimeoutRef.current);
      repeatTimeoutRef.current = null;
      isRepeatDelayRef.current = false;
      setIsPlaying(false);
      return;
    }

    if (player.paused) {
      if (player.ended) {
        player.currentTime = 0;
      }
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

  return {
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
  };
}
