# 一期验收表

按需求第 22 节的编号核对。下表的 VERIFIED 表示对应范围已实现，并有本机运行、截图审查或自动化结果。适用环境与验证盲区见 [测试报告](TEST_REPORT.md)。全部 P0 检查均针对桌面浏览器。

|优先级和编号|完成条件|状态|落点与验证|限制|
|---|---|---|---|---|
|P0 A01–A06|工具检索、安装恢复、启动、构建、资产制作验证|VERIFIED|[工具链](TOOLS.md)、[环境探针](artifacts/tool-verification/environment.txt)、[容器内 npm ci](artifacts/tool-verification/docker-build.txt)|采用脚本化 Playwright 会话|
|P0 B01–B08|大厅选人、开战、破塔毁晶、战绩与重开|VERIFIED|[主循环](src/main.ts)、[浏览器记录](artifacts/playtest/all.json)、[胜利](artifacts/screenshots/end0.jpg)、[战败](artifacts/screenshots/end1.jpg)|完整局使用加速控制器|
|P0 C01–C08|三套原创服装、头像和普攻、跑动、施法、受击与死亡|VERIFIED|[动画状态](src/sprites.ts)、[素材](ASSETS.md)、[切片](artifacts/tool-verification)、[三英雄实操](artifacts/playtest/all.json)|2.5D 有限方向帧|
|P0 D01–D08|单路、泉水、水晶、双方四塔、两类野怪、地形与通行|VERIFIED|[地图数据](src/sim/config.ts)、[碰撞](src/sim/navigation.ts)、[基地](artifacts/screenshots/base.jpg)、[战场](artifacts/screenshots/aim1.jpg)|固定镜头角度|
|P0 E01–E12|操作、九技能及反馈、生命、兵线、野怪、六装备、经验与回城|VERIFIED|[战斗](src/sim/combat.ts)、[效果](src/effects.ts)、[单测](tests/sim.test.ts)、[商店](artifacts/screenshots/shop.jpg)|密集战斗中偶有数字重叠|
|P0 F01–F07|五 AI 对线、撤退、消费、突破至结算|VERIFIED|[AI](src/sim/ai.ts)、[六局模拟](artifacts/playtest/sim.json)|固定策略，按相同输入可复现|
|P0 G01–G07|四首音乐、差异音效、交互解锁、音量与切场|VERIFIED|[混音](src/audio.ts)、[32 项音频检测](artifacts/tool-verification/audio.json)|数字输出验证|
|P0 H01–H10|完整界面、地图、键鼠和桌面适配、输入解耦|VERIFIED|[输入](src/input.ts)、[HUD](src/hud.ts)、[截图](artifacts/screenshots)、[失焦验证](artifacts/performance/production.json)|Chrome 158 实测|
|P0 I01–I09|单测、三英雄操作、完整局、审查优化、无严重运行错误、实测帧率及截图|VERIFIED|[测试报告](TEST_REPORT.md)、[回归日志](artifacts/playtest/regression.txt)|短时帧率采样|
|P0 I10–I12|完整源码与资源、本地脚本、Docker 真实部署及文档|VERIFIED|[启动](README.md)、[Docker](Dockerfile)、[构建和健康检查](artifacts/tool-verification/docker-build.txt)、[70 个文件校验](artifacts/performance/production.json)|本机回环地址|
|P1 语音|可选语音播报|DEFERRED|已用文字战报与音效|一期未制作人声|

## 里程碑

M0 工具验证 → M1 选定精绘分层方案 → M2 苍炎对练 → M3 复用切片规格完成两名远程英雄 → M4 五 AI、六局模拟与兵线调平 → M5 大厅到结算的完整流程和音频 → M6 资产压缩与帧率检查 → M7 三轮回看修复 → M8 构建、部署、复测。覆盖范围见上表。

## 第二期入口
第一期验收结果按上表保留。双端本地 3V3 的 A01–K10、真机待验和 P1 取舍见 [移动验收表](MOBILE_TASKS.md)。
