# CLAUDE.md — 央街·芬治 黄昏（Yonge × Finch Dusk）

始终用**中文**和用户交流。开工先读本文件，再看 `docs/HANDOFF.md`（详细交接：已完成内容、已知问题和优先级、调试技巧）。

## 项目一句话
浏览器里跑的第一人称打僵尸游戏，地图 1:1 还原多伦多北约克 Yonge St × Finch Ave 路口（以 (0,60) 为圆心、半径 380 m 可玩）。目标“3A 质感 + 真实地图”，当前最核心：**一眼认出这是真实的 Yonge/Finch**。

## 技术栈
- three.js r170（WebGLRenderer + EffectComposer），esbuild 打包成**单个 HTML**。
- 试玩链接只用 GitHub Pages：https://looktar.github.io/Looktar-yonge-finch/ （`main` 合并后自动发布，网址区分大小写）。claude.ai artifact（4PRSuvUCvZC57hKZHgX5jd、57bd93be）不再更新。
- 依赖：three r170、n8ao（环境光遮蔽，CC0）。n8ao 会引用 `postprocessing`，构建时用 `--alias` 指到 `src/pp_stub.js`，不打包进来。

## 常用命令
```
npm ci            # 只第一次
npm run build     # = python3 build.py：src/main.js → dist/game.js → 内联进 src/index.html 的 /*GAME*/ → dist/index.html（版本号取 package.json）
npm run check     # 确认提交的 dist/index.html 和 src/ 一致（CI 会查）
npm run lint && npm test   # ESLint + Vitest 单元测试（tests/unit/，约 1 秒）
npm run smoke     # Playwright 冒烟：桌面 + iPhone 横屏，出画面、无报错、非全黑全白、打一场小战斗，截图到 test-results/smoke/；再让机器人打 12 个点位的整波（共约 2 分钟）
npm run serve     # http://localhost:8765/ （必须走 http，file:// 下角色 json 被 CORS 拦）
```
- 无头截图：Playwright 预装的 Chromium，`--use-angle=swiftshader`，软件渲染约 2 FPS 属正常。云端环境里**不要**运行 `playwright install`（CI 里要）。

## 工作规则（照 project905）
- 进度看 `docs/PROGRESS.md`，决定记 `docs/DECISIONS.md`（D-xx 只增不改），以后的想法写 `docs/BACKLOG.md`，外来素材登记 `CREDITS.md`。
- 每个改动开新分支，提 PR 合并进 `main`；PR 模板在 `.github/PULL_REQUEST_TEMPLATE.md`。
- 合并前：`npm run build && npm run check && npm run lint && npm test && npm run smoke` 全绿，冒烟截图亲自看一遍。
- 每次更新完，回复用户时都要附上试玩链接 https://looktar.github.io/Looktar-yonge-finch/ （用户要求）。
- 发版时改 `package.json` 的 `version`（菜单底部显示），再 `npm run build`。
- `main` 推送后 GitHub Actions 自动发布 `dist/` 到 GitHub Pages：https://looktar.github.io/Looktar-yonge-finch/ （网址区分大小写；仓库 Settings → Pages → Source 已选 GitHub Actions）。
- 已知但还没修的 bug 先写成 `it.fails` 测试。

## 目录
```
build.py           打包脚本
src/main.js        渲染器/灯光/后期/武器/僵尸 AI/波次/HUD/主循环；window.__yf 暴露调试对象
src/buildings.js   建筑解析 + 分风格立面 shader + 阳台/招牌/雨篷/屋顶
src/facade.js      立面模块实例化（近细远简）、开间排列 layBays()；模块数据 data_kit.js 由 tools/blender_facade.py 生成
src/trees.js       有叶的树和绿篱（叶片卡片、风、远近两级）；树的位置大小来自 data_tl.js
src/world.js       碰撞网格、道路、地面、路灯、信号灯、车、树、边界、小地图；调用 buildCity()
src/cull.js        手机用的实例剔除 InstanceCuller：视锥、距离、背面模块；阴影重画那一帧保留四周一圈
src/slim.js        手机用：共用顶点 weld()、大网格分块 slim()、远处粗模 cluster()；mesh.userData.far 是距离上限（米）
src/nav.js         僵尸寻路：Nav 流场（格子间能否走过，含灯杆和树）、Walker（侧移、卡死判断）
src/combat.js      命中和受击的纯逻辑：PART 部位和倍率、hitPart()、Body（弹簧受击、跪下）、fallOf()/fallAt() 倒地、Trigger 按键缓冲、aimSlow()；材质编号 MAT
src/impact.js      弹着点：surfaceAt() 判断材质、火花碎屑、弹痕和血迹（一个实例网格）
src/sound.js       录音库 Bank（dist/snd/fx.mp3，位置表 data_snd.js 由 tools/build_sounds.py 生成）、左右方位；fx.js 的 Sfx 先用录音，没有就用合成
src/dynres.js      自动分辨率的策略（纯逻辑，有单元测试）
src/gas.js         加油站 5571 Yonge（虚构品牌 FINCH FUEL）：GAS.site 地块、雨棚、加油机、价格立柱、GAS_CARS；便利店门面在 shops.js 的 FRONTS（b: 60）
src/park.js        Olive Square 公园（5575 Yonge）：自己的坐标系（e 离街、s 沿街）、铺装、石墙、草坡、花池；parkHeight() 地面高度、parkShrubs() 灌木
src/street.js      人行道、斑马线、围栏、电线杆、高压塔、消防栓、站牌；nearestRoad()
src/fx.js          粒子、实拍天空 photoSky() / loadSky()（后备 makeSky()）、太阳 SUN、合成音效 Sfx
src/zombie.js      Mixamo 骨骼角色（只用 Soldier）加载/僵尸化/程序化姿态
src/kit.js         零件库（照 Saltline）：倒角盒、旋转体、带孔挤出、管线；顶点 AO + 边缘磨损；按材质合并
src/surf.js        程序贴图：噪声库 + 材质家族（阳极氧化、磷化钢、聚合物、橡胶、布料、油漆、混凝土），开局烘焙；kitMaterial() 三向投影 + 边缘磨损 + 雨珠
src/weapons.js     三把枪的骨骼动画模型（dist/models/w_*.glb）：RIGS 表里是帧区间、枪口、瞄具、声音事件
src/cars.js        六种车的加载、车漆 / 玻璃材质、近远两级实例化（dist/models/cars.glb）
src/shops.js       路口四角商铺：FRONTS 逐个临街面（x 从观看者左侧量起，米）、SHOP_SIGNS 招牌、室内
src/shops_yonge.js Yonge 街南北两段的商铺：YONGE_FRONTS（at: [x0, x1] 表示一面墙分给多间店）、YONGE_SIGNS 招牌；signkit.js 是画招牌的公用函数
src/touch.js       手机触控
src/index.html     菜单/HUD/触控层/CSS
src/pbr.js         Poly Haven CC0 实景扫描贴图：地面（草/混凝土按铺装遮罩混合）、路面材质、墙面贴图数组
tools/             pack_weapons.py（枪模打包）、build_sounds.py（录音 → dist/snd/fx.mp3 和 data_snd.js）、blender_cars.py（车模打包）、build_wear.py（磨损遮罩 dist/tex/wear.webp）、build_sky.py（天空 dist/tex/sky.webp）、build_walls.py（墙面贴图 brick / stucco / precast / granite，512 和 1k）、build_lidar.py（激光雷达 → data_h.js 楼高 / data_tl.js 树）、blender_facade.py（需 pip install bpy → data_kit.js）；结果已提交，平时不用跑
src/data_*.js      OSM 建筑(b)、道路(r)、区域+节点(a)、街景线/massing/缺失建筑(x)、行道树(t)
dist/              构建产物 + 角色 json（.glb 转内嵌 glTF，artifact 服务器不收 .glb）；game.js 不提交
dist/tex/          PBR 贴图（1k 地面、512 墙面，约 3 MB）
docs/RESEARCH-visuals.md  画面对标研究和改动清单
assets/            原始 Soldier.glb / Michelle.glb
test/              模型测试页
tests/unit/        Vitest：车模（尺寸、轮胎贴地、朝向）、商铺（开洞不重叠、招牌齐全）、武器换弹、手感（后坐力回正、低帧率稳定）
tests/e2e/smoke.mjs  Playwright 冒烟测试
tests/e2e/waves.mjs  机器人打完整波，查卡死和重开（不渲染）
tests/e2e/hits.mjs   僵尸受击、跪下、推开、倒地的分步对照图（可以只选几种，--phone）
tests/e2e/guns.mjs   武器动作对照图（握持、开火、换弹各阶段）
tests/e2e/shots.mjs  固定机位截图（shops* 是商铺，car-<车型>-front|rear 是车的近景）（--stats 只统计三角形；最多同时跑两个）
.github/           CI、Pages 发布、Issue / PR 模板
```

## 画面要点（2026-11-24 对标改版）
- 中/高画质：N8AO 环境光遮蔽 + SMAA；低画质都关（手机默认是中，见 D-24）。`QUAL` 里的 `ao`、`aa`。
- 立面 shader（buildings.js）：墙面贴图数组按风格选层（砖/灰泥/预制混凝土/花岗岩），除以平均色只加细节；窗户用室内映射（每格一个房间，有视差），玻璃是电介质，镀膜玻璃（GLASS/RIB/NAC）带金属度。
- 地面：`pavedMask()` 画出铺装区域（非独立屋的建筑周边、主干道两侧），其余是草；OSM 草地/公园强制为草。
- 做旧：`WEAR`（pbr.js）= 磨损贴图 `uWear`（R 旧沥青 30 m、G 掉漆 / 污渍、B 雨水流痕）+ 痕迹图 `uTrk`（world.js `wearMap`：R 车辙、G 路边和墙根的泥、B 滴油）；平涂材质用 `wornMaterial()`，墙面用 `wallOld()`。
- 积水：`wetDepth()`（pbr.js）算水深；桌面用平面反射，手机用 `cityRefl()` 在 `cityMap()`（world.js）的高度图里步进。
- 路缘石：每条路两侧 15 cm，跨过别的车道处断开（world.js 的 `cover` 栅格）。
- 塔楼外观在 buildings.js 的 `LOOKS` 里逐栋写（开间排列、墙 / 楼板 / 窗框 / 玻璃颜色），名单内 330 m 以内用立面模块；楼高以 `data_h.js` 实测为准（D-25）。
- `THREE.Color('#hex')` 已经是线性值，不要再调 `convertSRGBToLinear()`。
- 截图脚本要用手动渲染 + `toDataURL`（软件渲染下 `page.screenshot` 会超时），见 docs/RESEARCH-visuals.md 末尾。

## 手机性能（D-38）
- 手机走 `quality.small`：`W.cullView()` 每帧打包可见实例；新增的大批量实例要 `culler.add()`，会动的设 `userData.dynamic`。
- 阴影图不是每帧重画（`cullTick()`），会动的东西在手机上没有实时影子，僵尸用 `blobs`。
- 不要切换灯的 `visible`（会触发全部着色器重编译），改 `intensity`。不要同步 `readPixels`。
- 手机中画质的目标：平常一帧约 220 次调用、80 万三角形、130 万顶点以内。真机上降分辨率不能提帧率，所以先省顶点（D-45）。
- 手机的场景和枪由 `PhoneScenePass`（post.js）画进一张 4 倍多重采样的图，画布固定 2 倍，`makeFinalPass(true)` 负责放大；受伤红屏也在这里。`#nomsaa` 可以关掉多重采样。
- 自动分辨率和开局预热在自动化环境里会跳过；改了它们要把 `navigator.webdriver` 改成 false 实际跑一遍。
- 手机截图用真实页面大小 744×340、DPR 3，并带上 HUD（冒烟测试的 `iphone-hud.png`）。

## 打击感（D-50 到 D-57）
- 新的障碍物用 `col.addPoly/addLine` 时传第四个参数材质 `MAT.*`，弹着的火花、弹痕和声音靠它；`top` 仍是高度。
- 会动的僵尸位置只能小步移动后 `col.resolve(z, BODY)`，不要直接改到墙另一侧。
- 改了寻路、障碍物或波次，跑 `node tests/e2e/waves.mjs`（可加种子和 `--phone`，约 10 秒）：机器人在 12 个随机点位各打完一波，不能有卡死的。
- 新声音加进 `tools/build_sounds.py` 重新生成，不要另放散文件。

## 关键约定
- 地面高度用 `W.height(x, z)`（公园草坡、花池，其他地方是 0）；矮的障碍物给 `col.addLine/addPoly` 传高度 `top`，子弹才能从上面飞过（D-44）。
- 坐标：x = 东，z = 南；原点 lat0 = 43.78060、lon0 = -79.41550；路口 XING = (-3, 92)；出生点 START = (-6, 128)。
- three r155 以后是物理光照单位：半球光/环境光约为旧版 π 倍。
- 立面 shader：常量 varying 经透视插值不精确，hash 前先 `floor()` 量化。
- **着色器代码（JS 模板字符串里）只能用 `/* */` 注释**，`//` 会吞掉拼接到同一行的代码（已经出过三次事故），单元测试会查。
- 近景模型：可以用免费的外部模型（D-23，**不花钱**；优先 CC0，如 Poly Haven；CC-BY 要在 `CREDITS.md` 和菜单署名；不用要付费或许可不明的）。没有合适免费模型的东西，照 Saltline 用 `Kit` 零件清单 + `kitMaterial` 程序材质自己做。
- 署名：OSM（ODbL）、多伦多 3D Massing 与 Street Tree（OGL-Toronto）、Mixamo。新增数据源要补署名。
- 谷歌街景接口被权限拒绝，不要绕过；实景参考用 Wikimedia Commons。
