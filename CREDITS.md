# 署名 CREDITS

新增任何外来数据或素材，都要在这里和游戏菜单的署名行里补上。

| 内容 | 来源 | 许可 |
|---|---|---|
| 街道、建筑轮廓、街道设施（`src/data_*.js`） | © OpenStreetMap 贡献者 | ODbL |
| 楼高 | 多伦多市 3D Massing 2025 | Open Government Licence – Toronto |
| 行道树 | 多伦多市 Street Tree Data | Open Government Licence – Toronto |
| 楼高、屋顶设备间、树高和树冠 | 加拿大自然资源部 HRDEM 激光雷达（TRCA-GTA 2023，1 米 DSM/DTM），由 `tools/build_lidar.py` 处理 | Open Government Licence – Canada（Contains information licensed under the Open Government Licence – Canada） |
| 立面模块 | 自制：用 Blender（bpy）脚本 `tools/blender_facade.py` 建模并烘焙 | 本项目 |
| 角色模型 Soldier（`assets/`、`dist/Soldier.json`、`dist/chars/`；Michelle 自 v0.6.0 起不再使用） | three.js 示例里的 Mixamo 角色 | Mixamo 条款 |
| 地面、路面贴图（`dist/tex/`：沥青、扫帚纹混凝土、草） | [Poly Haven](https://polyhaven.com) | CC0 |
| 红砖、灰泥墙面（`dist/tex/brick_*`、`stucco_*`），由 `tools/build_walls.py` 处理 | [Poly Haven](https://polyhaven.com)：red_brick_03、white_stucco | CC0 |
| 预制混凝土、花岗岩墙面（`dist/tex/precast_*`、`granite_*`），由 `tools/build_walls.py` 处理 | [ambientCG](https://ambientcg.com)：Concrete047A、Granite001A | CC0 |
| 街边杂物模型（`dist/models/`：垃圾袋、旧轮胎、油桶、水泥袋、金属垃圾桶、电箱 ×2、空调外机），由 `tools/fetch_polyhaven.py` 下载并压缩 | [Poly Haven](https://polyhaven.com/models) | CC0 |
| 枪械、手套、手臂模型和动画（`dist/models/w_*`）："fps animated carbine"、"shotgun animated"、"fps pistol Animated"，由 `tools/pack_weapons.py` 重新打包（合并手臂贴图、压缩、去掉多余数据） | bumstrum，Sketchfab：[步枪](https://sketchfab.com/3d-models/62977bb4c53047a185b9f3a0cdf56b87)、[霰弹枪](https://sketchfab.com/3d-models/226237e0f49c4f69a9fc5a78df6a236c)、[手枪](https://sketchfab.com/3d-models/a8cdd6c2e936484aaf67e1786c8320d9) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 汽车模型（`dist/models/cars*`）："Generic passenger car pack"，由 `tools/blender_cars.py` 处理（改尺寸、分离车漆颜色、加安省车牌、合并图集、做远处简化版） | comrade1280，[Sketchfab](https://sketchfab.com/3d-models/20f9af9b8a404d5cb022ac6fe87f21f5) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 磨损遮罩（`dist/tex/wear.webp`）：旧沥青航拍、掉漆混凝土两张扫描 + 自制雨水流痕，由 `tools/build_wear.py` 合成 | [Poly Haven](https://polyhaven.com)：aerial_asphalt_01、painted_concrete | CC0 |
| 黄昏天空（`dist/tex/sky.webp`），由 `tools/build_sky.py` 镜像、转向并压缩 | [Poly Haven](https://polyhaven.com/a/belfast_sunset_puresky)：Belfast Sunset (Pure Sky) | CC0 |
| 枪声、命中、弹着、低吼等录音（`dist/snd/fx.mp3`），由 `tools/build_sounds.py` 剪辑并叠加合成层 | [USC Sound Effects Archive](https://archive.org/details/usc-sound-effect-archive)（Internet Archive）：SSE Library 的 GUNS、BULLETS、CREATURES、FIGHT、METAL、GLASS、DIRT & SAND，Red Library 的 Guns Misc、Fights，GOLD TAPE 35 Gun Shots | CC0 1.0 |
| 环境光遮蔽 | [N8AO](https://github.com/N8python/n8ao) | CC0 |
| 渲染引擎 | [three.js](https://threejs.org) | MIT |
| 字体 Oswald、Barlow Condensed、Noto Sans SC | Google Fonts | SIL OFL |
| 加油站位置和轮廓（OSM way 33743058，经 Nominatim 查询） | © OpenStreetMap 贡献者 | ODbL |
| 实景对照参考（不进游戏） | Wikimedia Commons、苹果地图 Look Around | — |
