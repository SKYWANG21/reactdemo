import React from "react";

import type { VideoClip } from "../types";
import { PX_PER_SEC } from "../types";
import { buildTimelineTicks, formatTime, getClipStartTime } from "../utils";

interface VideoTimelineTrackProps {
  clips: VideoClip[];
  totalDuration: number;
  currentTime: number;
  activeClipIndex: number;
  pxPerSec?: number;
}

/**
 * 视频轨：按顺序展示拼接后的多个视频片段。
 */
export default function VideoTimelineTrack({
  clips,
  totalDuration,
  currentTime,
  activeClipIndex,
  pxPerSec = PX_PER_SEC,
}: VideoTimelineTrackProps) {
  if (clips.length === 0 || totalDuration <= 0) {
    return (
      <section className="w-full">
        <p className="text-gray-400 text-sm text-center py-6 border border-gray-200 rounded bg-gray-50">
          请先上传视频以查看视频轨
        </p>
      </section>
    );
  }

  const trackWidthPx = Math.max(totalDuration * pxPerSec, pxPerSec);
  const playheadLeftPx = currentTime * pxPerSec;
  const ticks = buildTimelineTicks(totalDuration);

  return (
    <section className="w-full flex flex-col gap-2">
      <p className="text-sm text-gray-600">
        视频轨（按上传顺序拼接，共 {clips.length} 段）
      </p>

      <div className="w-full overflow-hidden border border-gray-200 rounded bg-gray-50 px-4 py-3">
        <div
          className="relative w-full overflow-hidden"
          style={{ minHeight: 88 }}
        >
          <div className="absolute top-0 bottom-0 left-0 w-px bg-gray-400 pointer-events-none z-10" />

          <div
            className="relative h-6 border-b border-gray-300 mb-1 overflow-hidden"
            style={{ width: trackWidthPx }}
          >
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute text-xs text-gray-500 -translate-x-1/2"
                style={{ left: tick * pxPerSec }}
              >
                {formatTime(tick)}
              </span>
            ))}
          </div>

          <div
            className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none z-10"
            style={{ left: playheadLeftPx }}
          />

          <div
            className="relative h-12 mt-1"
            style={{ width: trackWidthPx }}
          >
            {clips.map((clip, index) => {
              const leftPx = getClipStartTime(clips, index) * pxPerSec;
              const widthPx = Math.max(clip.duration * pxPerSec, pxPerSec * 0.5);
              const isActive = index === activeClipIndex;

              return (
                <div
                  key={clip.id}
                  className={`absolute top-0 h-full border rounded overflow-hidden flex items-center px-2 text-xs truncate ${
                    isActive
                      ? "bg-emerald-100 border-emerald-400 text-emerald-900"
                      : "bg-emerald-50 border-emerald-200 text-emerald-800"
                  }`}
                  style={{ left: leftPx, width: widthPx }}
                  title={clip.file.name}
                >
                  <span className="truncate">
                    {index + 1}. {clip.file.name}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
