# BiliTV Community

面向 Vega OS 电视的社区视频客户端。它将 bili-webos 的部分逻辑移植到 React Native for Vega，使用遥控器浏览和搜索，用系统播放器看视频，也可接收同一 Wi-Fi 下的手机投屏。项目独立维护。哔哩哔哩、Amazon 及上游项目的商标属于各自权利人。

## 在电视上使用

- 界面默认跟随 Fire TV 的系统语言。可在「设置 → 界面语言」选择跟随电视、中文、English 或 Español。未支持的系统语言显示英文，已有的手动语言选择会保留。
- 打开应用即可用访客身份浏览热门与搜索。关注动态、账号收藏和稍后再看等栏目需要在「管理账号」扫码登录。
- 投屏时保持应用在前台，在手机投屏列表里选择「BiliTV · Fire TV」。这是普通局域网接收器入口。对端是否提供画质控制取决于投屏应用和片源。
- 播放中按遥控器方向键调出控制栏，进入「画质」。播放器显示实际帧尺寸。多档流可以直接选择；手机只送来一个视频地址时，可以查找匹配的原视频或输入 BV 号，再选当前账号与视频可用的档位。
- 在「设置 → 隐私说明」可查看数据用途。应用还提供字号、字幕、弹幕和局域网投屏开关。[隐私说明](docs/privacy.html)

## 构建 ARMv7 商店包

测试硬件为 Fire TV Stick 4K Select（Vega OS 2.1）。开发环境为 Apple Silicon macOS、Amazon Vega SDK 2.0.15159、Node.js 20.19.4 或更新版本、npm、Git、Python 3，以及编译 Shaka 所需的 Java 21。先安装并激活 Vega SDK。 [Amazon Vega SDK](https://developer.amazon.com/docs/vega/latest/overview.html)

1. 从 Amazon 官方文档下载 Vega Shaka **4.16.13-r1.2**，解压，在解压目录的 scripts 下运行 bash setup.sh。官方压缩包的 SHA-256 为 1c06ca1c8502680f2e41609f7feb7483b5a16a78ec670e71a17eb3813e17d120。编译产物位于 scripts/shaka-player/dist/shaka-player.compiled.js。官方指南包含 Java、Node 和 Closure 编译器的兼容说明。[Amazon 播放器构建说明](https://developer.amazon.com/docs/vega/2.0/media-player-shaka-player)
2. 在本仓库根目录执行下列命令，将路径替换为自己解压的 shaka-rel 目录。

```sh
npm ci
npm run prepare-player -- /path/to/shaka-rel
npm test
npm run build -- --build-number 5 --build-version 0.8.7
"$KEPLER_SDK_PATH/bin/tools/vpt" validate --validate-third-party build/armv7-release/bilibili-tv_armv7.vpkg
```

已配对的开发设备可以通过 Vega CLI 安装。后续上传新包时需要按商店要求递增构建号。

```sh
vega device list
vega device install-app -d DEVICE_SERIAL -p build/armv7-release/bilibili-tv_armv7.vpkg
```

## 代码与维护

- Library.js、libraryApi.js 和 api.js 实现电视片库、搜索和账号请求。Player.js 与 src/media/ 负责播放、选轨和画质匹配。
- cast/ 和 native/Cast.cpp 实现局域网接收与遥控。应用使用 Vega 系统媒体模块和设备支持的编解码器。
- upstream/ 保留从 bili-webos v2.6.1 移植的模块、来源和原始许可证。修改隐私文案后运行 node tools/privacy-page.cjs，电视与静态网页共用 docs/privacy.json。
- 原创移植代码采用 MIT。编译所需的 Amazon 播放器适配文件由开发者自行从官方包取得。各组件沿用自己的许可证。[项目许可证](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md) · [上游项目](https://github.com/asdf17128/bili-webos/tree/v2.6.1)

维护者愿意将自己有权处分的 Vega 移植代码和原创素材无偿提供给哔哩哔哩团队，并协助技术交接。
