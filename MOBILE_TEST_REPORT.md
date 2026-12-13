# 《诸神峡谷》二期工程交付与测试报告

**当前环境可验证的 P0 已通过。Android Chrome 与 iPhone Safari 真机待验。** PC 与触控共用一个生产包，一套 3V3 模拟与一期资源。二期加入设备切换、双手操作、触控 HUD、页面适配、音频恢复与独立画质。详见 [P0 逐组验收及 P1 范围](MOBILE_TASKS.md)、[模块和算法](MOBILE_DESIGN.md)、[证据目录](artifacts/mobile)。

## 启动和复测

已有依赖时本地开发执行 `npm run dev -- --host 127.0.0.1`，打开 [开发版](http://127.0.0.1:5173/)。首次安装、测试命令和网络排查见 [README](README.md)。本机 Docker 可执行 `docker compose up -d --build --wait`。手机试玩建议在可信 Wi-Fi 下执行 `sh scripts/lan.sh`，等价部署命令如下。

```sh
export LAN_IP="$(ipconfig getifaddr en0)"
ARENA_PORT=8090 docker compose -p gods-arena-mobile -f docker-compose.yml -f docker-compose.lan.yml up -d --build --wait
```

[实际监听](artifacts/mobile/deploy/ports.txt) 为 127.0.0.1 和 192.168.0.107 的 8090 端口。[宿主机通过私网地址访问](artifacts/mobile/deploy/lan.json) 时，桌面 Chrome、Chrome 移动模拟、WebKit 均能打开、购装、施法，页面无未捕获异常。核对首页、脚本、地形和音乐内容及缓存头。开发入口在生产包中不可用。[WebKit 运行截图](artifacts/mobile/deploy/lan-webkit.jpg)。换网后重跑脚本，以打印的地址为准。未从另一台手机跨设备连接。

## 测试边界

开发机为 Apple M2 arm64，macOS 27.2.1，Node 25.9.0，Playwright 1.66.0。复用项目 Playwright Interactive 和系统 Chrome 158.0.8127.109。新增项目本地 WebKit 27.2 和测试脚本，无新增运行依赖或技能包。[工具来源与安装](TOOLS.md) 记录了缓存和验证办法。[隔离安装](artifacts/mobile/deploy/install.txt) 用缓存执行 npm ci，安装 63 包。[单测](artifacts/mobile/tests.txt) 四文件 43/43 通过，[类型检查与 Vite 构建](artifacts/mobile/build.txt) 通过。

|实际环境|执行范围|
|---|---|
|桌面 Chrome|键鼠、截图、三局回放、真实窗口失焦、生产资源与性能|
|Chrome 移动模拟|isMobile 与 hasTouch，DPR 2 或 3，Playwright tap 和 CDP Input.dispatchTouchEvent。浏览器派发可信指针事件，含多指与取消|
|Playwright WebKit|移动视口、触摸点按、面板和重开。部分拖动以强制触控模式下鼠标执行，未做 WebKit 原生多指验证|
|合成与插桩|单测构造输入，主动释放捕获，模拟安全区、地址栏缩高、失焦、页面事件和全屏拒绝。Clock 用于逻辑与慢帧实验，不参与 FPS 结论|
|真实手机|未找到已连接的可用 Android 或 iOS 设备，未验证。桌面原生 Safari 和 Edge 也未单测|

## 页面、方向和恢复

[Chrome](artifacts/mobile/layout/chrome.json) 与 [WebKit](artifacts/mobile/layout/webkit.json) 各通过 72 组检查。横屏 568×320、667×375、844×390、852×393、873×393、932×430、960×432，竖屏 375×667、390×844、393×852、430×932。竖屏可浏览大厅、选择英雄，入局提示旋转，转横后检查 HUD 和面板。所测控件边界、相互遮挡及页面溢出检查通过。模拟四边安全区和 844×348 可见高度，另测 568×280 极限高度。

[大厅](artifacts/mobile/layout/chrome-home-390.jpg) · [选将](artifacts/mobile/layout/webkit-pick-390.jpg) · [加载](artifacts/mobile/layout/chrome-loading.jpg) · [旋转提示](artifacts/mobile/layout/chrome-turn.jpg) · [安全区](artifacts/mobile/layout/webkit-insets.jpg) · [商店](artifacts/mobile/layout/chrome-shop-568.jpg) · [战绩](artifacts/mobile/layout/webkit-stats-568.jpg) · [设置](artifacts/mobile/layout/webkit-settings-568.jpg)

主动中断地形请求后出现 [重试入口](artifacts/mobile/layout/chrome-retry.jpg)，解除拦截后成功进局。核对买鞋扣款、战绩、静音及分路音量、模式切换、画质分开保存。两引擎各重开三次，装备归零，风羽位移每次只触发一次。三指中断测试确认切后台、转屏不补算时间，不残留移动或施法。[音频采样](artifacts/mobile/pc/audio.json) 的 4 首音乐、28 个音效均解码且有信号，静音峰值 0。实测范围为浏览器数字音频。

## 触控与三名英雄

[39 个检查点、指针序列与三段战斗](artifacts/mobile/gestures/result.json) 使用 844×390、DPR 3。固定和浮动摇杆覆盖中心死区、八向转动、限幅、出界及松手，另用单测覆盖全角度。点按普攻一次，长按两秒追加三次，松手计数停在四次。补测长按目标死亡重选、死亡后旧触点无效。双指移动时可拖动、释放或取消，先松摇杆仍可瞄准。主动丢失捕获及 touchCancel 后恢复。三档不同像素尺寸下区域技能均可拖到 8 世界单位。无效释放与取消不消耗冷却。

|正常速度触控战斗|本人技能事件，各一次|普攻选中英雄次数|伤害|
|---|---|---:|---:|
|苍炎|slash、dash、fire|2|916|
|星璃|missile、ice、star|2|1429|
|风羽|pierce、wind、rain|1|644|

![边移动边瞄准](artifacts/mobile/gestures/move-aim.jpg)

[取消区](artifacts/mobile/gestures/move-cancel.jpg) · [苍炎](artifacts/mobile/gestures/aim-0.jpg) · [星璃](artifacts/mobile/gestures/ultimate-1.jpg) · [风羽](artifacts/mobile/gestures/skill2-2.jpg)

## 完整对战

[脚本](scripts/mobile-match.mjs) 从页面选风羽，读取快照决策，仅经点按和 CDP 触控操作。Chrome 移动模拟 844×390、DPR 2，Clock 每次推进 50 毫秒，开发版 speed=5，模拟仍以 60 Hz 步进。未写入血量、比分或胜负。以下时长均为游戏时间。

[整局记录](artifacts/mobile/match/match.json) 含 188 次 touchStart、300 次 touchMove 和 173 次 touchEnd 调用。购装、回城、阵亡、复活、推塔至水晶结算共 481.07 秒。蓝方击杀 14 比 23 落后，摧毁敌方水晶获胜。本人 12 级、六件装备、2 击杀 12 死亡 9 助攻、累计收入 6662、伤害约 64466。324 次普攻目标包括英雄 154、近战兵 85、远程兵 36、塔 19、水晶 10、狼 20。三技能各触发 44、12、15 次。全场倒塔四次，水晶及胜利曲各一次。

结算检查全部 11 个尺寸。再开局 1.25 秒时比分 0 比 0、背包清空、战斗曲累计启动两次。另保留最终 HUD 和音频微调前的 [519.30 秒败局](artifacts/mobile/match/earlier-defeat/match.json)，比分 10 比 33。

[回城](artifacts/mobile/match/recall.jpg) · [团战](artifacts/mobile/match/fight.jpg) · [推塔](artifacts/mobile/match/tower.jpg) · [水晶](artifacts/mobile/match/core.jpg) · [横屏胜利](artifacts/mobile/match/end-844.jpg) · [竖屏结算](artifacts/mobile/match/end-390.jpg) · [失败](artifacts/mobile/match/earlier-defeat/end-844.jpg) · [重开](artifacts/mobile/match/restart.jpg)

## 性能和资源

[Docker 生产包实测](artifacts/mobile/performance/mobile.json) 在开发机 Chrome 移动模拟 844×390、DPR 3，风羽移动参团后每档采样 240 帧，约 4 秒。帧率来自实际 requestAnimationFrame，P95 为相邻帧间隔的第 95 百分位。四个窗口均未记录长任务。

|画质|Canvas 像素|FPS|P95 毫秒|窗口内脚本总毫秒|
|---|---|---:|---:|---:|
|自动|1620×749|60.06|17.6|252|
|流畅|861×398|60.05|17.1|232|
|标准|1266×585|60.05|17.6|265|
|精细|1620×749|60.11|17.6|260|

从本地打开到摇杆出现 623–866 毫秒，Resource Timing 资源编码体积合计由大厅 1,228,985 字节增至战斗后 10,032,111 字节，不含主文档。[Canvas 插桩](artifacts/mobile/performance/canvas.json) 标准档约 60 帧，出生点到团战 drawImage 调用从 4554 增至 4852，fill 从 300 增至 6851，小地图约更新 14 次。这是 Canvas API 计数，无法直接推算 GPU 绘制次数。人为设置 100 毫秒慢帧后宽度从 1620 降到 1266 再到 861。

完整局每 90 游戏秒回收垃圾后 JS 堆约 4.05、4.20、4.21、4.23、4.37 MB，重开后 4.15 MB。该窗口未见明显持续泄漏。另在私网地址出生点采样各 120 帧，桌面 Chrome 59.59、Chrome 移动模拟 59.53、WebKit 30.02 FPS。WebKit 样本帧率较低，原因未确定。开发机短测无法预测手机持续团战、耗电或热降频。

## PC 回归

[一期基线](artifacts/mobile/baseline/pc.json) 与 [本次对照](artifacts/mobile/performance/pc.json) 同机 1440×900，风羽购靴、按 D、左键普攻并施放三个技能，游戏时间均为 10.82 秒。含菜单停顿的累计帧率从 58.36 到 58.43 FPS，战斗 240 帧 P95 从 16.7 到 16.8 毫秒。未观察到明显退化。

[键鼠及回放](artifacts/mobile/pc/playtest/all.json) 覆盖 1366×768、1440×900、1920×1080，大厅、选将、相机、动画、AI、兵线、野怪、塔、水晶、商店和结算。三段键鼠战斗均用完三个技能，依次造成 2361、514、923 伤害。三场固定决策加速回放分别为 452.87 秒 22 比 17 胜、469.12 秒 19 比 17 负、467.28 秒 19 比 22 胜，与一期比分一致。[画面](artifacts/mobile/pc/screenshots) 和 [窄窗键鼠](artifacts/mobile/deploy/movement.json) 另含方向键、右键、数字键、鼠标施法及回城。

[有窗口的生产 Chrome](artifacts/mobile/deploy/production.json) 核对 70 个资源、调试接口移除和切换标签自动暂停。标准档 1440×900 在 6.011 秒内记录 361 帧，60.06 FPS，P95 17.8 毫秒。

## 复查与修复

- 一期页面在 568 宽度有裁切，重排选将和面板。[初始模板](artifacts/mobile/pages/before-568.jpg) 与 [调整后模板](artifacts/mobile/pages/after-568.jpg) 仅用于版式比较，另有上述实际运行截图。
- 第三指打开面板曾超时，补上非主指按下和松开的命中判断。[失败](artifacts/mobile/gestures/before-menu.json) 与 [修复后](artifacts/mobile/gestures/menu.jpg)。
- 小屏带安全区时，回城与血条间距检查曾为负。调整后分别余 4 和 4.625 CSS 像素。还修复了后台松手唤醒声音的问题。[修复前](artifacts/mobile/layout/before-interrupt.json) 与 [复测](artifacts/mobile/layout/interrupt.json)。
- 视野向推进方向留白，降低冷却遮挡，增大标签，死亡时立即刷新血量。[原战斗](artifacts/mobile/match/before-fight.jpg) 与 [调整后](artifacts/mobile/match/fight.jpg)，[原阵亡](artifacts/mobile/match/before-dead.jpg) 与 [调整后](artifacts/mobile/match/dead.jpg)。
- 星璃测试曾在释放大招前阵亡，调整测试停步位置后复测，未改变数值。并发浏览器负载下曾有一次限时位移断言失败，开发与生产环境单独执行均通过。保留按脚本分开运行的复测方式。

## 待验项

当前未发现阻断核心玩法的未解决错误。手机系统回收页面或刷新会丢失本局。实体设备仍需检查跨设备网络、刘海和浏览器栏、系统边缘手势、锁屏恢复、触控延迟、扬声器及长时间性能。按 [真机验收清单](README.md#真机验收清单) 分别在 Android Chrome 与 iOS Safari 打开私网链接，横屏逐英雄试双指、购装与取消，切后台返回，打到结算并重开，记录设备、系统、浏览器和实测数据。
