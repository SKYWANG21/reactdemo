import type { RefObject } from "react";

/** 时间轴横向缩放：每秒对应的像素宽度 */
export const PX_PER_SEC = 50;

/** 混音器配置：BGM 起始偏移与两路音量 */
export interface MixerConfig {
  /** BGM 在视频时间轴上的起始秒数（负值 = 从 BGM 波形中间起播） */
  bgmOffset: number;
  /** BGM 音量 0~1 */
  bgmVolume: number;
  /** 视频原声音量 0~1 */
  videoVolume: number;
}

/** 单个视频片段（按上传顺序拼接） */
export interface VideoClip {
  id: string;
  file: File;
  url: string;
  /** 元数据探测后填入，0 表示加载中 */
  duration: number;
}

/** 供后续 ffmpeg 接口使用 */
export interface ExportPayload {
  videos: File[];
  bgm: File | null;
  bgmOffset: number;
  bgmVolume: number;
  videoVolume: number;
  totalDuration: number;
}

/** useAudioMixer 入参 */
export interface UseAudioMixerOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** 按顺序拼接的视频片段 */
  clips: VideoClip[];
  bgmBlobUrl: string | null;
  bgmOffset: number;
  bgmVolume: number;
  videoVolume: number;
}

/** useAudioMixer 返回值 */
export interface UseAudioMixerReturn {
  play: () => Promise<void>;
  pause: () => void;
  seek: (time: number) => void;
  isPlaying: boolean;
  currentTime: number;
  videoDuration: number;
  bgmDuration: number;
  /** 视频元数据与 BGM 解码均就绪 */
  isReady: boolean;
  /** 至少一个视频片段时长已就绪，可顺序预览 */
  isVideoReady: boolean;
  /** 当前预览播放的片段索引 */
  activeClipIndex: number;
  /** 当前片段 blob URL */
  activeClipUrl: string | null;
}

/** BGM 时间轴拖动 hook 入参 */
export interface UseBgmTimelineDragOptions {
  pxPerSec: number;
  videoDuration: number;
  bgmDuration: number;
  bgmOffset: number;
  onOffsetChange: (offset: number) => void;
  disabled?: boolean;
}
