# 工具链

克隆后运行 `sh scripts/setup-tools.sh`。已带齐运行资源，开发只需要 Node 和 npm。安装脚本执行 npm ci 并使用系统 Chrome，没有 macOS Chrome 时下载 Playwright Chromium 到 .tools/playwright-browsers。环境探针、测试及构建也可以单独执行 `sh scripts/verify-environment.sh`。

|工具和来源|本次版本与位置|用途与实证|许可证|
|---|---|---|---|
|[Node](https://nodejs.org/) 与 [npm](https://www.npmjs.com/)|已有 25.9.0 / 11.12.1，镜像用 Node 24 Alpine|构建及离线合成，镜像中 npm ci 复装|MIT / Artistic-2.0|
|[TypeScript](https://www.typescriptlang.org/) / [Vite](https://vite.dev/)|7.0.2 / 8.4.2|生产构建，见构建日志|Apache-2.0 / MIT|
|[Sharp](https://sharp.pixelplumbing.com/)|0.35.6|PNG 裁切、透明通道和 WebP 图集，见 probe.json|Apache-2.0|
|[Vitest](https://vitest.dev/) / [tsx](https://tsx.is/)|4.1.12 / 4.23.16|逻辑测试和六局模拟|MIT|
|[Playwright](https://playwright.dev/) / [Chrome](https://www.google.com/chrome/)|1.66.0，系统 /Applications/Google Chrome.app 158.0.8127.109|临时无头会话，键鼠、截图、波形及帧率|Apache-2.0 / Chrome 条款|
|[Prettier](https://prettier.io/) / [Node 类型](https://github.com/DefinitelyTyped/DefinitelyTyped)|3.10.2 / 26.6.12|源码排版，脚本类型|MIT|
|[FFmpeg](https://ffmpeg.org/)|已有 /opt/homebrew/bin/ffmpeg 8.1|MP3 转码及响度检测，仅重新制作音乐时需要|GPL，本机构建以 ffmpeg -L 为准|
|[Docker](https://www.docker.com/) / [NGINX](https://nginx.org/)|已有 Desktop 4.48.0、Engine 28.5.1、nginx:alpine 1.31.4|两阶段构建及本机服务|Desktop 许可 / NGINX BSD-2-Clause|
|[OpenAI Skills](https://github.com/openai/skills/tree/main/skills/.curated/playwright-interactive)|.agents/skills/playwright-interactive，随仓库固定|按 QA 清单检查交互、视觉、尺寸与负面场景|Apache-2.0，含 NOTICE|
|Skill Installer / ImageGen|宿主内置，未暴露独立版本号|获取官方目录、安装项目技能，内置图片生成实际出图|遵循宿主服务条款|

表中 npm 包由 package-lock.json 固定，均在项目 node_modules，未全局安装。未改动其他项目、全局 PATH 或沙箱。默认 npm 镜像在受限网络下无法解析，改用官方源。Chrome 需允许本机进程启动和环回端口监听。安装和验证记录见 [环境](artifacts/tool-verification/environment.txt)、[脚本](scripts) 和 [Docker](artifacts/tool-verification/docker-build.txt)。

官方 curated 目录此次列出 playwright 与 playwright-interactive，未列出独立 Game Studio 或 Develop Web Game。使用宿主 skill-installer 的 install-skill-from-github.py，参数为 `--repo openai/skills --path skills/.curated/playwright-interactive --dest .agents/skills`。SKILL.md SHA-256 为 `f6c1155d923e6ae3ccc12abfef2266f119f8e9546df2ddeee1f5eb369845a0a1`。本次直接读取完整说明。宿主 REPL 导入 Playwright 默认导出失败，改用项目 Node ESM 脚本在同一浏览器与页面复用会话，执行了清单、键鼠、视觉回看、尺寸验证与关闭会话。没有采用技能中关闭沙箱的建议。

本机另有 Blender 4.5.14 LTS。评估 Three.js、GLB 和 Blender 后，首个角色使用精绘透明帧，在斜投影道路上的移动和攻击效果可用，选择 2.5D 全流程。没有使用或安装 GLB 工具、Python 依赖或额外语音服务。生成资产与音频再制作见 [资源清单](ASSETS.md)。

## 第二期工具复核

核对了 [OpenAI Skills 目录](https://github.com/openai/skills/tree/main/skills/.curated)、[Game Studio](https://github.com/openai/plugins/tree/main/plugins/game-studio)、[多触点处理](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Multi-touch_interaction)、[屏幕方向](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock) 和 [nipplejs](https://github.com/yoannmoinet/nipplejs)。项目已有 Playwright Interactive，沿用其交互清单、显式视口、截图及边界复核方法，以本地 Node 脚本复用浏览器会话。无需安装额外技能、通用摇杆库或新的游戏引擎。Canvas 2D 与程序化矢量图覆盖本次需求。WebGL、Three.js 分析器、PWA 与 ImageGen 生成流程未启用。

|来源与安装位置|用途及实测|限制|
|---|---|---|
|[Playwright 1.66.0](https://playwright.dev/docs/emulation)，项目 node_modules|设备视口、tap、Clock、Chrome CDP 多指与取消。见 [手势记录](artifacts/mobile/gestures/result.json)|移动模拟不含实体触摸硬件|
|[Playwright 浏览器](https://playwright.dev/docs/browsers)，新增 .tools/playwright-browsers/webkit-2405，附带 ffmpeg-1013|WebKit 27.2 启动并通过 [72 组布局检查](artifacts/mobile/layout/webkit.json) 及 [生产访问](artifacts/mobile/deploy/lan.json)。附带 FFmpeg 未用于转码|WebKit 不能替代 iPhone Safari，CDP 多指仅在 Chrome 执行|
|[Chrome 性能工具](https://developer.chrome.com/docs/devtools/performance)，已有系统 Chrome 158.0.8127.109|Performance、HeapProfiler、Memory 和帧间隔，见 [生产采样](artifacts/mobile/performance/mobile.json) 和 [完整局](artifacts/mobile/match/match.json)|短窗口、开发机数字，未测真机温度|
|[移动测试脚本](scripts)，本项目二期源码|mobile-menu、mobile-layout、mobile-gestures、mobile-interrupt、mobile-match、mobile-benchmark、mobile-profile、mobile-performance、mobile-lan 均已运行。入口见 [README](README.md)|开发服使用 5173，生产验证使用 8090。带 Clock 的数据只验证逻辑|
|[Docker Compose](https://docs.docker.com/compose/)，已有 Docker Desktop，新增 scripts/lan.sh 与 docker-compose.lan.yml|仅增加指定私有地址的同容器映射，见 [监听记录](artifacts/mobile/deploy/ports.txt)|手机须能访问该私网|

首次下载受限于 DNS，使用官方 CDN 安装到项目缓存后，修正了浏览器加载顺序，先设置 PLAYWRIGHT_BROWSERS_PATH 再导入 Playwright。已有依赖只需执行下列命令补 WebKit。新环境可用 sh scripts/setup-tools.sh。浏览器缓存保持忽略，未安装全局包或修改系统配置。

```sh
PLAYWRIGHT_BROWSERS_PATH="$PWD/.tools/playwright-browsers" ./node_modules/.bin/playwright install webkit
```
