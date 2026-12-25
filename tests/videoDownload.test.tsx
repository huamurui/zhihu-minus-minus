import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as MediaLibrary from 'expo-media-library/legacy';
import { Alert } from 'react-native';
import {
  useVideoDownloads,
  type VideoDownloadRequest,
} from '../src/features/video/useVideoDownloads';
import { VideoDownloadButton } from '../src/features/video/VideoDownloadButton';
import {
  describeDirectory,
  videoFileName,
} from '../src/features/video/videoFile';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { showToast } from '../src/utils/toast';

interface MockTask {
  url: string;
  file: { uri: string };
  progress: (data: { bytesWritten: number; totalBytes: number }) => void;
  signal: AbortSignal;
  finish: () => void;
  fail: (error: Error) => void;
}

const mockTasks: MockTask[] = [];
/** 临时文件和指定目录里的文件都记在这里：地址 → 字节数。 */
const mockFiles = new Map<string, number>();
const VIDEO_BYTES = 5_000_000;
const mockDirectories = new Set<string>();
/** 目录里的文件每次写完关闭，系统就按当时看到的大小登记一次。 */
const mockListedSizes: number[] = [];
/** 安卓上取消时，下载有时既不成功也不报错，永远等不到结果。 */
let mockSilentCancel = false;
/** 每往指定目录写完一块就调用。 */
let mockOnWrite: () => void = () => {};
/** 写到这么多字节时报错，模拟空间不够。 */
let mockWriteLimit = Number.POSITIVE_INFINITY;

jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) =>
    parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class MockFile {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    get size() {
      return mockFiles.get(this.uri) ?? 0;
    }
    open(mode: string) {
      const { uri } = this;
      let offset = 0;
      return {
        readBytes: async (length: number) => {
          const left = (mockFiles.get(uri) ?? 0) - offset;
          const chunk = new Uint8Array(Math.max(0, Math.min(length, left)));
          offset += chunk.length;
          return chunk;
        },
        writeBytes: async (bytes: Uint8Array) => {
          const written = (mockFiles.get(uri) ?? 0) + bytes.length;
          if (written > mockWriteLimit) throw new Error(`no space: ${uri}`);
          mockFiles.set(uri, written);
          mockOnWrite();
        },
        close: () => {
          if (mode === 'r') return;
          // 刚写完就登记时，系统看到的还是旧大小；晚一点再登记才对。
          mockListedSizes.push(mode === 'w' ? 0 : (mockFiles.get(uri) ?? 0));
        },
      };
    }
    static createDownloadTask(
      url: string,
      file: { uri: string },
      options: {
        onProgress: MockTask['progress'];
        signal: AbortSignal;
      },
    ) {
      return {
        downloadAsync: () =>
          new Promise((resolve, reject) => {
            options.signal.addEventListener('abort', () => {
              if (!mockSilentCancel) reject(new Error('aborted'));
            });
            mockFiles.set(file.uri, VIDEO_BYTES);
            mockTasks.push({
              url,
              file,
              progress: options.onProgress,
              signal: options.signal,
              finish: () => resolve(file),
              fail: reject,
            });
          }),
      };
    }
  }
  class MockDirectory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockDirectories.has(this.uri);
    }
    create() {
      mockDirectories.add(this.uri);
    }
    delete() {
      mockDirectories.delete(this.uri);
      for (const uri of mockFiles.keys())
        if (uri.startsWith(`${this.uri}/`)) mockFiles.delete(uri);
    }
    createFile(name: string) {
      // 系统遇到重名会自己加编号，不会覆盖。
      let file = new MockFile(this.uri, name);
      for (let index = 1; file.exists; index += 1)
        file = new MockFile(this.uri, name.replace('.', ` (${index}).`));
      mockFiles.set(file.uri, 0);
      return file;
    }
  }
  return {
    File: MockFile,
    Directory: MockDirectory,
    FileMode: { ReadOnly: 'r', WriteOnly: 'w', Append: 'wa' },
    Paths: { cache: { uri: 'file:///cache' } },
  };
});
jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));
jest.mock('react-native-gesture-handler', () => ({
  Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: View, Path: View };
});
jest.mock('../src/components/ThemedLoadingIndicator', () => ({
  ThemedLoadingIndicator: () => null,
}));
jest.mock('../src/utils/toast', () => ({ showToast: jest.fn() }));

const FOLDER =
  'content://com.android.externalstorage.documents/tree/primary%3AMovies%2F%E7%9F%A5%E4%B9%8E';
const REQUEST: VideoDownloadRequest = {
  key: 'lens:42',
  title: '猫的一天',
  sources: [
    { url: 'https://video.example/a.m3u8?sign=1', format: 'hls' },
    { url: 'https://video.example/a.mp4?sign=1', format: 'mp4' },
  ],
};
const saveToLibrary = jest.mocked(MediaLibrary.saveToLibraryAsync);
const requestPermission = jest.mocked(MediaLibrary.requestPermissionsAsync);
const toast = jest.mocked(showToast);
const status = () => useVideoDownloads.getState().tasks[REQUEST.key];
const start = () => useVideoDownloads.getState().start(REQUEST);
const tempFiles = () =>
  [...mockFiles.keys()].filter((uri) => uri.startsWith('file:///cache'));

beforeEach(() => {
  jest.clearAllMocks();
  mockTasks.length = 0;
  mockListedSizes.length = 0;
  mockFiles.clear();
  mockDirectories.clear();
  mockDirectories.add(FOLDER);
  mockWriteLimit = Number.POSITIVE_INFINITY;
  mockSilentCancel = false;
  mockOnWrite = () => {};
  requestPermission.mockResolvedValue({ granted: true } as never);
  useVideoDownloads.setState({ tasks: {} });
  useSettingsStore.setState({ videoDirectory: null });
});

describe('文件名', () => {
  test('用标题命名，去掉文件系统不认的字符', () => {
    expect(
      videoFileName('A/B:C*?"<>|\\ 真的吗？\n', 'https://v.example/x'),
    ).toBe('A B C 真的吗？.mp4');
  });

  test('标题太长时截短，不把表情切成半个', () => {
    const name = videoFileName('😀'.repeat(200), 'https://v.example/x.mp4');
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
    expect(name).toMatch(/^(😀)+\.mp4$/u);
  });

  test('没有标题，或标题只剩点号时，用固定名字', () => {
    expect(videoFileName(undefined, 'https://v.example/x')).toBe(
      '知乎视频.mp4',
    );
    expect(videoFileName(' ..', 'https://v.example/x')).toBe('知乎视频.mp4');
  });

  test('保留原来的视频格式', () => {
    expect(videoFileName('猫', 'https://v.example/x.WEBM?sign=1')).toBe(
      '猫.webm',
    );
  });
});

describe('目录名', () => {
  test.each([
    [FOLDER, 'Movies/知乎'],
    [
      'content://com.android.externalstorage.documents/tree/1A2B-3C4D%3AVideo',
      '存储卡/Video',
    ],
    [
      'content://com.android.externalstorage.documents/tree/primary%3A',
      '内部存储',
    ],
    ['content://com.example.cloud/tree/abc123', '指定目录'],
    ['content://broken/tree/%E0%A4%A', '指定目录'],
  ])('%s', (uri, label) => {
    expect(describeDirectory(uri)).toBe(label);
  });
});

describe('下载', () => {
  test('默认存进相册：选能直接保存的那一路，下完再放进去', async () => {
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    expect(mockTasks[0].url).toBe('https://video.example/a.mp4?sign=1');
    mockTasks[0].progress({ bytesWritten: 30, totalBytes: 120 });
    expect(status()).toEqual({ phase: 'downloading', fraction: 0.25 });
    expect(saveToLibrary).not.toHaveBeenCalled();

    await act(async () => {
      mockTasks[0].finish();
      await done;
    });
    expect(requestPermission).toHaveBeenCalledWith(true, ['video']);
    expect(saveToLibrary.mock.calls[0][0]).toMatch(/\/猫的一天\.mp4$/);
    expect(toast).toHaveBeenLastCalledWith('视频已保存到相册');
    expect(status()).toEqual({ phase: 'saved' });
    expect(tempFiles()).toEqual([]);
  });

  test('指定了目录就存到那里，不碰相册', async () => {
    useSettingsStore.setState({ videoDirectory: FOLDER });
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    // 下完整之前，用户的目录里不该出现文件。
    expect(mockFiles.has(`${FOLDER}/猫的一天.mp4`)).toBe(false);
    await act(async () => {
      mockTasks[0].finish();
      await done;
    });
    expect(mockFiles.get(`${FOLDER}/猫的一天.mp4`)).toBe(VIDEO_BYTES);
    // 相册和文件管理里显示的大小以最后一次登记为准。
    expect(mockListedSizes.at(-1)).toBe(VIDEO_BYTES);
    expect(saveToLibrary).not.toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
    expect(toast).toHaveBeenLastCalledWith('视频已保存到 Movies/知乎');
    expect(tempFiles()).toEqual([]);
  });

  test('目录里有同名文件时另存一份，不覆盖原来的', async () => {
    useSettingsStore.setState({ videoDirectory: FOLDER });
    mockFiles.set(`${FOLDER}/猫的一天.mp4`, 7);
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(async () => {
      mockTasks[0].finish();
      await done;
    });
    expect(mockFiles.get(`${FOLDER}/猫的一天.mp4`)).toBe(7);
    expect(mockFiles.get(`${FOLDER}/猫的一天 (1).mp4`)).toBe(VIDEO_BYTES);
  });

  test('目录被删掉或收回授权时改存相册，并说明原因', async () => {
    useSettingsStore.setState({ videoDirectory: FOLDER });
    mockDirectories.delete(FOLDER);
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(async () => {
      mockTasks[0].finish();
      await done;
    });
    expect(saveToLibrary).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenLastCalledWith(
      '指定的目录用不了，视频已改存到相册',
      'long',
    );
  });

  test('写进目录时失败，不留下半个文件，也改存相册', async () => {
    useSettingsStore.setState({ videoDirectory: FOLDER });
    mockFiles.set(`${FOLDER}/猫的一天.mp4`, 7);
    mockWriteLimit = 3_000_000;
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(async () => {
      mockTasks[0].finish();
      await done;
    });
    // 目录里原来的同名文件不能动。
    expect([...mockFiles].filter(([uri]) => uri.startsWith(FOLDER))).toEqual([
      [`${FOLDER}/猫的一天.mp4`, 7],
    ]);
    expect(saveToLibrary).toHaveBeenCalledTimes(1);
  });

  test('没有相册权限时说清楚，不算保存成功', async () => {
    requestPermission.mockResolvedValue({ granted: false } as never);
    await act(async () => {
      await start();
    });
    // 没权限就不必先下载一遍。
    expect(mockTasks).toHaveLength(0);
    expect(toast).toHaveBeenLastCalledWith('没有相册权限，无法保存视频');
    expect(status()).toBeUndefined();
  });

  test('下载失败会提示，不带视频地址，可以再点一次', async () => {
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(async () => {
      mockTasks[0].fail(new Error('https://video.example/a.mp4?sign=1'));
      await done;
    });
    expect(toast).toHaveBeenLastCalledWith('视频下载失败，请重试');
    expect(JSON.stringify(toast.mock.calls)).not.toContain('sign=1');
    expect(status()).toBeUndefined();
    expect(tempFiles()).toEqual([]);
    const again = start();
    await waitFor(() => expect(mockTasks).toHaveLength(2));
    await act(async () => {
      mockTasks[1].finish();
      await again;
    });
    expect(saveToLibrary).toHaveBeenCalledTimes(1);
  });

  test('同一个视频下载中再点，不会下两份', async () => {
    const done = start();
    void start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    void start();
    await act(async () => {
      mockTasks[0].finish();
      await done;
    });
    expect(mockTasks).toHaveLength(1);
    expect(saveToLibrary).toHaveBeenCalledTimes(1);
  });

  test('取消后停下来，清掉下到一半的文件', async () => {
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(async () => {
      useVideoDownloads.getState().cancel(REQUEST.key);
      await done;
    });
    expect(mockTasks[0].signal.aborted).toBe(true);
    expect(status()).toBeUndefined();
    expect(tempFiles()).toEqual([]);
    expect(toast).toHaveBeenLastCalledWith('已停止下载');
  });

  test('系统的下载一直不回话，也能停下来并清理', async () => {
    mockSilentCancel = true;
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(async () => {
      useVideoDownloads.getState().cancel(REQUEST.key);
      await done;
    });
    expect(status()).toBeUndefined();
    expect(tempFiles()).toEqual([]);
    expect(toast).toHaveBeenLastCalledWith('已停止下载');
  });

  test('正在写进目录时也能停，不留下半个文件，也不改存相册', async () => {
    useSettingsStore.setState({ videoDirectory: FOLDER });
    mockOnWrite = () => useVideoDownloads.getState().cancel(REQUEST.key);
    const done = start();
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(async () => {
      mockTasks[0].finish();
      await done;
    });
    expect([...mockFiles.keys()]).toEqual([]);
    expect(saveToLibrary).not.toHaveBeenCalled();
    expect(toast).toHaveBeenLastCalledWith('已停止下载');
  });

  test('只有分段播放的地址时，直接说明不能下载', async () => {
    await act(async () => {
      await useVideoDownloads
        .getState()
        .start({ ...REQUEST, sources: [REQUEST.sources[0]] });
    });
    expect(mockTasks).toHaveLength(0);
    expect(toast).toHaveBeenLastCalledWith('这个视频暂时不支持下载');
  });
});

describe('播放页上的下载按钮', () => {
  test('点了开始下载并显示进度，离开播放页也继续', async () => {
    const host = await render(<VideoDownloadButton request={REQUEST} />);
    await fireEvent.press(host.getByRole('button', { name: '下载视频' }));
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await act(() =>
      mockTasks[0].progress({ bytesWritten: 30, totalBytes: 120 }),
    );
    expect(host.getByText('25%')).toBeTruthy();
    await host.unmount();
    expect(mockTasks[0].signal.aborted).toBe(false);
    mockTasks[0].finish();
    await waitFor(() => expect(saveToLibrary).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(status()).toEqual({ phase: 'saved' }));
  });

  test('下载中再点先确认，确认了才停', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const host = await render(<VideoDownloadButton request={REQUEST} />);
    await fireEvent.press(host.getByRole('button', { name: '下载视频' }));
    await waitFor(() => expect(mockTasks).toHaveLength(1));
    await fireEvent.press(host.getByRole('button', { name: /下载中/ }));
    expect(mockTasks[0].signal.aborted).toBe(false);
    const stop = alert.mock.calls[0][2]?.find(({ text }) => text === '停止');
    await act(async () => stop?.onPress?.());
    expect(mockTasks[0].signal.aborted).toBe(true);
    alert.mockRestore();
  });
});
