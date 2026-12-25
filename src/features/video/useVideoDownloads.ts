import { create } from 'zustand';
import { showToast } from '@/utils/toast';
import { saveVideo, VideoSaveError, type VideoSaveFailure } from './saveVideo';

export interface VideoDownloadRequest {
  /** 同一个视频只下一份，用它来认。 */
  key: string;
  title?: string;
  sources: readonly { url: string; format: 'mp4' | 'hls' }[];
}

export type VideoDownloadTask =
  /** fraction 为 null 表示还不知道总大小。 */
  { phase: 'downloading'; fraction: number | null } | { phase: 'saved' };

const SAVED_HINT_MS = 3000;
const FAILURE_TEXT: Record<VideoSaveFailure, string> = {
  permission: '没有相册权限，无法保存视频',
  download: '视频下载失败，请重试',
  save: '视频保存失败，请重试',
};
const controllers = new Map<string, AbortController>();

interface VideoDownloads {
  tasks: Record<string, VideoDownloadTask | undefined>;
  start: (request: VideoDownloadRequest) => Promise<void>;
  cancel: (key: string) => void;
}

/** 放在页面外面，离开播放页后下载继续。 */
export const useVideoDownloads = create<VideoDownloads>((set) => {
  const update = (key: string, task: VideoDownloadTask | undefined) =>
    set(({ tasks }) => ({ tasks: { ...tasks, [key]: task } }));

  return {
    tasks: {},
    start: async ({ key, title, sources }) => {
      if (controllers.has(key)) return;
      // 分段播放的地址是一串小文件，不能直接存成一个视频。
      const source = sources.find(({ format }) => format === 'mp4');
      if (!source) {
        showToast('这个视频暂时不支持下载');
        return;
      }
      const controller = new AbortController();
      controllers.set(key, controller);
      update(key, { phase: 'downloading', fraction: null });
      try {
        const location = await saveVideo(source.url, title, {
          signal: controller.signal,
          onProgress: (fraction) => {
            if (!controller.signal.aborted)
              update(key, { phase: 'downloading', fraction });
          },
        });
        update(key, { phase: 'saved' });
        setTimeout(() => {
          if (!controllers.has(key)) update(key, undefined);
        }, SAVED_HINT_MS);
        if (location.kind === 'directory')
          showToast(`视频已保存到 ${location.label}`);
        else if (location.fellBack)
          showToast('指定的目录用不了，视频已改存到相册', 'long');
        else showToast('视频已保存到相册');
      } catch (error) {
        update(key, undefined);
        showToast(
          controller.signal.aborted
            ? '已停止下载'
            : FAILURE_TEXT[
                error instanceof VideoSaveError ? error.reason : 'save'
              ],
        );
      } finally {
        controllers.delete(key);
      }
    },
    cancel: (key) => controllers.get(key)?.abort(),
  };
});
