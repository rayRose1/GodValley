# 诸神峡谷 · Gods Arena

PC 浏览器单路 3V3 人机 MOBA。选苍炎、星璃或风羽，与两名 AI 队友对抗三名敌方英雄。跟随兵线从左向右推进，拆掉两座塔，再击碎水晶。运行时不需要账户、数据库或外部素材服务。

![大厅](artifacts/screenshots/home0.jpg)
![星璃选将](artifacts/screenshots/pick1.jpg)
![风羽参战](artifacts/screenshots/combat2.jpg)

## 本地运行

推荐 Node 24、npm 和新版桌面 Chrome，窗口至少 1366×768。已有依赖可直接执行第二行。

```sh
npm ci --registry=https://registry.npmjs.org
npm run dev -- --host 127.0.0.1
```

打开 [本地开发版](http://127.0.0.1:5173/)。首次点击后解锁声音。纯静态生产包使用 `npm run build` 生成 dist，执行 `npm run preview` 可预览。

## Docker

```sh
docker compose up -d --build --wait
docker compose ps
```

打开 [本机容器版](http://127.0.0.1:8088/)。仅绑定本机，端口占用时用 `ARENA_PORT=8090 docker compose up -d --build --wait`。停止本项目用 `docker compose down`。

## 开局

点击“开始游戏”，点击头像选择英雄，再点“开始对战”。建议先按 P 购买逐风靴，沿主路长按 D 出发。让小兵先进入敌塔射程。建筑只能用普攻拆除，缺少兵线时伤害会大幅降低。随时可开商店，战绩、商店和设置打开时战斗暂停。

|输入|操作|
|---|---|
|W A S D 或方向键|移动，与瞄准独立|
|按住鼠标右键|朝鼠标移动，松开停步。预览技能时右键只取消施法|
|鼠标与左键|指向目标，单击普攻或按住持续攻击，攻击野怪时指向其附近|
|Q E R 或 1 2 3|按住预览，松开施放，右键取消。也可点击技能图标后左键施法|
|B 或 4|引导 4 秒回城，移动或受伤会中断|
|P / Tab / Esc|购买装备 / 按住看战绩 / 设置或关闭面板|

每件装备限购一次，最多 12 级。星璃的冰域能限制走位，风羽可边后撤边射击，苍炎可用冲锋接天火。草丛可隐藏行踪。详见 [策划和数值](GDD.md)。

## 开发与验证

TypeScript 负责固定步长模拟、渲染、输入和 UI。Canvas 2D 以斜俯视投影绘制分层地形与多方向动画图集。Web Audio 负责音乐和战斗事件。目录按 [模拟](src/sim)、[输入](src/input.ts)、[主循环](src/main.ts)、[投影](src/render.ts)、[动画](src/sprites.ts)、[特效](src/effects.ts)、[菜单](src/menus.ts)、[HUD](src/hud.ts) 和 [音频](src/audio.ts) 拆分。

```sh
sh scripts/setup-tools.sh
npm test
node --import tsx scripts/sim.ts
node scripts/music.mjs --verify
# 另开终端保持 5173 开发服运行
npm run e2e
# 8088 容器运行时，使用有窗口的 Chrome 执行真实标签页切换
ARENA_HEADED=1 node scripts/production.mjs
```

开发版专用 `?slice` 打开苍炎对练，`?pilot` 启用固定决策回放。生产版不提供调试接口。项目已带齐原图、提示词和本地资源。用 `node scripts/art.mjs` 重建 WebP，使用安装有 FFmpeg 的环境执行 `node scripts/music.mjs` 重建音轨。更多信息见 [工具](TOOLS.md)、[素材](ASSETS.md)、[设计](DESIGN.md)、[测试报告](TEST_REPORT.md) 和 [验收表](TASKS.md)。

## 边界

单人本机对战，刷新页面会丢失本局。图集以有限姿态、左右镜像和远向跑步帧表现方向，镜头为固定斜俯视。后续手机端可实现 TouchInput，把摇杆、拖动瞄准和松手施法映射到现有 Action，另配横屏安全区 HUD 和分辨率档位。当前仅面向桌面键鼠。
