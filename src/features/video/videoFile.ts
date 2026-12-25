const FALLBACK_NAME = '知乎视频';
/** 文件名上限是 255 字节，留一些给系统重名时加的编号。 */
const MAX_NAME_BYTES = 200;
const MIME_TYPES = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
} as const;

type VideoExtension = keyof typeof MIME_TYPES;

function videoExtension(url: string): VideoExtension {
  const match = /\.(mp4|m4v|mov|webm)(?:[?#]|$)/i.exec(url);
  return (match?.[1].toLowerCase() as VideoExtension) ?? 'mp4';
}

function utf8Length(character: string): number {
  const code = character.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
}

export function videoFileName(title: string | undefined, url: string): string {
  const cleaned = (title ?? '')
    .replace(/[\p{Cc}\\/:*?"<>|]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '');
  let name = '';
  let bytes = 0;
  for (const character of cleaned) {
    bytes += utf8Length(character);
    if (bytes > MAX_NAME_BYTES) break;
    name += character;
  }
  return `${name.trim() || FALLBACK_NAME}.${videoExtension(url)}`;
}

export function videoMimeType(fileName: string): string {
  return MIME_TYPES[videoExtension(fileName)];
}

/** 把安卓目录授权的地址换成看得懂的路径，例如 Movies/知乎。 */
export function describeDirectory(uri: string): string {
  const fallback = '指定目录';
  if (!uri.startsWith('content://com.android.externalstorage.documents/'))
    return fallback;
  try {
    const id = decodeURIComponent(/\/tree\/([^/]+)/.exec(uri)?.[1] ?? '');
    const separator = id.indexOf(':');
    if (separator < 0) return fallback;
    const path = id.slice(separator + 1);
    if (id.startsWith('primary:')) return path || '内部存储';
    return path ? `存储卡/${path}` : '存储卡';
  } catch {
    return fallback;
  }
}
