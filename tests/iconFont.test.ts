import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { glyphMap } from '../src/components/icons/glyphMap';
import iconFont from '../src/components/icons/iconFont.json';

const root = path.resolve(__dirname, '..');
const font = readFileSync(path.join(root, 'src/assets/fonts/TablerIcons.ttf'));

function table(tag: string): number {
  const count = font.readUInt16BE(4);
  for (let index = 0; index < count; index += 1) {
    const record = 12 + index * 16;
    if (font.toString('latin1', record, record + 4) === tag)
      return font.readUInt32BE(record + 8);
  }
  throw new Error(`字体里没有 ${tag} 表`);
}

/** 读 cmap 的 format 4 子表，返回编码到字形序号的对应。 */
function characterMap(): Map<number, number> {
  const cmap = table('cmap');
  const map = new Map<number, number>();
  for (let index = 0; index < font.readUInt16BE(cmap + 2); index += 1) {
    const start = cmap + font.readUInt32BE(cmap + 4 + index * 8 + 4);
    if (font.readUInt16BE(start) !== 4) continue;
    const size = font.readUInt16BE(start + 6);
    const ends = start + 14;
    const starts = ends + size + 2;
    const deltas = starts + size;
    const offsets = deltas + size;
    for (let segment = 0; segment < size; segment += 2) {
      const first = font.readUInt16BE(starts + segment);
      const last = font.readUInt16BE(ends + segment);
      const delta = font.readUInt16BE(deltas + segment);
      const offset = font.readUInt16BE(offsets + segment);
      for (let code = first; code <= last && code !== 0xffff; code += 1) {
        const glyph =
          offset === 0
            ? code
            : font.readUInt16BE(
                offsets + segment + offset + (code - first) * 2,
              );
        map.set(code, (glyph + delta) & 0xffff);
      }
    }
  }
  return map;
}

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sources(file);
    return /\.tsx$/.test(entry.name) ? [readFileSync(file, 'utf8')] : [];
  });
}

test('图标清单、名称表和字体文件一致', () => {
  expect(Object.keys(glyphMap)).toEqual(iconFont.names);
  const characters = characterMap();
  const missing = Object.entries(glyphMap).filter(
    ([, code]) => !characters.get(code),
  );
  expect(missing).toEqual([]);
  expect(new Set(Object.values(glyphMap)).size).toBe(iconFont.names.length);
});

test('图标都在私用区，不会被当成别的文字排版', () => {
  for (const code of Object.values(glyphMap)) {
    expect(code).toBeGreaterThanOrEqual(0xe000);
    expect(code).toBeLessThanOrEqual(0xf8ff);
  }
});

test('行高正好等于字号，图标在方框里居中', () => {
  const unitsPerEm = font.readUInt16BE(table('head') + 18);
  const hhea = table('hhea');
  const ascent = font.readInt16BE(hhea + 4);
  const descent = font.readInt16BE(hhea + 6);
  expect(ascent - descent + font.readInt16BE(hhea + 8)).toBe(unitsPerEm);
});

test('页面里写的图标名都有', () => {
  const names = sources(path.join(root, 'src')).flatMap((source) =>
    [...source.matchAll(/<(?:Icon|ThemedIcon)\b[^>]*?\bname="([^"]+)"/g)].map(
      (match) => match[1],
    ),
  );
  expect(names.length).toBeGreaterThan(0);
  expect(names.filter((name) => !(name in glyphMap))).toEqual([]);
});
