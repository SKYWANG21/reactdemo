/**
 * AudioEditor 页面入口
 *
 * 功能流程：上传多个视频（按序拼接）→ 上传 BGM → 拖动 BGM 时间轴 → 调节音量 → 实时预览混音
 *
 * 架构说明：
 * - 媒体文件以 File + blob URL 暂存于浏览器内存
 * - VideoPreview 负责画面；useAudioMixer 负责多片段顺序播放与 Web Audio 混音
 * - VideoTimelineTrack 展示拼接后的视频轨；BgmTimelineEditor 控制 bgmOffset
 */
import React, { useCallback, useEffect, useRef, useState } from "react";

import BgmTimelineEditor from "./components/BgmTimelineEditor";
import MediaUploadSection from "./components/MediaUploadSection";
import PlaybackControls from "./components/PlaybackControls";
import VideoPreview from "./components/VideoPreview";
import VideoTimelineTrack from "./components/VideoTimelineTrack";
import VolumeControls from "./components/VolumeControls";
import { useAudioMixer, useObjectUrl, useVideoClips } from "./hooks";
import { clampBgmOffset } from "./utils";

export default function AudioEditor() {
  const videoRef = useRef<HTMLVideoElement>(null);

  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [bgmFile, setBgmFile] = useState<File | null>(null);
  const [bgmOffset, setBgmOffset] = useState(0);
  const [bgmVolume, setBgmVolume] = useState(0.8);
  const [videoVolume, setVideoVolume] = useState(1);

  const clips = useVideoClips(videoFiles);
  const bgmUrl = useObjectUrl(bgmFile);

  const mixer = useAudioMixer({
    videoRef,
    clips,
    bgmBlobUrl: bgmUrl,
    bgmOffset,
    bgmVolume,
    videoVolume,
  });

  // buildExportPayload(videoFiles, bgmFile, bgmOffset, bgmVolume, videoVolume, clips)
  // 见 utils.buildExportPayload，供后续 POST 至 ffmpeg 服务

  useEffect(() => {
    if (mixer.videoDuration <= 0 || mixer.bgmDuration <= 0) {
      return;
    }
    setBgmOffset((prev) =>
      clampBgmOffset(prev, mixer.videoDuration, mixer.bgmDuration),
    );
  }, [mixer.videoDuration, mixer.bgmDuration]);

  const handleVideoSelect = useCallback((files: File[]) => {
    setVideoFiles((prev) => [...prev, ...files]);
    setBgmOffset(0);
  }, []);

  const handleBgmSelect = useCallback((file: File) => {
    setBgmFile(file);
    setBgmOffset(0);
  }, []);

  const handleBgmOffsetChange = useCallback((offset: number) => {
    setBgmOffset(offset);
  }, []);

  const timelineDisabled =
    clips.length === 0 ||
    !bgmUrl ||
    mixer.videoDuration <= 0 ||
    mixer.bgmDuration <= 0;

  const clipLabel =
    clips.length > 0
      ? `片段 ${mixer.activeClipIndex + 1} / ${clips.length}`
      : null;

  return (
    <div className="w-full flex flex-col gap-6 p-4">
      <header>
        <h1 className="text-xl font-semibold mb-1">视频 BGM 编辑器</h1>
        <p className="text-sm text-gray-500">
          上传多个视频按顺序拼接，再添加背景音乐，调节音量后实时预览。
        </p>
      </header>

      <MediaUploadSection
        videoFiles={videoFiles}
        bgmFileName={bgmFile?.name ?? null}
        onVideoSelect={handleVideoSelect}
        onBgmSelect={handleBgmSelect}
      />

      <VideoPreview
        ref={videoRef}
        src={mixer.activeClipUrl}
        clipLabel={clipLabel}
      />

      <VideoTimelineTrack
        clips={clips}
        totalDuration={mixer.videoDuration}
        currentTime={mixer.currentTime}
        activeClipIndex={mixer.activeClipIndex}
      />

      <BgmTimelineEditor
        bgmBlobUrl={bgmUrl}
        videoDuration={mixer.videoDuration}
        bgmDuration={mixer.bgmDuration}
        bgmOffset={bgmOffset}
        currentTime={mixer.currentTime}
        disabled={timelineDisabled}
        onOffsetChange={handleBgmOffsetChange}
      />

      <VolumeControls
        videoVolume={videoVolume}
        bgmVolume={bgmVolume}
        disabled={!mixer.isVideoReady}
        onVideoVolumeChange={setVideoVolume}
        onBgmVolumeChange={setBgmVolume}
      />

      <PlaybackControls
        isPlaying={mixer.isPlaying}
        currentTime={mixer.currentTime}
        duration={mixer.videoDuration}
        isReady={mixer.isVideoReady}
        onPlay={mixer.play}
        onPause={mixer.pause}
        onSeek={mixer.seek}
      />
    </div>
  );
}
