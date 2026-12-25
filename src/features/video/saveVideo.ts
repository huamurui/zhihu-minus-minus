import { Directory, File, FileMode, Paths } from 'expo-file-system';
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

const COPY_CHUNK_BYTES = 1024 * 1024;
const LISTING_DELAY_MS = 1000;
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

/**
 * 系统在文件关闭时登记它的大小，大文件刚写完时读到的往往还是旧值，相册里
 * 显示的大小就不对。等它落盘后再开关一次，让系统重新登记；内容不变。
 */
async function refreshListing(file: File) {
  await new Promise((resolve) => setTimeout(resolve, LISTING_DELAY_MS));
  try {
    file.open(FileMode.Append).close();
  } catch {
    // 视频已经完整保存，登记不上只影响显示的大小。
  }
}

/**
 * 不用系统的整份复制：它遇到已存在的文件会先删掉再写，而这种目录里的文件
 * 删掉后就不能按原地址写了。这里先建好文件（重名时系统自己加编号），
 * 再一块一块写。
 */
async function copyInto(
  directory: Directory,
  file: File,
  name: string,
  signal: AbortSignal,
) {
  let target: File | undefined;
  try {
    target = directory.createFile(name, videoMimeType(name));
    const input = file.open(FileMode.ReadOnly);
    try {
      const output = target.open(FileMode.WriteOnly);
      try {
        for (;;) {
          const chunk = await input.readBytes(COPY_CHUNK_BYTES);
          if (signal.aborted) throw new VideoSaveError('download');
          if (chunk.length === 0) break;
          await output.writeBytes(chunk);
        }
      } finally {
        output.close();
      }
    } finally {
      input.close();
    }
    await refreshListing(target);
    return true;
  } catch {
    try {
      target?.delete();
    } catch {
      // 目录已经用不了，删不掉也做不了更多。
    }
    if (signal.aborted) throw new VideoSaveError('download');
    return false;
  }
}

/**
 * 安卓上取消时，系统的下载有时既不成功也不报错，所以不能只等它的结果。
 */
function untilAborted(
  download: Promise<File | null>,
  signal: AbortSignal,
): Promise<File | null> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new Error('aborted'));
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop);
    download
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', stop));
  });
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
      const task = File.createDownloadTask(url, file, {
        signal: options.signal,
        onProgress: ({ bytesWritten, totalBytes }) => {
          if (totalBytes > 0)
            options.onProgress(Math.min(1, bytesWritten / totalBytes));
        },
      });
      const downloaded = await untilAborted(
        task.downloadAsync(),
        options.signal,
      );
      if (!downloaded) throw new Error('paused');
    } catch {
      // 原始错误里可能带着签名地址，不往外传。
      throw new VideoSaveError('download');
    }
    if (options.signal.aborted) throw new VideoSaveError('download');
    if (directory && (await copyInto(directory, file, name, options.signal)))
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
