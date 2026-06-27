import { Button } from "@material-ui/core";
import React, { useRef } from "react";

interface MediaUploadSectionProps {
  videoFiles: File[];
  bgmFileName: string | null;
  onVideoSelect: (files: File[]) => void;
  onBgmSelect: (file: File) => void;
}

/**
 * 媒体上传区：支持多次追加视频与选择 BGM。
 * 文件仅暂存于内存（由父组件持有 File 并生成 blob URL），不上传服务器。
 */
export default function MediaUploadSection({
  videoFiles,
  bgmFileName,
  onVideoSelect,
  onBgmSelect,
}: MediaUploadSectionProps) {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const bgmInputRef = useRef<HTMLInputElement>(null);

  const handleVideoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files;
    if (selected && selected.length > 0) {
      onVideoSelect(Array.from(selected));
    }
    event.target.value = "";
  };

  const handleBgmChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onBgmSelect(file);
    }
    event.target.value = "";
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            multiple
            className="hidden"
            onChange={handleVideoChange}
          />
          <Button
            variant="contained"
            color="primary"
            onClick={() => videoInputRef.current?.click()}
          >
            上传视频
          </Button>
          <span className="text-sm text-gray-600">
            {videoFiles.length > 0
              ? `已选 ${videoFiles.length} 个视频（按顺序拼接）`
              : "未选择视频"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={bgmInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={handleBgmChange}
          />
          <Button
            variant="contained"
            color="secondary"
            onClick={() => bgmInputRef.current?.click()}
          >
            上传 BGM
          </Button>
          <span className="text-sm text-gray-600">
            {bgmFileName ?? "未选择 BGM"}
          </span>
        </div>
      </div>

      {videoFiles.length > 0 && (
        <ul className="text-sm text-gray-600 border border-gray-200 rounded divide-y divide-gray-100">
          {videoFiles.map((file, index) => (
            <li key={`${index}-${file.name}-${file.lastModified}`} className="px-3 py-2">
              {index + 1}. {file.name}
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-gray-400">
        可多次点击上传或一次多选，视频将按选择顺序追加拼接。时长加载完成后可在时间轴预览。
      </p>
    </section>
  );
}
