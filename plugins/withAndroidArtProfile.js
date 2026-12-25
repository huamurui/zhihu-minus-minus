const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// 安装包自带的编译清单默认只有 androidx 的代码。打开页面要用的框架和本项目原生
// 模块不在里面，装好后头几次运行边解释边跑，第一次点开回答明显更慢。
const PACKAGES = [
  'com/bumptech/glide',
  'com/facebook/hermes',
  'com/facebook/react',
  'com/facebook/yoga',
  'com/horcrux/svg',
  'com/swmansion/gesturehandler',
  'com/swmansion/reanimated',
  'com/swmansion/rnscreens',
  'com/swmansion/worklets',
  'com/zhihuminus',
  'expo/modules/core',
  'expo/modules/image',
  'expo/modules/kotlin',
];
const RULES = PACKAGES.flatMap((name) => [
  `HSPL${name}/**->**(**)**`,
  `L${name}/**;`,
]).join('\n');

module.exports = function withAndroidArtProfile(config) {
  return withDangerousMod(config, [
    'android',
    (androidConfig) => {
      const main = path.join(
        androidConfig.modRequest.platformProjectRoot,
        'app/src/main',
      );
      fs.writeFileSync(path.join(main, 'baseline-prof.txt'), `${RULES}\n`);
      return androidConfig;
    },
  ]);
};
