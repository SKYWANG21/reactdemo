import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type { UseAudioMixerOptions, UseAudioMixerReturn } from "../types";
import { findClipAtTime, getClipStartTime, getTotalDuration } from "../utils";

/**
 * 前端混音器：
 * - 多视频片段按全局时间轴顺序播放
 * - 视频原声：HTMLVideoElement 原生输出，通过 video.volume 调节
 * - BGM：Web Audio AudioBufferSourceNode → bgmGain → destination
 */
export function useAudioMixer({
  videoRef,
  clips,
  bgmBlobUrl,
  bgmOffset,
  bgmVolume,
  videoVolume,
}: UseAudioMixerOptions): UseAudioMixerReturn {
  const audioContextRef = useRef<AudioContext | null>(null);
  const bgmGainRef = useRef<GainNode | null>(null);
  const bgmBufferRef = useRef<AudioBuffer | null>(null);
  const bgmSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const bgmStartedRef = useRef(false);
  const isPlayingRef = useRef(false);
  const activeClipIndexRef = useRef(0);
  const clipStartRef = useRef(0);
  const clipsRef = useRef(clips);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [bgmDuration, setBgmDuration] = useState(0);
  const [bgmDecoded, setBgmDecoded] = useState(false);
  const [activeClipIndex, setActiveClipIndex] = useState(0);

  const videoDuration = getTotalDuration(clips);
  const allClipsReady =
    clips.length > 0 && clips.every((clip) => clip.duration > 0);
  const videoMetaReady = allClipsReady;
  const activeClipUrl = clips[activeClipIndex]?.url ?? null;

  clipsRef.current = clips;

  const getGlobalTime = useCallback(() => {
    const video = videoRef.current;
    if (!video) {
      return clipStartRef.current;
    }
    return clipStartRef.current + video.currentTime;
  }, [videoRef]);

  const applyVideoVolume = useCallback(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    video.muted = false;
    video.volume = videoVolume;
  }, [videoRef, videoVolume]);

  const stopBgm = useCallback(() => {
    const source = bgmSourceRef.current;
    if (source) {
      try {
        source.stop();
      } catch {
        // 已停止或未启动时会抛错，可忽略
      }
      source.disconnect();
      bgmSourceRef.current = null;
    }
    bgmStartedRef.current = false;
  }, []);

  const cancelSyncLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const ensureBgmContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
      bgmGainRef.current = null;
    }

    const ctx = audioContextRef.current;

    if (!bgmGainRef.current) {
      bgmGainRef.current = ctx.createGain();
      bgmGainRef.current.gain.value = bgmVolume;
      bgmGainRef.current.connect(ctx.destination);
    }

    return ctx;
  }, [bgmVolume]);

  const startBgmAt = useCallback(
    (globalTime: number) => {
      const ctx = audioContextRef.current;
      const buffer = bgmBufferRef.current;
      const bgmGain = bgmGainRef.current;
      if (!ctx || !buffer || !bgmGain) {
        return;
      }

      stopBgm();

      const elapsed = globalTime - bgmOffset;
      if (elapsed < 0 || elapsed >= buffer.duration) {
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(bgmGain);
      source.onended = () => {
        if (bgmSourceRef.current === source) {
          bgmSourceRef.current = null;
          bgmStartedRef.current = false;
        }
      };
      source.start(ctx.currentTime, elapsed);
      bgmSourceRef.current = source;
      bgmStartedRef.current = true;
    },
    [bgmOffset, stopBgm],
  );

  const shouldPlayBgmAt = useCallback(
    (globalTime: number) => {
      const buffer = bgmBufferRef.current;
      if (!buffer) {
        return false;
      }
      const elapsed = globalTime - bgmOffset;
      return elapsed >= 0 && elapsed < buffer.duration;
    },
    [bgmOffset],
  );

  const waitForVideoMetadata = useCallback((video: HTMLVideoElement) => {
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      const onLoaded = () => {
        video.removeEventListener("loadedmetadata", onLoaded);
        resolve();
      };
      video.addEventListener("loadedmetadata", onLoaded);
    });
  }, []);

  const switchToClip = useCallback(
    async (index: number, localTime: number) => {
      const video = videoRef.current;
      const currentClips = clipsRef.current;
      const clip = currentClips[index];
      if (!video || !clip) {
        return;
      }

      activeClipIndexRef.current = index;
      clipStartRef.current = getClipStartTime(currentClips, index);
      setActiveClipIndex(index);

      if (video.src !== clip.url) {
        video.src = clip.url;
        await waitForVideoMetadata(video);
      }

      video.currentTime = localTime;
      setCurrentTime(clipStartRef.current + localTime);
      applyVideoVolume();
    },
    [videoRef, waitForVideoMetadata, applyVideoVolume],
  );

  const syncTick = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.paused) {
      return;
    }

    const globalTime = clipStartRef.current + video.currentTime;
    setCurrentTime(globalTime);

    if (!bgmStartedRef.current && shouldPlayBgmAt(globalTime)) {
      startBgmAt(globalTime);
    }

    if (bgmStartedRef.current && bgmBufferRef.current) {
      const elapsed = globalTime - bgmOffset;
      if (elapsed >= bgmBufferRef.current.duration) {
        stopBgm();
      }
    }

    rafRef.current = requestAnimationFrame(syncTick);
  }, [videoRef, bgmOffset, shouldPlayBgmAt, startBgmAt, stopBgm]);

  const playNextClipOrStop = useCallback(async () => {
    const currentClips = clipsRef.current;
    const nextIndex = activeClipIndexRef.current + 1;

    if (nextIndex < currentClips.length) {
      await switchToClip(nextIndex, 0);
      const video = videoRef.current;
      if (!video || !isPlayingRef.current) {
        return;
      }

      try {
        await video.play();
      } catch {
        return;
      }

      const globalTime = getGlobalTime();
      if (bgmDecoded && shouldPlayBgmAt(globalTime)) {
        startBgmAt(globalTime);
      }

      cancelSyncLoop();
      rafRef.current = requestAnimationFrame(syncTick);
      return;
    }

    stopBgm();
    cancelSyncLoop();
    isPlayingRef.current = false;
    setIsPlaying(false);
    setCurrentTime(videoDuration);
  }, [
    videoRef,
    switchToClip,
    getGlobalTime,
    bgmDecoded,
    shouldPlayBgmAt,
    startBgmAt,
    syncTick,
    stopBgm,
    cancelSyncLoop,
    videoDuration,
  ]);

  const play = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !videoMetaReady || clips.length === 0) {
      return;
    }

    applyVideoVolume();

    if (bgmDecoded) {
      const ctx = ensureBgmContext();
      await ctx.resume();
    }

    if (getGlobalTime() >= videoDuration && videoDuration > 0) {
      await switchToClip(0, 0);
    }

    await video.play();

    isPlayingRef.current = true;
    setIsPlaying(true);

    const globalTime = getGlobalTime();
    if (bgmDecoded && shouldPlayBgmAt(globalTime)) {
      startBgmAt(globalTime);
    }

    cancelSyncLoop();
    rafRef.current = requestAnimationFrame(syncTick);
  }, [
    videoRef,
    videoMetaReady,
    clips.length,
    videoDuration,
    bgmDecoded,
    applyVideoVolume,
    ensureBgmContext,
    getGlobalTime,
    shouldPlayBgmAt,
    startBgmAt,
    syncTick,
    cancelSyncLoop,
    switchToClip,
  ]);

  const pause = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      setCurrentTime(clipStartRef.current + video.currentTime);
    }

    stopBgm();
    cancelSyncLoop();
    isPlayingRef.current = false;
    setIsPlaying(false);
  }, [videoRef, stopBgm, cancelSyncLoop]);

  const seek = useCallback(
    async (time: number) => {
      const currentClips = clipsRef.current;
      if (currentClips.length === 0) {
        return;
      }

      const maxTime = videoDuration || getTotalDuration(currentClips);
      const clamped = Math.max(0, Math.min(time, maxTime));
      const { index, localTime } = findClipAtTime(currentClips, clamped);

      await switchToClip(index, localTime);

      stopBgm();
      if (isPlayingRef.current && bgmDecoded && shouldPlayBgmAt(clamped)) {
        startBgmAt(clamped);
      }
    },
    [
      videoDuration,
      switchToClip,
      bgmDecoded,
      shouldPlayBgmAt,
      stopBgm,
      startBgmAt,
    ],
  );

  useEffect(() => {
    applyVideoVolume();
  }, [applyVideoVolume, activeClipUrl]);

  useEffect(() => {
    if (bgmGainRef.current) {
      bgmGainRef.current.gain.value = bgmVolume;
    }
  }, [bgmVolume]);

  useEffect(() => {
    if (!bgmBlobUrl) {
      bgmBufferRef.current = null;
      setBgmDuration(0);
      setBgmDecoded(false);
      return;
    }

    let cancelled = false;

    const decodeBgm = async () => {
      const tempCtx = new AudioContext();
      try {
        const response = await fetch(bgmBlobUrl);
        const arrayBuffer = await response.arrayBuffer();
        const buffer = await tempCtx.decodeAudioData(arrayBuffer);
        if (!cancelled) {
          bgmBufferRef.current = buffer;
          setBgmDuration(buffer.duration);
          setBgmDecoded(true);
        }
      } catch (error) {
        console.error("[useAudioMixer] BGM 解码失败:", error);
        if (!cancelled) {
          bgmBufferRef.current = null;
          setBgmDuration(0);
          setBgmDecoded(false);
        }
      } finally {
        await tempCtx.close();
      }
    };

    decodeBgm();

    return () => {
      cancelled = true;
    };
  }, [bgmBlobUrl]);

  useEffect(() => {
    if (clips.length === 0) {
      activeClipIndexRef.current = 0;
      clipStartRef.current = 0;
      setActiveClipIndex(0);
      setCurrentTime(0);
      return;
    }

    const video = videoRef.current;
    if (!video) {
      return;
    }

    const activeClip = clips[activeClipIndexRef.current];
    if (activeClip && video.src === activeClip.url) {
      clipStartRef.current = getClipStartTime(
        clips,
        activeClipIndexRef.current,
      );
      return;
    }

    void switchToClip(
      Math.min(activeClipIndexRef.current, clips.length - 1),
      0,
    );
  }, [clips, videoRef, switchToClip]);

  useEffect(() => {
    if (!isPlayingRef.current) {
      return;
    }
    const globalTime = getGlobalTime();
    stopBgm();
    if (bgmDecoded && shouldPlayBgmAt(globalTime)) {
      startBgmAt(globalTime);
    }
  }, [bgmOffset, bgmDecoded, getGlobalTime, shouldPlayBgmAt, stopBgm, startBgmAt]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    const handleEnded = () => {
      void playNextClipOrStop();
    };

    video.addEventListener("ended", handleEnded);
    return () => {
      video.removeEventListener("ended", handleEnded);
    };
  }, [videoRef, activeClipUrl, playNextClipOrStop]);

  useEffect(() => {
    return () => {
      stopBgm();
      cancelSyncLoop();
      if (audioContextRef.current) {
        void audioContextRef.current.close();
        audioContextRef.current = null;
      }
      bgmGainRef.current = null;
    };
  }, [stopBgm, cancelSyncLoop]);

  const isVideoReady = Boolean(clips.length > 0 && videoMetaReady);
  const isReady = Boolean(isVideoReady && bgmBlobUrl && bgmDecoded);

  return {
    play,
    pause,
    seek,
    isPlaying,
    currentTime,
    videoDuration,
    bgmDuration,
    isReady,
    isVideoReady,
    activeClipIndex,
    activeClipUrl,
  };
}
