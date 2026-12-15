# 诸神峡谷 · Gods Arena

PC 键鼠与手机横屏触控共享的单路 3V3 人机 MOBA。从孙悟空、玄岳、灵汐、苍炎、星璃和风羽中任选一人，与两名 AI 队友对抗三名敌方英雄。跟随兵线从左向右推进，拆掉两座塔，再击碎水晶。运行时不需要账户、数据库或外部素材服务。

**第四期 · 齐天入阵**　默认选中孙悟空。点「训练场」试招，或通过「阵容」挑两名队友再开局。上方野区的玄曜在 1 分 10 秒苏醒，留意小地图的皇冠。详见[第四期玩法与验证](PHASE4.md)。

 选将右上角可切换简单、普通、困难和专家。战场点击敌方头像锁定，重复点击解除。技能收招前 0.2 秒可以提前输入下一招。商店提供 24 件装备，每位英雄有三套推荐。详见 [第三期说明与实测](PHASE3.md)。

![孙悟空选将](artifacts/phase4/academy/pc-hero-3.jpg)
![横屏练习身外化身](artifacts/phase4/academy/touch-r-3.jpg)

## 本地运行

开发推荐 Node 24、npm 和新版 Chrome。桌面建议 1366×768 或更大，手机横屏已模拟至 568×320。已有依赖可直接执行第二行。

```sh
npm ci --registry=https://registry.npmjs.org
npm run dev -- --host 127.0.0.1
```

打开 [本地开发版](http://127.0.0.1:5173/)。首次点击后解锁声音。纯静态生产包使用 `npm run build` 生成 dist，执行 `npm run preview` 可预览。

## 手机试玩与局域网部署

若已运行局域网预览服务，直接用手机访问该服务，保持电脑唤醒。要改用容器部署，先停止同端口预览服务。推荐使用 Docker Desktop 和 Node。电脑和手机连同一可信 Wi-Fi，在项目根目录执行以下命令。

```sh
ipconfig getifaddr en0
sh scripts/lan.sh
```

脚本会打印手机访问链接。PC 也可以打开同一链接，或访问 [二期本机版](http://127.0.0.1:8090/)。这是同一容器提供的静态页面，每台设备独立对战。二期单独使用 Compose 项目 gods-arena-mobile，保留原来 8088 的服务。关闭二期用 `docker compose -p gods-arena-mobile down`。

如果 Wi-Fi 接口不叫 en0，macOS 可在“系统设置 → Wi-Fi → 详细信息 → TCP/IP”查看 IPv4，Windows 可运行 `ipconfig`，Linux 可运行 `ip -4 addr`。把实际地址填入 `LAN_IP`，例如在 POSIX 终端执行以下命令。

```sh
export LAN_IP="$(ipconfig getifaddr en0)"
# 非 en0 环境将上行改成 export LAN_IP=实际私有IPv4
sh scripts/lan.sh
# 或直接用 Docker Compose
ARENA_PORT=8090 docker compose -p gods-arena-mobile -f docker-compose.yml -f docker-compose.lan.yml up -d --build --wait
```

只有开发时需要 Vite 局域网访问。确保 LAN_IP 为本机私网地址后执行 `npm run dev -- --host "${LAN_IP:?请指定本机私有地址}" --port 5174 --strictPort`，手机访问 `http://电脑私有IPv4:5174/`。只在可信局域网使用，结束时按 Ctrl+C。手机上的 localhost 指手机自身。

连不上时先在电脑打开同一个私网链接，检查 `docker compose -p gods-arena-mobile ps`、地址是否变化、端口是否占用。更换 Wi-Fi 后重新运行脚本。访客网络、设备隔离、VPN 和防火墙可能限制互访。使用允许设备互访的可信网络，保留系统安全设置，无需公网转发。端口冲突可用 `ARENA_PORT=8091 sh scripts/lan.sh`。

## 横屏操作

进入大厅后点“开始游戏”，选英雄、点“开始对战”。竖屏对战会暂停，转横后继续。可尝试全屏，若浏览器拒绝，关掉手机的方向锁并手动旋转即可。首次点击激活声音，右上角设置可以取消静音，分别调节音乐、音效。

左下摇杆拖动移动，松手停步。右下大按钮点按普攻、按住连击，兵和塔分别优先清兵与攻击建筑。三个技能沿弧线排列，轻点自动瞄准，拖动指定方向或落点，松手释放。移入红色取消区再松手可放弃施法。没有目标时可拖动指定方向，位移按朝向或摇杆方向，自身技能原地施放。底部回城，左上金币开商店，右上查看战绩和设置。可切换固定或浮动摇杆、大小、瞄准灵敏度及自动、流畅、标准、精细画质。电脑可在设置切换触控模式，用鼠标试拖单个控件。

![触控战场](artifacts/phase3/gestures/move-aim.jpg)

## Docker 本机部署（沿用一期默认端口）

```sh
docker compose up -d --build --wait
docker compose ps
```

打开 [本机容器版](http://127.0.0.1:8088/)。仅绑定本机，端口占用时用 `ARENA_PORT=8091 docker compose up -d --build --wait`。停止本项目用 `docker compose down`。

## 开局

点击“开始游戏”，点击头像选择英雄，再点“开始对战”。建议先按 P 购买逐风靴，沿主路长按 D 出发。让小兵先进入敌塔射程。建筑只能用普攻拆除，缺少兵线时伤害会大幅降低。随时可开商店，战绩、商店和设置打开时战斗暂停。

|输入|操作|
|---|---|
|W A S D 或方向键|移动，与瞄准独立|
|按住鼠标右键|朝鼠标移动，松开停步。预览技能时右键只取消施法|
|鼠标与左键|指向目标，单击普攻或按住持续攻击，攻击野怪时指向其附近|
|Q E R 或 1 2 3|按住预览，松开施放，右键取消。也可点击技能图标后左键施法|
|B 或 4|引导 4 秒回城，移动或受伤会中断|
|F / 点击敌方头像|依次锁定附近可见敌人，循环到最后解除。点击当前头像也可解除|
|P / Tab / Esc|购买装备 / 按住看战绩 / 设置或关闭面板|

商店点装备图标查看详情，点价格购买，点已装备物品可出售。每系限一件，基础装升级时全额抵扣。右侧选择职业出装后点下方按钮买下一件。预购后，钱够时战场上会出现购买按钮，仍需手动确认。出售返还总价的 70%。

英雄最多 12 级。星璃的冰域能限制走位，风羽可边后撤边射击，苍炎可用冲锋接天火。草丛可隐藏行踪。详见 [策划和数值](GDD.md)。

## 开发与验证

TypeScript 负责固定步长模拟、渲染、输入和 UI。Canvas 2D 以斜俯视投影绘制分层地形与多方向动画图集。Web Audio 负责音乐和战斗事件。目录按 [模拟](src/sim)、[输入](src/input.ts)、[主循环](src/main.ts)、[投影](src/render.ts)、[动画](src/sprites.ts)、[特效](src/effects.ts)、[菜单](src/menus.ts)、[HUD](src/hud.ts) 和 [音频](src/audio.ts) 拆分。

```sh
sh scripts/setup-tools.sh
npm test
node --import tsx scripts/sim.ts
node scripts/music.mjs --verify
# 另开终端保持 5173 开发服运行
npm run e2e
# 用当前分支重新构建 8088 容器后，使用有窗口的 Chrome 执行真实标签页切换
ARENA_HEADED=1 node scripts/production.mjs
```

开发版专用 `?slice` 打开苍炎对练，`?pilot` 启用固定决策回放。生产版不提供调试接口。项目已带齐原图、提示词和本地资源。用 `node scripts/art.mjs` 重建 WebP，使用安装有 FFmpeg 的环境执行 `node scripts/music.mjs` 重建音轨。更多信息见 [工具](TOOLS.md)、[素材](ASSETS.md)、[设计](DESIGN.md)、[测试报告](TEST_REPORT.md) 和 [验收表](TASKS.md)。

## 边界

单人本机对战，刷新页面会丢失本局。图集以有限姿态、左右镜像和远向跑步帧表现方向，镜头为固定斜俯视。手机需要支持 Pointer Events、Canvas 2D 和 WebP。当前已验证桌面浏览器模拟，真实 Android Chrome 和 iOS Safari 待验。

## 双端验证

[移动设计](MOBILE_DESIGN.md) · [验收表](MOBILE_TASKS.md) · [实测报告](MOBILE_TEST_REPORT.md) · [截图及记录](artifacts/mobile)

第四期回归结果保存在 [artifacts/phase4](artifacts/phase4)，[第三期](artifacts/phase3)与二期记录继续保留。先完成工具安装，运行 `npm test`、`npm run build`，另开终端保持 5173 开发服。每条浏览器命令单独运行，性能采样时尽量避免其它负载。开发版还支持 `?speed=5` 加速固定步进，生产构建移除测试入口。

```sh
node scripts/mobile-menu.mjs
node scripts/mobile-layout.mjs
node scripts/mobile-interrupt.mjs
node scripts/mobile-gestures.mjs
node scripts/mobile-match.mjs
node scripts/mobile-match.mjs --wu
node scripts/phase4.mjs
node scripts/mobile-profile.mjs
node scripts/mobile-benchmark.mjs
npm run e2e
node scripts/music.mjs --verify
# 先用 sh scripts/lan.sh 启动二期容器
node scripts/mobile-lan.mjs
node scripts/mobile-performance.mjs
ARENA_PORT=8090 node scripts/movement.mjs
ARENA_PORT=8090 ARENA_HEADED=1 node scripts/production.mjs
```

## 真机验收清单

分别用 Android Chrome 和 iPhone Safari 完成一遍，记录机型、系统、浏览器版本、画质和现象。

1. 从手机打开脚本打印的地址，竖屏查看大厅、选将与设置。进局转横，收放地址栏、左右翻转，确认安全区、英雄、地图和全部按钮可见。
2. 试固定和浮动摇杆，八向转动、出界和松手。左手持续移动，右手长按普攻、切换兵塔、拖动与取消技能。确认取消不进冷却，左手仍可走。六名英雄逐一测试。
3. 试商店、战绩、回城、音量和静音。瞄准时切应用、锁屏再返回，继续后检查无残留移动、攻击、误放或音乐叠加。
4. 至少打一整局到结算，核对战绩，重新开局。切换画质，记录团战、发热后帧率与卡顿。可用 Android 远程调试或 Safari Web 检查器采样，实测结果与模拟记录分开保存。
