# 诸神峡谷 · 云海天阙
大厅以苍炎回望天阙为焦点，深青阴影、鎏金与朱红作主色。左侧为飞白题字与主操作，选将沿用横向人物海报与深色衬底。原画见 assets/concept/sky.png。
战场为正交斜俯视，地面纵深投影系数 0.76。道路横穿画面，草地与碎石在两侧。金边白石建筑以红蓝宝石区分阵营。角色采用精绘、夸张肩甲及衣摆的透明动画帧，脚点对齐，统一左上光源、接触阴影、按纵深排序。人物站高约两个世界单位，血量和等级在动作外。横排四帧分别承担待机与背向、跑步、出招、技能与受创死亡。左右反射，向远景奔跑切背身。特效先铺范围再绘主体和短促命中高光，颜色按职业划分为烈橙、冰蓝和青绿。界面以金色细边、深青玻璃、衬线标题和可读的无衬线数值为主。

## 定稿对照

|场景|原画或概念依据|实际渲染|
|---|---|---|
|大厅|[云海天阙](assets/concept/sky.png)、[题字](assets/concept/logo.png)|[主界面](artifacts/screenshots/home0.jpg)|
|选将|[星璃](assets/concept/liSky.png)、[风羽](assets/concept/yuSky.png)|[技能区和原画](artifacts/screenshots/pick1.jpg)|
|战场|[场景物件](assets/concept/scenery.png)、[地面材质](assets/concept/terrain.png)|[基地](artifacts/screenshots/base.jpg)|
|战斗与 HUD|[姿态](assets/concept/yan.png)、[图标](assets/concept/icons.png)|[切片](artifacts/tool-verification/slash.jpg)、[团战](artifacts/screenshots/combat2.jpg)|

构图采用界面与战斗切片直接定稿。屏幕中心保留战场，左上小地图、上方比分、左下成长、中下技能、右下商店。玩家绿血条，友军蓝色，敌方红色，中立黄色。小兵攻速与命中时刻由模拟驱动。攻击四帧在约 0.15 秒进入伸展，受击高亮约 0.08 秒，死亡转倒地后淡出。场景按图集落地，没有将战场概念画用作整幅背景。高频特效使用 256 个循环槽，地面区域与在途飞行物直接按实体位置绘制。

## 第二期 · 触控布局
[移动设计](MOBILE_DESIGN.md) 说明投影、交互和性能参数。触控画面把主角留在水平 45% 附近，右侧留出进攻方向。摇杆和普攻用鎏金刻度、青玉与朱红区分，冷却保留技能底图。见 [移动瞄准](artifacts/mobile/gestures/move-aim.jpg)、[团战](artifacts/mobile/performance/battle-0.jpg) 和 [竖屏选将](artifacts/mobile/layout/webkit-pick-390.jpg)。
