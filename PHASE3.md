# 第三期 · 精品化 3V3

沿用本地单路、三名原创英雄、World.action 与每秒 60 步。现有 PC 与触控玩法共用模拟。新英雄、换引擎和联网列入后续版本。

|验收对象|功能与画面检查|证据|
|---|---|---|
|操作|头像锁定与解除、失去视野、兵塔优先、手动瞄准、走 A 和技能衔接，验证开菜单、切模式、失焦与转屏不误放|单测、PC 键鼠、触控手势与中断脚本|
|人机|选将切换四档敌方难度，观察集火、防守和规避，验证普通档三英雄局长、胜负和重开|决策单测、整局模拟、选将截图|
|经济|六个基础装和十八件分支，三套推荐、升级补差、出售、预购与战场购买，检查金币不足、重复、满槽、重开|单测、商店与 HUD 截图|
|表现|团战分辨预警、伤害数字、锁定、技能动效，检查建筑受损、击杀与受击反馈|战斗和结算截图、音频与特效测试|
|双端|最小横屏、标准手机、PC 视口和旋转，检查地址栏、安全区、按钮遮挡、画质与帧间隔|构建、Chrome/WebKit 模拟和性能采样，真实设备独立记录|

原有二期基线留在 artifacts/mobile，三期证据单独写到 artifacts/phase3。

## 试玩

选风羽，普通难度开局。商店先买逐风靴，再切守御，点磐石图标预购。金币攒到 580 时点战场快捷购买即可升级。到中路点敌人头像锁定，按住普攻并移动。PC 可以用 F 循环选择，触屏可用兵、塔键临时改变优先级。

[选将](artifacts/phase3/layout/chrome-pick-568.jpg) · [预购](artifacts/phase3/controls/mobile-reserve.jpg) · [快捷购买](artifacts/phase3/controls/mobile-quick.jpg) · [团战与连招](artifacts/phase3/controls/pc-chain.jpg) · [阵亡复盘](artifacts/phase3/match/dead.jpg) · [结算](artifacts/phase3/match/end-568.jpg)

## 2026-12-15 验收结果

[68 项单测](artifacts/phase3/tests.txt)和[生产构建](artifacts/phase3/build.txt)通过。全部测试在本机执行。验收范围为 PC 浏览器和移动浏览器模拟。未检测到可用的 Android 或 iOS 手机，真机触控延迟、系统手势、长时间发热和耗电仍待实测。

### 对局、策略和经济

[四档共 24 局](artifacts/phase3/difficulty.json)均依次拆两塔并摧毁水晶。固定控制器主动参战的 12 场耗时 309.33–519.08 秒。12 场闲置样本中有 5 场不足 300 秒，均在困难或专家档，最快 238.45 秒。没有为闲置局强制延时。固定控制器只验证节奏和规则，不能用于推断真人胜率。

|普通档控制角色|对局秒数|蓝方比分|结果|结算余金|升级件数|
|---|---:|---:|---|---:|---:|
|苍炎|337.12|12 比 22|负|319|1|
|星璃|519.08|21 比 21|负|611|6|
|风羽|468.02|21 比 22|胜|338|5|

[普通档详细记录](artifacts/phase3/sim.json)显示三场主动对局的 18 名英雄结算时最多剩 687 金。旧版同一角色顺序下，玩家分别剩 1744、3389 和 3510 金。AI 策略、购买顺序和局长都发生变化，不能把差异全部归因于商店。六系装备沿用原有图案，以配色、边框和名称区分 18 个升级分支。数值和职业方案见[对战设计](GDD.md)。

### 输入与画面

- [键鼠实操与整局](artifacts/phase3/pc/playtest/all.json)覆盖三名英雄、九技能、商店、回城、暂停、胜负和重开。键鼠实操后另以加速控制器打完上表三局，12 个页面和视口组合未发现裁切。
- [三期控件](artifacts/phase3/controls/result.json)在 1366×768 PC 和 568×320 触屏模拟中检查四档敌人、三套推荐、取消预购、补差购买、互斥、出售、锁定与解除。键盘预输入再开店会取消待发技能，正常衔接只释放一次。额外检查了[移动菜单加载失败重试](artifacts/phase3/pages/menu-check.json)、[按键冲突和纯鼠标移动](artifacts/phase3/deploy/movement.json)。
- [Chrome 158](artifacts/phase3/layout/chrome.json)和[WebKit 27.2](artifacts/phase3/layout/webkit.json)各完成 72 组检查。修正 568×320 商店图标拉伸后复查[最小横屏](artifacts/phase3/layout/webkit-shop-568.jpg)。[手势](artifacts/phase3/gestures/result.json)和[中断](artifacts/phase3/layout/interrupt.json)覆盖多指操作、取消、模式切换、旋转和失焦，未发现残留移动或误放。部分生命周期事件由测试合成。
- [触控完整局](artifacts/phase3/match/match.json)使用 Chrome 844×390、Playwright 时钟和浏览器触点，游戏时间 425.72 秒，蓝方 20 比 24 落败。风羽实际攻击英雄、小兵、防御塔与水晶，购买 8 次，重开后装备、战绩和伤害清零。结算在 11 个横竖屏尺寸核对。早期热更新中断的运行已重测，长局脚本隔离开发服热更新。
- [专门构造的渲染样本](artifacts/phase3/fx/render.json)检查[敌方预警](artifacts/phase3/fx/warning.jpg)、[爆发](artifacts/phase3/fx/burst.jpg)、[坍塌](artifacts/phase3/fx/collapse.jpg)与[低画质](artifacts/phase3/fx/low.jpg)。[触控团战实拍](artifacts/phase3/gestures/ultimate-1.jpg)独立留存。伤害数字按血条和较早数字的位置错开，密集爆发时仍可能占据较大屏幕区域。

### 性能与边界

生产包用 Vite preview 在 127.0.0.1:4173 提供。Apple M2 桌面 Chrome 下，[前台生产验证](artifacts/phase3/deploy/production.json)核对 70 个静态文件，切页失焦后自动暂停，调试接口已移除。1440×900 标准画质约 6 秒采样 361 帧，平均 60.11 FPS，帧间隔 P95 为 17.7 毫秒。[开发版对照](artifacts/phase3/performance/pc.json)战斗 240 帧 P95 为 16.7 毫秒。[音频](artifacts/phase3/pc/audio.json)解码 32 段，失败 0 段。

[移动模拟](artifacts/phase3/performance/mobile.json)在 844×390、DPR 3 的 Chrome 中每档采样 240 帧。自动、流畅、标准、精细分别约 60.06、60.06、60.06、60.07 FPS，P95 分别为 17.7、17.6、17.6、17.2 毫秒，无长任务记录。[模拟慢帧和恢复](artifacts/phase3/performance/canvas.json)将画布宽度从 1620 降至 1266、861，再回升到 1266、1620。自动档按三秒窗口判断，低于 28 FPS 降一档，至少连续 12 秒达到 54 FPS 才回升。反复过载会延长等待。流畅档减少装饰粒子和建筑碎块，保留敌方预警。

## 复现

在项目根目录执行。开发服和预览服各自保持运行，性能采样期间逐条运行。

```sh
npm test
npm run build
node --import tsx scripts/sim.ts
node --import tsx scripts/difficulty.ts
# 另开终端保持 npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
node scripts/phase3.mjs
node scripts/fx.mjs
npm run e2e
node scripts/mobile-menu.mjs
node scripts/mobile-layout.mjs
node scripts/mobile-interrupt.mjs
node scripts/mobile-gestures.mjs
node scripts/mobile-match.mjs
node scripts/mobile-profile.mjs
node scripts/mobile-benchmark.mjs
node scripts/music.mjs --verify
# 另开终端保持 npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
ARENA_PORT=4173 node scripts/mobile-performance.mjs
ARENA_PORT=4173 node scripts/movement.mjs
ARENA_PORT=4173 ARENA_HEADED=1 node scripts/production.mjs
```
