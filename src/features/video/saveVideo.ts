import { Directory, File, Paths } from 'expo-file-system';
import { useSettingsStore } from '@/store/useSettingsStore';
import { describeDirectory, videoFileName, videoMimeType } from './videoFile';

export type VideoSaveFailure = 'permission' | 'download' | 'save';

export class VideoSaveError extends Error {
  constructor(readonly reason: VideoSaveFailure) {
    super(reason);
  }
}

/** 存到了哪里；fellBack 表示指定的目录用不了，改存了相册。 */
export type SavedLocation =
  | { kind: 'album'; fellBack: boolean }
  | { kind: 'directory'; label: string };

let sequence = 0;

function library() {
  try {
    return require('expo-media-library/legacy') as typeof import('expo-media-library/legacy');
  } catch {
    throw new VideoSaveError('save');
  }
}

async function requireAlbumPermission(): Promise<void> {
  // 只申请写入，不需要读用户的照片和视频。
  const { granted } = await library().requestPermissionsAsync(true, ['video']);
  if (!granted) throw new VideoSaveError('permission');
}

function usableDirectory(uri: string | null): Directory | undefined {
  if (!uri) return undefined;
  try {
    const directory = new Directory(uri);
    return directory.exists ? directory : undefined;
  } catch {
    return undefined;
  }
}

async function copyInto(directory: Directory, file: File, name: string) {
  let target: File | undefined;
  try {
    target = directory.createFile(name, videoMimeType(name));
    await file.copy(target, { overwrite: true });
    return true;
  } catch {
    try {
      target?.delete();
    } catch {
      // 目录已经用不了，留不留得下都做不了更多。
    }
    return false;
  }
}

/**
 * 先下到应用自己的临时目录，完整了再放进相册或指定目录，
 * 中途失败时用户那边不会多出一个打不开的文件。
 */
export async function saveVideo(
  url: string,
  title: string | undefined,
  options: { signal: AbortSignal; onProgress: (fraction: number) => void },
): Promise<SavedLocation> {
  const wanted = useSettingsStore.getState().videoDirectory;
  const directory = usableDirectory(wanted);
  if (!directory) await requireAlbumPermission();

  const name = videoFileName(title, url);
  const temporary = new Directory(
    Paths.cache,
    `video-download-${Date.now()}-${++sequence}`,
  );
  try {
    const file = new File(temporary, name);
    try {
      temporary.create({ intermediates: true, idempotent: true });
      const downloaded = await File.createDownloadTask(url, file, {
        signal: options.signal,
        onProgress: ({ bytesWritten, totalBytes }) => {
          if (totalBytes > 0)
            options.onProgress(Math.min(1, bytesWritten / totalBytes));
        },
      }).downloadAsync();
      if (!downloaded) throw new Error('paused');
    } catch {
      // 原始错误里可能带着签名地址，不往外传。
      throw new VideoSaveError('download');
    }
    if (options.signal.aborted) throw new VideoSaveError('download');
    if (directory && (await copyInto(directory, file, name)))
      return { kind: 'directory', label: describeDirectory(directory.uri) };
    if (directory) await requireAlbumPermission();
    try {
      await library().saveToLibraryAsync(file.uri);
    } catch {
      throw new VideoSaveError('save');
    }
    return { kind: 'album', fellBack: wanted !== null };
  } finally {
    try {
      if (temporary.exists) temporary.delete();
    } catch {
      // 系统会自己清理缓存目录。
    }
  }
}
