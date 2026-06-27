import { useEffect, useRef, useState } from "react";

import type { VideoClip } from "../types";
import { probeVideoDurationFromUrl } from "../utils";

/**
 * 将 File[] 转为带 blob URL 与时长信息的 VideoClip[]。
 * 仅支持 append-only：files 数组只增不减。
 */
export function useVideoClips(files: File[]) {
  const [clips, setClips] = useState<VideoClip[]>([]);
  const processedCountRef = useRef(0);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (files.length < processedCountRef.current) {
      processedCountRef.current = files.length;
      urlsRef.current.slice(files.length).forEach((url) => {
        URL.revokeObjectURL(url);
      });
      urlsRef.current = urlsRef.current.slice(0, files.length);
      setClips((prev) => prev.slice(0, files.length));
      return;
    }

    if (files.length === processedCountRef.current) {
      return;
    }

    const newFiles = files.slice(processedCountRef.current);
    const startIndex = processedCountRef.current;
    processedCountRef.current = files.length;

    let cancelled = false;

    const appendClips = async () => {
      for (let i = 0; i < newFiles.length; i++) {
        const file = newFiles[i];
        const globalIndex = startIndex + i;
        const url = URL.createObjectURL(file);
        urlsRef.current.push(url);

        let duration = 0;
        try {
          duration = await probeVideoDurationFromUrl(url);
        } catch (error) {
          console.error("[useVideoClips] 视频时长探测失败:", error);
        }

        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }

        const clip: VideoClip = {
          id: `${globalIndex}-${file.name}-${file.lastModified}`,
          file,
          url,
          duration,
        };

        setClips((prev) => [...prev, clip]);
      }
    };

    void appendClips();

    return () => {
      cancelled = true;
    };
  }, [files]);

  useEffect(() => {
    return () => {
      urlsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });
      urlsRef.current = [];
    };
  }, []);

  return clips;
}
