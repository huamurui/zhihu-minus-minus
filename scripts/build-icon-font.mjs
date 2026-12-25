// 从 Tabler Icons 里取出用到的图标，生成 App 的图标字体和名称表。
// 图标清单在 src/components/icons/iconFont.json，改完后运行 npm run generate:icon-font。
// 依赖装在临时目录，不进 package.json。
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TABLER = '@tabler/icons-webfont@3.61.0';
const FONT_EDITOR = 'fonteditor-core@2.6.3';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceFile = path.join(root, 'src/components/icons/iconFont.json');
const glyphMapFile = path.join(root, 'src/components/icons/glyphMap.ts');
const fontDirectory = path.join(root, 'src/assets/fonts');

const FAMILY = 'tabler-icons';
// Tabler 按 1000 的方格画，占满 -100 到 900；行高正好等于字号，图标不会偏。
const ASCENT = 900;
const DESCENT = -100;
const CENTER = { x: 500, y: 400 };
const PRIVATE_USE = { first: 0xe000, last: 0xf8ff };

function parseGlyphs(css) {
  return new Map(
    [
      ...css.matchAll(
        /\.ti-([a-z0-9-]+):before\s*\{\s*content:\s*"\\([0-9a-f]+)"/g,
      ),
    ].map(([, name, code]) => [name, Number.parseInt(code, 16)]),
  );
}

/**
 * Tabler 的编码已经排出了私用区，落到阿拉伯文等文字里，系统会按那种文字
 * 排版。这些图标改放到私用区里 Tabler 没用的开头一段。
 */
function assignCodes(names, original) {
  const taken = new Set(original.values());
  let next = PRIVATE_USE.first;
  return new Map(
    names.map((name) => {
      const code = original.get(name);
      if (code >= PRIVATE_USE.first && code <= PRIVATE_USE.last)
        return [name, code];
      while (taken.has(next)) next += 1;
      next += 1;
      return [name, next - 1];
    }),
  );
}

function scaleGlyph(glyph, ratio) {
  for (const contour of glyph.contours) {
    for (const point of contour) {
      point.x = Math.round(CENTER.x + (point.x - CENTER.x) * ratio);
      point.y = Math.round(CENTER.y + (point.y - CENTER.y) * ratio);
    }
  }
}

function glyphMapSource(codes) {
  const rows = [...codes].map(([name, code]) => {
    const key = /^[a-z]+$/.test(name) ? name : `'${name}'`;
    return `  ${key}: 0x${code.toString(16)},`;
  });
  return `// 由 scripts/build-icon-font.mjs 生成，不要手改。
export const glyphMap = {
${rows.join('\n')}
} as const;
`;
}

const { names, scale } = JSON.parse(await readFile(sourceFile, 'utf8'));
const temporary = await mkdtemp(path.join(tmpdir(), 'icon-font-'));
try {
  await writeFile(path.join(temporary, 'package.json'), '{"private":true}');
  execFileSync(
    'npm',
    ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--silent']
      .concat(TABLER)
      .concat(FONT_EDITOR),
    {
      cwd: temporary,
      stdio: 'inherit',
      // Windows 上的 npm 是 npm.cmd，要经过 shell 才能运行。
      shell: process.platform === 'win32',
    },
  );
  const tabler = path.join(temporary, 'node_modules/@tabler/icons-webfont');
  const original = parseGlyphs(
    await readFile(path.join(tabler, 'dist/tabler-icons.css'), 'utf8'),
  );
  const missing = names.filter((name) => !original.has(name));
  if (missing.length > 0)
    throw new Error(`Tabler 里没有这些图标：${missing.join('、')}`);
  const codes = assignCodes(names, original);

  const { createFont } = createRequire(path.join(temporary, 'package.json'))(
    'fonteditor-core',
  );
  const font = createFont(
    await readFile(path.join(tabler, 'dist/fonts/tabler-icons.ttf')),
    { type: 'ttf', subset: names.map((name) => original.get(name)) },
  );
  const ttf = font.get();
  for (const name of names) {
    const glyph = ttf.glyf.find((item) =>
      item.unicode?.includes(original.get(name)),
    );
    if (!glyph) throw new Error(`字体里没有这个图标：${name}`);
    if (scale[name]) scaleGlyph(glyph, scale[name]);
    glyph.name = name;
    // 先标记，等全部找完再换编码，避免新旧编码撞在一起。
    glyph.target = codes.get(name);
  }
  for (const glyph of ttf.glyf) {
    if (glyph.target === undefined) continue;
    glyph.unicode = [glyph.target];
    delete glyph.target;
  }
  Object.assign(ttf.hhea, { ascent: ASCENT, descent: DESCENT, lineGap: 0 });
  Object.assign(ttf['OS/2'], {
    sTypoAscender: ASCENT,
    sTypoDescender: DESCENT,
    sTypoLineGap: 0,
    usWinAscent: ASCENT,
    usWinDescent: -DESCENT,
  });
  ttf.name.fontFamily = FAMILY;
  ttf.name.fullName = FAMILY;
  ttf.name.postScriptName = FAMILY;
  // 固定时间，图标没变时重新生成的文件也不变。
  ttf.head.created = new Date(0);
  ttf.head.modified = new Date(0);

  await writeFile(
    path.join(fontDirectory, 'TablerIcons.ttf'),
    font.write({ type: 'ttf', toBuffer: true }),
  );
  await writeFile(
    path.join(fontDirectory, 'TablerIcons-LICENSE.txt'),
    await readFile(path.join(tabler, 'LICENSE')),
  );
  await writeFile(glyphMapFile, glyphMapSource(codes));
  console.log(`已生成 ${names.length} 个图标。`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
