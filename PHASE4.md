# 第四期 · 齐天入阵

保留本地单路 3V3、双端操作、四档难度与 60 Hz 步进。目标是让孙悟空可在训练与正式对局中操作，并扩充英雄阵容和野区。

|验收对象|需检查的交互与证据|
|---|---|
|孙悟空、玄岳、灵汐|原创选将图、头像、动作帧、技能图标和特效。六名英雄被动、三技能、普攻、出装、人机、重开。验证孙悟空在 PC 和触屏模拟中的正式对局。|
|阵容与训练|选择两名不同队友、取消、确认与换英雄。训练场单独验证冷却、金币、满级、木桩、陪练、复位、离开后普通局隔离。|
|迷雾与野区|检查共享视野、草丛、主画面和小地图，首领唤醒、争夺、增益、刷新。检查视野外事件和死亡状态。|
|双端|保留前三期证据。运行单测、构建、键鼠、横竖屏、触点中断、技能、整局与性能检查。区分合成样本、浏览器模拟与真机。|

## 试玩方式

默认选中孙悟空，点「训练场」可直接对木桩练习。第一次按 Q 如意横扫后接一记普攻，观察「叠影」消耗。对手在远处时用 E 筋斗云拉近距离。R 身外化身的三道金影会在施法原地依次攻击，目标离开范围后能躲开后续伤害。触屏对应从下到上的三个技能按钮。

选将页点「阵容」可更换两名队友，选满后继续点选会替换先选的那位，红方使用相同阵容。局域网地址指向本机静态预览，每台设备独立运行人机对局。电脑需保持唤醒，手机需连接同一局域网并能访问电脑的私有地址。

[孙悟空选将](artifacts/phase4/academy/pc-hero-3.jpg) · [小屏选将](artifacts/phase4/academy/touch-select-568.jpg) · [身外化身](artifacts/phase4/academy/touch-r-3.jpg) · [三名新英雄同场](artifacts/phase4/academy/touch-board.jpg) · [玄曜营地](artifacts/phase4/academy/pc-boss-clones.jpg)

## 2026-12-15 验收记录

[92 项单元测试](artifacts/phase4/tests.txt)和[生产构建](artifacts/phase4/build.txt)通过。美术新增 3 张立绘、3 张头像、3 套动作图集及 9 枚技能图标。源图和提示词保留在 [assets/concept](assets/concept)，新技能音效复用已有声音。数值与实现分别见[对战设计](GDD.md)和[资源清单](ASSETS.md)。

### 对战模拟

[四档 48 局](artifacts/phase4/difficulty.json)均按顺序摧毁两座塔与水晶。24 局主动样本中有 23 局在 5–10 分钟内结束，专家档灵汐为 293.77 秒。24 局挂机样本中有 11 局短于 5 分钟。表中数据来自[普通档主动模拟](artifacts/phase4/sim.json)，控制器以固定策略发送动作，不能推断真人胜率。

|玩家角色|时长（秒）|蓝方与红方击杀|蓝方结果|
|---|---:|---|---|
|孙悟空|426.25|13 比 33|负|
|玄岳|547.92|22 比 16|胜|
|灵汐|409.25|19 比 7|胜|
|苍炎|423.42|29 比 14|胜|
|星璃|435.03|11 比 23|负|
|风羽|454.02|19 比 15|负|

### 浏览器回归

- [训练和阵容](artifacts/phase4/academy/academy.json)在 PC 键鼠与 Chrome 触屏模拟中分别施放三名新英雄的九个技能。固定步骤下孙悟空、玄岳、灵汐累计造成 673、326、292 点伤害，两种输入结果一致。验证了训练复位、补给、无冷却、金币、满级、陪练与换将，以及切入正式局时的状态隔离。键盘移动至上方营地，70.70 秒时玄曜生命为 2750，第一道分身攻击后为 2620。[野区测试](tests/river.test.ts)另验团队视野、隐匿、击杀奖励、增益到期与重生。
- [键鼠与整局](artifacts/phase4/pc/playtest/all.json)包含孙悟空、苍炎、星璃、风羽四组键鼠操作，另以加速控制器回放四场完整比赛。初次连招按墙钟等待，负载高时缺失一次位移，改以游戏内时钟等待后四组均通过。商店、预购、锁定和预输入见[控件回归](artifacts/phase4/controls/result.json)。
- [孙悟空普通档](artifacts/phase4/wu-match/match.json)以 Chrome 844×390 和 Playwright 时钟驱动模拟触点，未直接调用战斗动作。游戏时间 507.87 秒，蓝方 21 比 29 落败。触发横扫 33 次、筋斗云 19 次、身外化身 16 次、分身攻击 48 次、叠影 31 次，普攻敌塔 19 次。核对 [11 个尺寸的结算页](artifacts/phase4/wu-match)与重开清零。
- [风羽首次普通档](artifacts/phase4/wind-normal-loss/match.json)在攻击敌方水晶前落败，未满足命中水晶的脚本断言。调整队友与难度后，[风羽简单档](artifacts/phase4/match/match.json)与孙悟空、星璃组队，495.13 秒结束，普攻敌塔 66 次、敌方水晶 23 次，蓝方最终落败。不同阵容和决策频率可能导致不同胜负。
- [Chrome](artifacts/phase4/layout/chrome.json)与 [WebKit](artifacts/phase4/layout/webkit.json)各通过 72 组页面与操作检查。WebKit 首次运行被开发服热更新打断，独立重测通过。另有[移动菜单](artifacts/phase4/pages/menu-check.json)、[多指手势](artifacts/phase4/gestures/result.json)、[中断与旋转](artifacts/phase4/layout/interrupt.json)、[按键与鼠标](artifacts/phase4/deploy/movement.json)。部分系统事件由脚本合成。[特效样本](artifacts/phase4/fx/render.json)单独构造渲染事件，热更新后改由同一模块导入渲染器和贴图载入器，复测通过。

### 生产预览与边界

[局域网验证](artifacts/phase4/deploy/lan.json)使用本机私有 IPv4 的 8090 端口。桌面 Chrome、Chrome 触屏模拟和 WebKit 触屏模拟都能进入孙悟空对局，购装并施放筋斗云。生产环境不暴露测试接口。[有窗口 Chrome](artifacts/phase4/deploy/production.json)逐个比对 88 份运行资源，实测切换标签页暂停，1440×900 标准档采样约 60 FPS。

[四档性能](artifacts/phase4/performance/mobile.json)在 Apple M2 的 Chrome 触屏模拟中各采集 240 帧，约 60 FPS。WebKit 局域网短样本约 30 FPS。另见[降档实验](artifacts/phase4/performance/canvas.json)和[桌面团战](artifacts/phase4/performance/pc.json)。这些结果仅描述本机浏览器。真实 iOS Safari、Android Chrome、系统边缘手势、持续发热和延迟仍待真机测试。
