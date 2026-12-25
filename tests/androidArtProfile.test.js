const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

jest.mock('@expo/config-plugins', () => ({
  withDangerousMod: (config, [platform, action]) => {
    if (platform !== 'android') throw new Error(`unexpected ${platform}`);
    return action(config);
  },
}));

const withAndroidArtProfile = require('../plugins/withAndroidArtProfile');

let root;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'art-profile-'));
  fs.mkdirSync(path.join(root, 'app/src/main'), { recursive: true });
});
afterEach(() => fs.rmSync(root, { recursive: true }));

async function prebuild() {
  await withAndroidArtProfile({ modRequest: { platformProjectRoot: root } });
  return fs.readFileSync(
    path.join(root, 'app/src/main/baseline-prof.txt'),
    'utf8',
  );
}

test('the packaged profile covers the code that opens a page', async () => {
  const rules = (await prebuild()).trimEnd().split('\n');
  for (const name of [
    'com/facebook/react/',
    'com/swmansion/reanimated/',
    'com/zhihuminus/',
    'expo/modules/kotlin/',
  ]) {
    expect(rules.some((rule) => rule.startsWith(`HSPL${name}`))).toBe(true);
    expect(rules.some((rule) => rule.startsWith(`L${name}`))).toBe(true);
  }
  // 一行写错，整个安装包就编不出来。
  for (const rule of rules) {
    expect(rule).toMatch(/^(HSPL[\w/]+\*\*->\*\*\(\*\*\)\*\*|L[\w/]+\*\*;)$/);
  }
});

test('repeated prebuilds write the same profile', async () => {
  const first = await prebuild();
  expect(await prebuild()).toBe(first);
});
