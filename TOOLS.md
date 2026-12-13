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
