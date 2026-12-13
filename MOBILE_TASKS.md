# 诸神峡谷 · 二期工程验收清单

基于干净的 main 0b34ae3，在 feature/mobile-adaptation 本地分支完成。编号对应二期需求第 26 节。VERIFIED 仅指表内实际执行的检查。工程 P0 已通过，可用设备范围之外的真机项单列待验。详见 [实测报告](MOBILE_TEST_REPORT.md) 与 [实现说明](MOBILE_DESIGN.md)。

|阶段与 P0 编号|代码、资源及验收条件|实测结果|
|---|---|---|
|M0 A01–02|保留一期历史、3V3 玩法与 [资源](ASSETS.md)，建立键鼠基线|VERIFIED 原 32 项测试及 [购装、普攻、三技能、帧耗时](artifacts/mobile/baseline/pc.json)|
|M1 A05 I07|[工具](TOOLS.md) 可安装，双引擎可进入对战|VERIFIED [隔离安装](artifacts/mobile/deploy/install.txt)、[构建](artifacts/mobile/build.txt)、[三种模式访问](artifacts/mobile/deploy/lan.json)|
|M2 A03–04|[输入切换](src/main.ts) 复用同一 [世界](src/sim)，不丢局|VERIFIED [两端画质独立及模式切换](artifacts/mobile/layout/chrome.json)，[43 项测试](artifacts/mobile/tests.txt)|
|M3 B01–07|[屏幕与方向](src/device.ts) 支持横屏、竖屏保局、安全边距与可视高度变化|VERIFIED [双引擎之一 WebKit](artifacts/mobile/layout/webkit.json) 与 Chrome 各 72 组，[缩高、边距和旋转模拟](artifacts/mobile/layout/interrupt.json)|
|M4 C01–06|[摇杆](src/touch.ts) 全角度归一化、固定与浮动、松手及异常停止|VERIFIED [方向单测](tests/touch.test.ts) 和 [浏览器八向与死区](artifacts/mobile/gestures/result.json)|
|M5 D01–06|[普攻](src/target.ts) 点按、长按、移动攻击、失效重选及建筑优先|VERIFIED 点按一次、长按两秒追加三次，[完整局](artifacts/mobile/match/match.json) 命中各类目标|
|M6 E01–10|[瞄准](src/touch.ts) 与 [预览](src/render.ts) 支持九技能，轻点、拖放、取消、冷却、不重放|VERIFIED [三英雄实战及手势](artifacts/mobile/gestures/result.json)，[取消画面](artifacts/mobile/gestures/move-cancel.jpg)|
|M6 F01–07|移动、普攻、瞄准与取消独立，失去触点可恢复，无战斗滚动缩放|VERIFIED [双指移动瞄准](artifacts/mobile/gestures/move-aim.jpg)、[三指及中断](artifacts/mobile/layout/interrupt.json)|
|M7 G01–11|[页面](src/menus.ts) 和 [触控 HUD](src/pad.ts) 覆盖开局、加载、地图、购装、战绩、设置、胜负和重开，复用原图标|VERIFIED [菜单](artifacts/mobile/pages/menu-check.json)、[页面截图](artifacts/mobile/layout)、[结算与重开](artifacts/mobile/match)|
|M8 H01–06|[音频](src/audio.ts) 手势激活、静音与音量，后台停表，恢复无残留，重开不叠曲|VERIFIED [32 段解码及电平](artifacts/mobile/pc/audio.json)、[真实桌面切标签](artifacts/mobile/deploy/production.json)、双引擎各重开三次|
|M9 I01–04|[渲染](src/render.ts) 分档、限频和降档，不改变落点|VERIFIED [四档生产采样](artifacts/mobile/performance/mobile.json)、[降档实验](artifacts/mobile/performance/canvas.json)、三种分辨率满距验证|
|M10 I05–08|检查异常、长期对局与重开，区分引擎及设备范围|VERIFIED [整局内存采样](artifacts/mobile/match/match.json) 和 [生产验证](artifacts/mobile/deploy/lan.json) 未见阻断错误，真机未测|
|M10 J01–07|[PC 回归](scripts/play.mjs) 验证原键鼠、页面、三英雄、AI、完整对局与性能|VERIFIED [三局及视口](artifacts/mobile/pc/playtest/all.json)、[快捷键](artifacts/mobile/deploy/movement.json)、[性能对照](artifacts/mobile/performance/pc.json)|
|M10 K01–05|触控三英雄、完整推塔结算，检查视觉与输入反馈并存证|VERIFIED [手势](artifacts/mobile/gestures)、[胜利及重开](artifacts/mobile/match)、[此前败局](artifacts/mobile/match/earlier-defeat/match.json)|
|M11 K06–10|交付报告、项目文档、部署和手机验收办法|VERIFIED [报告](MOBILE_TEST_REPORT.md)、[启动与清单](README.md)、[局域网脚本](scripts/lan.sh) 和 [监听记录](artifacts/mobile/deploy/ports.txt)|

## 待验与范围

- 真机待验。未连接可用 Android 或 iOS 设备，无法实测手机跨设备访问、系统手势、浏览器栏、锁屏、扬声器、触控延迟和持续发热。取得设备后按 [验收步骤](README.md#真机验收清单) 执行。当前环境无已知阻断工程交付的问题。
- P1 已有基础瞄准灵敏度、摇杆大小和自动降档。暂缓 PWA 与主屏安装、振动、高级锁定、自定义 HUD 位置与技能尺寸、进阶灵敏度和动态画质、平板专用布局。
