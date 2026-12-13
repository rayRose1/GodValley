# 诸神峡谷 · 一期实测报告

2026-12-13，macOS 27.2.1 arm64，Apple M2，Chrome 158.0.8127.109。生产镜像在本机端口 8088 上通过健康检查，70 份运行资源与源文件逐字节相同。单元测试 25/25，三个职业的键鼠操作和三局加速浏览器比赛均通过。[验收表](TASKS.md) 按 P0 编号列出范围。

## 验证层次

1. [工具探针](artifacts/tool-verification/probe.json) 验证 Sharp 透明度、WebP 裁切、浏览器点击、音频播放进度和截图。切片使用正式苍炎帧、红方战士、塔和地形。按 D、鼠标瞄准、按 Q 预览、松开释放、按住左键并施放 R，记录了攻击、受击、冷却和 527 点伤害。[预瞄](artifacts/tool-verification/aim.jpg) · [命中](artifacts/tool-verification/slash.jpg) · [原始记录](artifacts/tool-verification/slice.json)
2. [Vitest 测试](tests/sim.test.ts) 和 [切片单测](tests/slice.test.ts) 涵盖属性、普攻、护甲、九技能、重复命中限制、击杀助攻、复活、回城与中断、道具与金币、经验、刷兵、塔和水晶保护、野怪重生、草丛与碰撞、AI 状态、重开和结算冻结。两文件 25 项全过。TypeScript 检查、Vite 构建和镜像内 npm ci 均成功。[验证日志](artifacts/tool-verification/environment.txt)
3. [Playwright 正常速度键鼠记录](artifacts/playtest/all.json) 在同一 Chrome 会话从大厅开始，分别点击三位英雄，购买逐风靴，Tab 查看战绩，Esc 暂停恢复，右键取消预瞄，移动至交战点，鼠标持续攻击、按下并释放 Q/E/R。苍炎另走四方向并完成 B 引导，观察到回泉事件。三局均出现玩家对敌方英雄的普攻，三套四种动作事件全部有记录。控制实际来自浏览器输入接口。战绩值取自采样时刻，随操作时间波动。
4. [加速浏览器对局](artifacts/playtest/all.json) 走同一选将和结算页，开发环境用 [控制器](tests/pilot.ts) 每 0.1 模拟秒提交普通动作，每渲染帧推进 10 组，每组仍按 60 Hz 更新。为保证回放速度，跳过部分瞬态粒子。没有直接改血、金币或胜负。比赛均发生清兵、死亡、重生、购装、英雄交战、推塔及水晶被摧毁，结算后点击再来一局，检查新时钟并返回大厅。完整局为控制器操作，正常速度键鼠验证覆盖开局和交战，未安排真人连续打满整场。

|英雄|正常键鼠窗口|实操片段伤害|加速局时间|蓝方比分|玩家击杀 / 死亡 / 助攻|结果|
|---|---|---:|---:|---:|---:|---|
|苍炎|1366×768|2319|452.87 秒|22 比 17|2 / 11 / 9|[胜利](artifacts/screenshots/end0.jpg)|
|星璃|1440×900|514|469.12 秒|19 比 17|8 / 3 / 7|[战败](artifacts/screenshots/end1.jpg)|
|风羽|1920×1080|925|467.28 秒|19 比 22|6 / 5 / 11|[胜利](artifacts/screenshots/end2.jpg)|

三名玩家分别对塔发起 6、15、19 次普攻。苍炎和风羽分别对水晶发起 3、1 次普攻。星璃局击杀领先但蓝方水晶被摧毁，符合胜负规则。[独立模拟](artifacts/playtest/sim.json) 另覆盖三场玩家无操作的对局，分别 398.67、337.68、301.45 秒结束。固定场景和确定性决策可复现，不能据此推断所有玩家时长或胜率。

## 三轮审查和修复

**功能和稳定性**　检查了技能重复结算、阵亡后越权操作、装备重复购买、回城中断、重置、快速音乐切换与面板操作。修复正对塔心直行卡住、暂停时输入状态残留，以及第一轮脚本在弹窗与大厅同名按钮之间的定位冲突。生产版另测全屏往返、三个画质档、失焦、点击战绩、回城中断、商店和退出。首轮无头切页没有触发暂停，补充 visibilitychange 处理，并关闭 Playwright 持续聚焦模拟后用同一可见窗口切页，document.hasFocus() 从 true 变成 false，自动暂停通过。页面未捕获异常和资源错误均为零，生产链接附带测试参数也无法进入对练或读取调试状态。

**视觉**　按三个目标窗口检查大厅、选将、战斗和结算的关键控件边界，记录未见裁切。回看单挑、三套实战、回城、商店、战绩与结算。实战沿用原画色彩、角色装束和武器，牺牲部分肖像细节换取战斗辨识度。减轻大厅首帧变暗，预解码图标并固定尺寸，用镜像延伸消除草纹直线，为敌方小兵单独生成红色布料。调高伤害文字，合并 0.38 秒内的连续金币飘字，追加苍炎回归验证。[大厅早期](artifacts/playtest/before.jpg) → [当前](artifacts/screenshots/home0.jpg) · [首次商店](artifacts/playtest/before-shop.jpg) → [当前](artifacts/screenshots/shop.jpg) · [团战早期](artifacts/playtest/before-combat.jpg) → [当前](artifacts/screenshots/combat0.jpg) · [合并验证](artifacts/playtest/gold.json)

**玩法与节奏**　实操对比近战贴身扇形、法师地面控制、射手穿透走位。加入普攻半径、玩家定位箭头、出发提示、右键放弃施法与镜头回看终局水晶。初期一局挂机超过 960 秒仍僵持，调整后期小兵强化、攻坚优先级及水晶早期保护后，同样六种测试均在 5–10 分钟内结束。结算图和 [战绩面板](artifacts/screenshots/live-score.jpg) 使用真实数据。

## 性能与音频

[最终容器浏览器记录](artifacts/performance/production.json) 来自可见 Chrome，1440×900 视口，标准画质。风羽沿主路推进，在六英雄接战期间持续普攻并施放技能。6.011 秒内收到 361 次 requestAnimationFrame 回调，约 **60.06 FPS**，帧间隔 P95 为 **17.4 毫秒**。浏览器报告 ANGLE Metal Apple M2，未显示 SwiftShader。指标是网页帧调度，未对 Canvas 每次绘图的硬件路径单独追踪。采样结束后再截图。初次切片含启动和连续截图，墙钟均值只有 9.26 FPS，单独测量无截图的 4 秒为 60 FPS。切片与最终局的场景和测量方式不同，不能当作性能提升倍数。高分辨率、密集叠加与截图会增加开销。已做图集缓存、可视剔除、固定 256 个特效槽、AI 降频、音频限流和画质缩放。没有跨平台或长时热稳定性结论。

[音频检测](artifacts/tool-verification/audio.json) 显示 4 首音乐与 28 个音效全部解码，有非零输出，静音峰值为 0，场景切换和快速重开验证通过。大厅 72 秒、战斗 64 秒循环，胜败短曲不循环。音量与静音由游戏设置分开控制。验证对象为数字输出，未测物理扬声器。[制作与响度](assets/audio.md)

## 部署与限制

[构建及健康日志](artifacts/tool-verification/docker-build.txt) 记录 Node 24 Alpine、NGINX、镜像更新和最终 healthy 状态。[生产战场](artifacts/screenshots/production.jpg) 使用本机 Docker 服务。资源比对、界面与失焦重测在最后版本完成，完整三局在合并金币显示和增加页面隐藏处理之前完成，之后未改战斗规则。当前未发现阻断核心玩法的 JavaScript 错误。仍可见有限帧切换、镜像换手、密集伤害数字偶有重叠，未覆盖其他浏览器或移动端。

## 移动回归 · 内置浏览器

734×775 下原版苍炎向左走到地图边界后完全移出画面。镜头现按视口动态限位，开战和关面板时聚焦战场，接收载入期间保持按下的移动键，支持仅返回 key 的事件与方向键。新增镜头、坐标逆变换及输入测试后 30/30 通过。Docker 已重新构建，执行 `node scripts/movement.mjs` 验证读图时按住 D 和从暂停恢复后分别按 A、W、S、D、方向下，小地图绿点逐次向对应方向移动。[位移记录](artifacts/playtest/movement.json) · [左边界画面](artifacts/screenshots/left-edge.jpg)

## 快捷键冲突回归

生产容器重新构建并通过健康检查，构建与 32 项单测通过。用 Chrome 运行 `node scripts/movement.mjs`，注入两种模拟拦截器。先注册的 document 捕获监听器未收到 WASD 和 Q，四个方向的位移正确，Q 可右键取消，正常释放后进入冷却。改为在游戏加载前由 window 捕获并吞掉全部字母键，确认 D 被拦截，方向右键和鼠标右键仍使小地图横坐标分别从 16 增至 30、从 30 增至 47，松开后停止。数字 2 与点击第三个技能图标后左键施法均进入冷却，4 键开始回城。未复现用户设备上的具体浮窗，无法确认拦截来源。[测试记录](artifacts/playtest/movement.json) · [技能与回城画面](artifacts/screenshots/controls.jpg)

## 第二期回归
一期正文与截图按原始版本保留。[二期实测报告](MOBILE_TEST_REPORT.md) 对照 0b34ae3 基线，覆盖双端、加速触控完整对局、三英雄键鼠与 Docker。最新回归证据写入 artifacts/mobile，不覆盖本报告引用的一期结果。
