import type { ExportPayload, VideoClip } from "./types";

/** 供后续 ffmpeg 合并接口使用的参数结构 */
export function buildExportPayload(
  videoFiles: File[],
  bgmFile: File | null,
  bgmOffset: number,
  bgmVolume: number,
  videoVolume: number,
  clips: Pick<VideoClip, "duration">[],
): ExportPayload {
  return {
    videos: videoFiles,
    bgm: bgmFile,
    bgmOffset,
    bgmVolume,
    videoVolume,
    totalDuration: getTotalDuration(clips),
  };
}

/**
 * 从 blob URL 读取视频时长（秒）。
 */
export function probeVideoDurationFromUrl(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";

    const cleanup = () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("error", onError);
      video.src = "";
    };

    const onLoaded = () => {
      const duration = video.duration;
      cleanup();
      resolve(Number.isFinite(duration) && duration > 0 ? duration : 0);
    };

    const onError = () => {
      cleanup();
      reject(new Error("Failed to load video metadata"));
    };

    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("error", onError);
    video.src = url;
  });
}

/** 从 File 探测视频时长 */
export function probeVideoDuration(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  return probeVideoDurationFromUrl(url).finally(() => {
    URL.revokeObjectURL(url);
  });
}

type ClipTiming = Pick<VideoClip, "duration">;

/** 多片段总时长 */
export function getTotalDuration(clips: ClipTiming[]): number {
  return clips.reduce(
    (sum, clip) => sum + (Number.isFinite(clip.duration) ? clip.duration : 0),
    0,
  );
}

/** 片段在全局时间轴上的起始秒数 */
export function getClipStartTime(clips: ClipTiming[], index: number): number {
  return clips
    .slice(0, index)
    .reduce(
      (sum, clip) =>
        sum + (Number.isFinite(clip.duration) ? clip.duration : 0),
      0,
    );
}

/** 全局时间映射到片段索引与片内时间 */
export function findClipAtTime(
  clips: ClipTiming[],
  globalTime: number,
): { index: number; localTime: number; clipStart: number } {
  if (clips.length === 0) {
    return { index: 0, localTime: 0, clipStart: 0 };
  }

  const total = getTotalDuration(clips);
  const clamped = Math.max(0, Math.min(globalTime, Math.max(0, total - 0.001)));

  let clipStart = 0;
  for (let i = 0; i < clips.length; i++) {
    const duration = clips[i].duration;
    if (duration <= 0) {
      return { index: i, localTime: 0, clipStart };
    }
    if (clamped < clipStart + duration || i === clips.length - 1) {
      return {
        index: i,
        localTime: Math.max(0, clamped - clipStart),
        clipStart,
      };
    }
    clipStart += duration;
  }

  const lastIndex = clips.length - 1;
  return {
    index: lastIndex,
    localTime: clips[lastIndex].duration,
    clipStart: getClipStartTime(clips, lastIndex),
  };
}

/**
 * 将秒数格式化为 m:ss，负值带负号（用于 BGM 负偏移显示）。
 */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) {
    return "0:00";
  }
  const sign = seconds < 0 ? "-" : "";
  const abs = Math.abs(seconds);
  const minutes = Math.floor(abs / 60);
  const secs = Math.floor(abs % 60);
  return `${sign}${minutes}:${secs.toString().padStart(2, "0")}`;
}

/** BGM 偏移合法区间 */
export interface BgmOffsetRange {
  min: number;
  max: number;
}

/**
 * 计算 BGM 在时间轴上的可拖动范围：
 * - min 为负：允许 BGM 从波形中间起播（视频 0 秒时 BGM 已播放 |min| 秒）
 * - max 为正：BGM 在视频时间轴上的最晚起始点
 */
export function getBgmOffsetRange(
  videoDuration: number,
  bgmDuration: number,
): BgmOffsetRange {
  if (!Number.isFinite(videoDuration) || videoDuration <= 0) {
    return { min: 0, max: 0 };
  }
  if (!Number.isFinite(bgmDuration) || bgmDuration <= 0) {
    return { min: 0, max: 0 };
  }
  const min = -bgmDuration;
  const max =
    bgmDuration >= videoDuration
      ? videoDuration
      : videoDuration - bgmDuration;
  return { min, max };
}

/**
 * 将 BGM 偏移限制在合法区间（支持负偏移）。
 */
export function clampBgmOffset(
  offset: number,
  videoDuration: number,
  bgmDuration: number,
): number {
  const { min, max } = getBgmOffsetRange(videoDuration, bgmDuration);
  if (max <= 0 && min >= 0) {
    return 0;
  }
  return Math.min(Math.max(min, offset), max);
}

/**
 * 根据视频时长生成时间轴刻度标签（约 5~8 个刻度）。
 */
export function buildTimelineTicks(duration: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) {
    return [0];
  }
  const tickCount = Math.min(8, Math.max(2, Math.ceil(duration / 10)));
  const step = duration / tickCount;
  return Array.from({ length: tickCount + 1 }, (_, i) =>
    Math.min(duration, i * step),
  );
}
