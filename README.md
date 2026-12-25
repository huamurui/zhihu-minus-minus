<div align="center">

<img src="./src/assets/images/favicon.svg" width="96" alt="" />

# 知乎-- · Zhihu Minus Minus

[![CI](https://github.com/huamurui/zhihu-minus-minus/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/huamurui/zhihu-minus-minus/actions/workflows/ci.yml)
[![版本](https://img.shields.io/badge/version-v0.10.3-blue)](./package.json)
![平台](https://img.shields.io/badge/platform-Android%20%7C%20iOS-brightgreen)
[![许可证](https://img.shields.io/badge/license-GPL--3.0-blue)](./LICENSE)

一款轻量、无广告的第三方知乎客户端，支持 **Android 与 iOS**。

[**下载最新版**](https://github.com/huamurui/zhihu-minus-minus/releases/latest) · [安装指南](#安装指南) · [反馈问题](https://github.com/huamurui/zhihu-minus-minus/issues) · [开发文档](./docs/DEVELOPMENT.md)

</div>

> [!IMPORTANT]
> 本项目与知乎及其关联公司无隶属、授权或背书关系。由于依赖非公开接口，知乎服务端的变动可能导致部分功能失效。

## 📸 界面预览

<div align="center">
  <table>
    <tr>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.10.3/photo_2026-12-16 19.29.05.jpeg" width="160" alt="搜索" />
        <br />
        <b>搜索</b>
      </td>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.7.1/photo_2026-10-03 14.37.26.jpeg" width="160" alt="问题详情" />
        <br />
        <b>问题详情</b>
      </td>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.7.1/photo_2026-10-03 14.41.21.jpeg" width="160" alt="夜间模式" />
        <br />
        <b>夜间模式</b>
      </td>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.1.3/Screenshot_20260705_190004.jpg" width="160" alt="关注更新" />
        <br />
        <b>关注更新</b>
      </td>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.10.3/photo_2026-12-16 19.26.08.jpeg" width="160" alt="段落交互" />
        <br />
        <b>段落交互</b>
      </td>
    </tr>
  </table>
</div>

<details>
<summary>查看更多截图 · 双栏浏览、知乎日报与评论区</summary>

<div align="center">
  <p><b>双栏浏览</b> · 左侧选内容，右侧读正文</p>
  <img src="./docs/screenshot/v0.10.3/photo_2026-12-16 19.17.19.jpeg" width="640" alt="横屏下，左侧推荐列表与右侧回答并排显示" />
  <table>
    <tr>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.10.3/photo_2026-12-16 19.17.32.jpeg" width="300" alt="按日期排列的知乎日报文章列表" />
        <br /><b>知乎日报</b>
      </td>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.10.3/photo_2026-12-16 19.17.29.jpeg" width="300" alt="带封面插图的日报文章正文" />
        <br /><b>日报正文</b>
      </td>
    </tr>
  </table>
  <table>
    <tr>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.9.9/photo_2026-11-05 19.11.24.jpeg" width="190" alt="推荐页中的问题和图文卡片" />
        <br /><b>首页推荐</b>
      </td>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.10.3/photo_2026-12-16 19.22.46.jpeg" width="190" alt="回答正文中的多处蓝色划线" />
        <br /><b>正文划线</b>
      </td>
      <td align="center" valign="top">
        <img src="./docs/screenshot/v0.9.9/photo_2026-11-05 19.11.21.jpeg" width="190" alt="评论列表中的楼中楼回复" />
        <br /><b>评论与回复</b>
      </td>
    </tr>
  </table>
</div>

</details>

## ✨ 主要功能

- **浏览与搜索**　刷推荐、看热榜、追踪关注动态，也可以逛同城、读知乎日报，或在全站和指定用户的内容中搜索。
- **切换回答**　用折叠卡片快速浏览同一问题下的回答，或左右滑动逐篇阅读。大屏设备还可试用双栏布局，边看列表边读正文。
- **划线评论**　长按选中回答中的一句话，就能赞同或引用原文发表评论。划线末尾的小气泡表示这段话已有评论。
- **阅读偏好**　自定义主题色、深浅色模式和阅读背景。开启无图模式后，点按才加载配图。性能模式可将推荐和关注中的图文卡片简化为文字卡片。
- **内容筛选**　过滤广告与营销内容，也可以用关键词或正则表达式屏蔽不想看的内容。
- **创作与收藏**　写回答、发文章和想法、提问题，管理自己的创作、收藏夹和浏览历史。
- **账号与隐私**　支持游客浏览和多账号切换。可在设置中关闭崩溃报告和匿名使用统计。

## 安装指南

在 [GitHub Releases](https://github.com/huamurui/zhihu-minus-minus/releases) 打开目标版本，展开 **Assets**，按设备选择安装包。

| 设备 | 最低系统版本 | 安装包文件名后缀 |
| --- | --- | --- |
| 大多数 Android 手机和平板 | Android 7.0 | `arm64-v8a.apk` |
| 仅支持 32 位的 ARM 设备 | Android 7.0 | `compat-armeabi-v7a.apk` |
| x86 设备或模拟器 | Android 7.0 | `compat-x86.apk` 或 `compat-x86_64.apk` |
| iPhone 和 iPad | iOS / iPadOS 16.4 | `unsigned.ipa`，需自行签名 |

**Android** 支持在应用内检查、下载并安装更新。目前真机验证过的最低系统版本为 32 位 Android 8.1（API 27）。

**iOS** 需侧载安装，应用不会在 App Store 上架。使用 iOS 15.1 至 16.3.x 的设备可下载最后一个兼容版本 [v0.9.3](https://github.com/huamurui/zhihu-minus-minus/releases/tag/v0.9.3)。

<details>
<summary>通过 SideStore 或 AltStore Classic 安装和更新</summary>

在侧载工具中添加以下订阅源，即可从源中安装和更新应用。签名和续期由侧载工具处理。

```text
https://github.com/huamurui/zhihu-minus-minus/releases/latest/download/altstore-source.json
```

订阅源随正式版本更新。如果最新正式版的 Assets 中没有 `altstore-source.json`，请手动下载 IPA。详见 [AltStore 文档](https://faq.altstore.io/developers/make-a-source) 和 [SideStore 文档](https://docs.sidestore.io/docs/advanced/app-sources)。

</details>

## 🔐 首次使用

可以先以**游客身份**浏览公开内容。游客能看到的回答取决于知乎接口返回的内容，切换到折叠卡片模式有时能看到更多回答。

要登录，请打开 **我的 → 登录**。你可以用手机号登录，也可以选择「扫码登录」，用另一台设备上的知乎官方 App 扫码确认。账号保存成功后，登录页会自动关闭。

如果账号读取或保存失败，请先在「我的」页重试。「清除本地账号」会移除所有本地账号，详见[账号保存与恢复](./docs/AUTH_STORAGE.md)。

想调整阅读体验，可以从 **设置 → 外观与阅读** 开始。需要使用网页版时，打开 **设置 → 知乎网页版**，即可在应用内浏览，页面请求打开其他应用时会被拦截。

## 🛠️ 开发与构建

项目使用 Expo SDK 58、React Native 0.88 和 React 19.3，推荐使用 Development Build 开发。

[开发指南](./docs/DEVELOPMENT.md) · [Windows 构建](./docs/BUILD_WINDOWS.md) · [富文本模块](./src/features/rich-content/README.md) · [文档目录](./docs/README.md)

<details>
<summary>从源码运行或构建 Android / iOS 应用</summary>

### 准备环境

安装 Node.js 24 和 npm。Android 开发还需要 JDK 17、Android SDK 和 ADB 或模拟器。iOS 开发需要 macOS 26.6 或更高版本、Xcode 27.1 或更高版本和 CocoaPods。

```bash
git clone https://github.com/huamurui/zhihu-minus-minus.git
cd zhihu-minus-minus
npm ci
```

以下命令适用于首次构建。已有原生工程请先备份本机签名和环境配置，prebuild 默认会重新生成原生目录。更新原生依赖、配置插件或 `app.json` 后需要重新运行 prebuild。

### Android

```bash
npm run prebuild -- --platform android
npm run android
```

如需在 macOS 或 Linux 上本地构建 APK，请准备好 EAS CLI 和 Expo Token。启用统计与错误上报时，还需按[配置说明](./docs/TELEMETRY.md)准备 Firebase 和 Sentry 配置。

```bash
eas build --platform android --profile preview --local
```

Windows 请使用 [Gradle 构建流程](./docs/BUILD_WINDOWS.md)。

### iOS

如需在真机上运行，先在本地 `app.json` 中把 `expo.ios.bundleIdentifier` 改为自己的 Bundle ID。请勿提交这项本地改动。

```bash
npm run prebuild -- --platform ios
npm run ios
```

第二条命令会启动模拟器。要在真机运行，请将第二条命令换成 `npx expo run:ios --device`，构建发布版时加上 `--configuration Release`。如果签名失败，打开 `ios/*.xcworkspace`，在 Xcode 中选择自己的 Team 后重新构建。

</details>

## 👥 贡献者

欢迎[提交问题](https://github.com/huamurui/zhihu-minus-minus/issues)或发起 Pull Request。提交前请运行 `npm run check`，检查类型、代码规范、测试和富文本样本。仓库维护约定见 [AGENTS.md](./AGENTS.md)。

<a href="https://github.com/huamurui/zhihu-minus-minus/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=huamurui/zhihu-minus-minus" alt="知乎-- 贡献者" />
</a>

## 📄 许可与声明

本项目采用 [GPL-3.0](./LICENSE) 许可证，仅供学习交流，不建议用于商业用途。

---

其他知乎客户端 · [Hydrogen](https://github.com/zhihulite/Hydrogen) · [zhihu-plus-plus](https://github.com/zly2006/zhihu-plus-plus) · [bifu](https://github.com/ashshay/bifu)

---
**Version**: v0.10.3 | **Last Updated**: 2026-12-16
