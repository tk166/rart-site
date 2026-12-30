#!/usr/bin/env python3
"""导出站点数据：两个房间的几何、测点、以及最终实测/仿真对比。

# 原则

网站上只呈现**最终验收结果**：房间参数 + 实测 vs 仿真。不写中间迭代。

# 数据来源

| 数据 | 来源 |
|---|---|
| 房间 1 几何/材质 | SRIRACHA 数据集 STL（`vm_room_obj.py` 生成，逐材质面积与网格一致）|
| 房间 1 麦克风/声源 | **h5 实测坐标**：`data/location/receiver` (64,3)、`data/location/source` (1024,3) |
| 房间 1 实测 T30 | `EVAL01_DATA_PREPARATION.md` §4.2 |
| 房间 1 仿真（单指数衰减率）| `EVAL01_SIMULATION_V3.md` §5（引擎自标定，SR/SRA 两配置）|
| 房间 2 几何/材质 | BRAS CR2 官方面积（`vm_room_rect.py` 反解）+ `mat_fitted.csv` |
| 房间 2 源/测点 | Treble 基准文档（`EVAL02_SIMULATION01.md` §1.4）|
| 房间 2 实测/仿真 | `EVAL02_SIMULATION01.md` §4C.4 |

# 用法

```bash
python3 tools/export_data.py --studio /Users/tkalpha/prj/261204-space-audio
```
"""
import argparse
import json
import math
import os
import shutil

import numpy as np

BANDS = [125, 250, 500, 1000, 2000, 4000]

# ─────────────────────────── 房间 1 ───────────────────────────
ROOM1 = {
    "id": "room1",
    "name": "房间一 · 带吸声处理的实验室",
    "dataset": "SRIRACHA（TU Berlin）",
    "dims": {"L": 6.22, "W": 3.85, "H": 3.07},
    "volume": 73.517,
    "surface": 109.724,
    "environment": "15.48 °C · 53.75 %RH（数据集实测）",
    "source": "数据集附带完整几何与实测 RIR；材质参数由实测混响时间标定",
    # 口径必须逐字标清：本房间的实测值由 ISO 3382 反向积分在 −5…−35 dB 上拟合，
    # 即 T30，不是 T60。仿真给的是单指数衰减率。
    "measuredMetric": "T30（−5…−35 dB 拟合）",
    "simMetric": "EDC（时域递推 → ISO 3382 T30）",
}

# 实测 vs 仿真（同一份几何、同一套标定材质）
# 仿真值 = 引擎自标定的结果（EVAL01_SIMULATION_V3 §5.1 最终输出，单指数衰减率）
ROOM1_CONFIGS = [
    {
        "label": "无吸声板（SR）",
        "measured": [1.533, 1.423, 1.558, 1.630, 1.573, 1.318],
        "simulated": [1.534, 1.435, 1.573, 1.614, 1.560, 1.310],
    },
    {
        "label": "含吸声板（SRA）",
        # 实测改为**我们自己的实现路径**（rart-baker eval：零相位分数倍频程 + ISO 3382-1
        # −5…−35 dB **线性回归**；512 条 RIR 的中位数），与旧 python 脚本（butter+filtfilt+回归）
        # 互校 ≤1.8%（EVAL01 §24）。仿真列仍是按**旧**实测标定的结果，因此 250 Hz 残差 1.85%
        # —— 标定尚未按新实测值重解（记为待办，不是"没差别"）。
        "measured": [0.900, 0.847, 0.790, 0.743, 0.709, 0.633],
        "simulated": [0.906, 0.863, 0.789, 0.742, 0.709, 0.631],
    },
]

ROOM1_MATERIALS = [
    {"name": "房间壳（墙/地/顶）", "mat": "concrete",
     "alpha": [0.0577, 0.0618, 0.0549, 0.0522, 0.0508, 0.0494]},
    {"name": "吸声板 ×3", "mat": "absorber",
     "alpha": [0.374, 0.387, 0.634, 0.807, 0.888, 0.998]},
    {"name": "角部泡棉柱 ×2", "mat": "foam",
     "alpha": [0.20, 0.20, 0.20, 0.20, 0.20, 0.20]},
]

# ─────────────────────────── 房间 2 ───────────────────────────
ROOM2 = {
    "id": "room2",
    "name": "房间二 · L 形办公室",
    "dataset": "BRAS CR2（TU Berlin）",
    "dims": {"L": 8.4, "W": 6.7, "H": 3.0},
    "volume": 146.1,
    "surface": 202.53,
    "environment": "19.5 °C · 41.7 %RH（数据集实测）",
    "source": "BRAS 公开基准；材质表与面积取自官方文档",
    # BRAS 只公布 T20（−5…−25 dB），因此参照值一律按 T20 标注
    "measuredMetric": "T20（BRAS 官方，−5…−25 dB）",
    "simMetric": "EDC（时域递推 → ISO 3382 T30）",
}

ROOM2_CONFIGS = [
    {
        "label": "实测 vs 仿真",
        "measured": [1.453, 1.345, 2.018, 1.934, 1.715, 1.604],
        # 全材质网格（含 plaster/windows）+ 21 patch（≈9.5 m²/patch）+ 6.0 点/m² · 128 射线、air-at=fc。
        # 采样阶梯已验证收敛（0.6/48 → +13~17%，6.0/128 → +1.6~3.4%）。
        # 4 kHz 仍 +7%：这是**数据集已知偏差**——同一套 BRAS α 用 Eyring 算在 4 kHz 就高估 14.2%，
        # 反解需要的 ᾱ 比表中值高 15%（EVAL03 §28）。
        "simulated": [1.491, 1.391, 2.055, 1.965, 1.764, 1.716],
    },
]

# 来源：/Users/tkalpha/prj/261208-sa-temp/room2/mat_fitted.csv（BRAS 官方拟合值）
ROOM2_MATERIALS = [
    {"name": "地面", "mat": "floor",     "alpha": [0.0710, 0.0910, 0.0700, 0.0650, 0.0620, 0.0430]},
    {"name": "天花", "mat": "ceiling",   "alpha": [0.0830, 0.1040, 0.0480, 0.0490, 0.0470, 0.0620]},
    {"name": "混凝土墙", "mat": "concrete", "alpha": [0.0850, 0.0750, 0.0560, 0.0590, 0.0590, 0.0440]},
    {"name": "抹灰墙", "mat": "plaster",  "alpha": [0.0330, 0.0500, 0.0390, 0.0440, 0.0480, 0.0360]},
    {"name": "窗", "mat": "windows",     "alpha": [0.1750, 0.0730, 0.0490, 0.0570, 0.1330, 0.0550]},
]

# 官方表面积（用于图例显示的占比）
ROOM2_AREAS = {"floor": 49.29, "ceiling": 51.62, "concrete": 56.94,
               "plaster": 34.93, "windows": 9.75}

# 源与测点（房间坐标，米）。⚠️ z 取 **1.23**：BRAS 官方 SOFA 文件自带
# `EmitterPosition` / `ReceiverPosition`，源与接收点同为 1.23 m。
# （早期这里写 0.72 来自第三方基准，与 SOFA 冲突；用一阶反射的 C80/D50 交叉验证，
#   1.23 明显更贴合实测：C80@500 Hz −3.63 vs −5.28 dB（实测 −1.86），D50 0.25 vs 0.19（实测 0.278）。）
ROOM2_SOURCES = [[0.93, -2.55, 1.23], [0.19, 2.88, 1.23]]
ROOM2_RECEIVERS = [
    [-0.99, 1.46, 1.23], [0.44, -0.147, 1.23], [1.36, -0.60, 1.23],
    [-1.11, -0.26, 1.23], [-0.99, -1.41, 1.23],
]

# ─────────────────────────── 房间 3（大礼堂）───────────────────────────
ROOM3 = {
    "id": "room3",
    "name": "房间三 · 大礼堂",
    "dataset": "BRAS CR4（TU Berlin）",
    "dims": {"L": 33.6, "W": 33.6, "H": 14.4},
    "volume": 8656.5,                 # 官方（mat_CR4.txt：S = 5851.3 m² / V = 8656.5 m³）
    "surface": 5957.6,                # 我们的真实几何，CSG 去重后（官方 5851.3，+1.8%）
    "environment": "20 °C · 50 %RH",
    # ✅ 这一轮找到了官方实测：BRAS 场景包 4 Additional data/Room acoustic parameters/data/
    "baselineLabel": "实测",
    "measuredMetric": "BRAS 官方 T20（ISO 3382，−5…−25 dB 拟合窗口）",
    "simMetric": "RART（时域递推 → EDC → ISO 3382 T30）",
    "baselineNote": "实测取自 BRAS 官方 Evaluation_CR4_T20.txt 的倍频程列（−5…−25 dB 拟合窗口）。",
    "sampling": "0.60 点/m² · 48 射线/半球",
    "timing": {"art": 41.0, "t60": 148.0, "unit": "s"},
}

# 真实几何（CSG 去重 + 法向朝内定向）→ ART（0.15 点/m²、20 射线）→ Perron 根 ⇒ T60
#   RART 列：见 EVAL03_SIMULATION01 §16.3
#   实测列：Evaluation_CR4_T20.txt（125/250/500/1000/2000/4000 Hz）
ROOM3_CONFIGS = [
    {
        "label": "真实几何（去重 5957.6 m²）· 实测 T20 vs RART",
        "measured": [2.2626, 2.3777, 2.0435, 2.1451, 1.8865, 1.4054],
        "simulated": [2.300, 2.390, 2.020, 2.125, 1.807, 1.439],
    },
]

# 体素网格（0.8 m）时期的求解器对拍：两列都是 T30，用于证明「实现一致」而非「物理正确」
ROOM3_VOXEL_CONFIGS = [
    {
        "label": "0.8 m 体素网格（面积 −44.5%）· 同采样下两实现对比",
        "measured": [4.977, 4.025, 3.343, 2.788, 2.163],
        "simulated": [4.683, 3.865, 3.255, 2.741, 2.142],
    },
]
ROOM3_VOXEL_BANDS = [250, 500, 1000, 2000, 4000]

ROOM3_MATERIALS = [
    {"name": "混凝土 concrete", "mat": "concrete",
     "alpha": [0.080, 0.069, 0.071, 0.067, 0.037, 0.050]},
    {"name": "白色饰面 whitePanels", "mat": "whitePanels",
     "alpha": [0.091, 0.068, 0.057, 0.089, 0.081, 0.083]},
    {"name": "观众席 seating", "mat": "seating",
     "alpha": [0.091, 0.239, 0.291, 0.301, 0.270, 0.354]},
    {"name": "木饰面 woodPanels", "mat": "woodPanels",
     "alpha": [0.071, 0.148, 0.158, 0.124, 0.108, 0.128]},
    {"name": "地面 linoleum", "mat": "linoleum",
     "alpha": [0.109, 0.083, 0.072, 0.066, 0.109, 0.092]},
    {"name": "舞台 parquet", "mat": "parquet",
     "alpha": [0.057, 0.042, 0.034, 0.049, 0.074, 0.104]},
    {"name": "砖墙 brickwall", "mat": "brickwall",
     "alpha": [0.188, 0.097, 0.198, 0.079, 0.205, 0.155]},
    {"name": "窗 windows", "mat": "windows",
     "alpha": [0.140, 0.072, 0.053, 0.049, 0.083, 0.051]},
]

ROOM3_AREAS = {
    "concrete": {"ours": 1784.9, "official": 1773.89},
    "whitePanels": {"ours": 1649.5, "official": 1655.39},
    "brickwall": {"ours": 753.9, "official": 698.50},
    "linoleum": {"ours": 672.4, "official": 637.99},
    "seating": {"ours": 558.1, "official": 557.42},
    "woodPanels": {"ours": 331.6, "official": 326.18},
    "parquet": {"ours": 205.7, "official": 193.48},
    "windows": {"ours": 8.50, "official": 8.50},
}

# ─────────────────────────── 求解器效率 ───────────────────────────
# 三个场景的实测耗时（秒）。来源：
#   sb1 / sb2  → tools/bench_solver.py（同网格同采样，每阶段重复 3 次取中位）
#   CR4        → EVAL03_SIMULATION01 §8（同网格同采样 0.15 点/m²、20 射线）
#                raves 的 ART / MoD-ART 取自 PLAN08 §0.6（实测，MoD-ART 用了更紧的收敛设置）
EFFICIENCY = {
    # ⚠️ 每一行都必须带**采样预算**：ART 耗时 ∝ 点数 × 射线数，不同行可以差 100 倍。
    # 2026-12-09 重测：前两行此前用的是 40 点/m²·2000 射线（raves 口径）且代码早于稀疏化重构，
    # 与后几行不可比，已用当前代码在同一预算下重跑（raves 4 进程、3 次取中位）。
    # `short` 只用于横轴（全名太长会互相遮挡）。
    "note": "同一份网格、同一份材质表、同样的采样预算，两套实现各跑一遍"
            "（采样预算见「采样」行 —— ART 耗时 ∝ 点数 × 射线数，跨场景比较前先看这一行）。"
            "ART 与 T60 两列都可直接比 —— T60 阶段两边都是 MoD-ART（模态分解）。"
            "带＊的那行是同一份核的稀疏采样档、且只跑 125 Hz 单频段，见下方脚注。",
    "footnote": "＊ 该行只跑 125 Hz 单频段，T60 由 MoD-ART 给出（受短路径污染，比实测低 15%），"
                "数值不可用于精度结论——此行只为在同一份 ART 核上对比两套实现的极点求解性能。",
    "scenes": [
        {"label": "6 patch（合成鞋盒）", "short": "6·合成", "patch": 6, "band": 6,
         "sampling": "40 / 2000", "t60Method": "MoD-ART",
         "rart": {"art": 3.22, "poles": 0.03},
         "raves": {"art": 6.93, "poles": 0.19}},
        {"label": "24 patch（合成鞋盒）", "short": "24·合成", "patch": 24, "band": 6,
         "sampling": "40 / 2000", "t60Method": "MoD-ART",
         "rart": {"art": 12.77, "poles": 0.04},
         "raves": {"art": 28.34, "poles": 0.18}},
        {"label": "21 patch（CR2，真实几何）", "short": "21·CR2", "patch": 21, "band": 6,
         "sampling": "6.0 / 128", "t60Method": "MoD-ART",
         # 2026-12-09 全量重跑（同一份网格 / 同采样）：我们 ART 0.41 s + bake 0.32 s（6 频段）；
         # raves ART 0.99 s + MoD-ART 1.57 s。
         # ⚠️ raves 的 ART 本身波动大（同一配置两次 2.54 s / 0.99 s），所以跨版本比倍数要看量级不看小数。
         "rart": {"art": 0.41, "poles": 0.32},
         "raves": {"art": 0.99, "poles": 1.57}},
        {"label": "612 patch（CR4，真实几何）", "short": "612·CR4", "patch": 612, "band": 6,
         "sampling": "0.6 / 48", "t60Method": "MoD-ART",
         "rart": {"art": 41.0, "poles": 2088.6},
         "raves": {"art": 925.0}},
        # 稀疏采样档（0.15 / 20）：两边同核、125 Hz 单频段、fs 2 000。
        # 换成 SuperLU 后端后：我们 49.6 s / 4 模态，raves 161.6 s / 5 极点 —— 已经反超。
        # 前三个 T60 逐位吻合（1.912 / 0.831 / 0.616 vs 1.9116 / 0.831 / 0.6161）⇒ 同算法同核。
        # 数值比实测 2.26 s 低 ~15%（MoD-ART 的短路径偏差），故带＊：只用于性能对比。
        {"label": "612 patch（CR4，稀疏采样）*", "short": "612·CR4*",
         "patch": 612, "band": 1, "sampling": "0.15 / 20", "t60Method": "MoD-ART",
         "rart": {"art": 12.81, "poles": 49.6},
         "raves": {"art": 555.34, "poles": 161.6}},
    ],
}

# 窗：y− 墙，3 扇，每扇 1.805 m 宽 × 1.80 m 高，z ∈ [0.9, 2.7]
ROOM2_WINDOW = {"count": 3, "width": 1.805, "z0": 0.9, "z1": 2.7, "wall": "y-"}


# ─────────────────────────── 工程 ───────────────────────────
ENGINEERING = {
    "tests": 115,
    "warnings": 0,
    "convergence": 0.47,          # 积分密度加倍后混响时间的最大变化（%）
    "crates": [
        {"name": "sacore", "role": "形状因子积分、模态分解、极点求解、空气吸收"},
        {"name": "sagpu", "role": "Metal 硬件光追后端（与 CPU 路径互为对照）"},
        {"name": "sabundle", "role": "产物容器：拓扑 / patch / 极点 / 材质"},
        {"name": "sabake", "role": "离线烘焙 CLI：inspect / art / bake / verify"},
        {"name": "sarac", "role": "实时渲染后端绑定（RoomAcoustiCpp）"},
    ],
    "tools": [
        {"name": "vm_room_obj.py", "role": "按真实尺寸建鞋盒房间（逐面材质）"},
        {"name": "vm_room_rect.py", "role": "建 L 形 / 带凹进的房间，可由体积与表面积反解形状"},
        {"name": "vm_t60.py", "role": "从实测 RIR 与仿真产物提取混响时间，用同一份代码，窗口可选"},
        {"name": "vm_solve_materials.py", "role": "由实测混响时间反解各材质吸声系数，面积取自网格，自带正向复算校验"},
        {"name": "vm_calibrate.py", "role": "用烘焙引擎本身反解材质（保证反解模型 = 预测模型）"},
        {"name": "vm_reband.py", "role": "复用积分产物重组频段核，换材质不必重跑积分"},
        {"name": "vm_raytrace.py", "role": "独立实现的射线追踪，用于交叉验证"},
    ],
    "checks": [
        {"name": "几何自检", "detail": "连通分量 1、开放边 0、非流形边 0、法向朝内、表面积与官方值一致"},
        {"name": "反解复算", "detail": "用解出的吸声系数正向复现实测混响时间，相对误差 4.4e-16"},
        {"name": "仪器自校验", "detail": "均匀吸声的鞋盒有解析解，引擎必须复现（实测 −0.9%）"},
        {"name": "采样收敛", "detail": "积分密度加倍后混响时间变化 < 0.5%"},
    ],
}

# ─────────────────────────── OBJ ───────────────────────────
def parse_obj(path):
    verts, faces, mats = [], [], []
    cur = "concrete"
    for line in open(path):
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            verts.append([round(float(x), 4) for x in p[1:4]])
        elif p[0] == "usemtl":
            cur = p[1].split("_Mat_")[-1]
        elif p[0] == "f":
            idx = [int(t.split("/")[0]) - 1 for t in p[1:]]
            faces.append(idx[:3])
            mats.append(cur)
    return {"vertices": verts, "faces": faces, "materials": mats}


def recenter(mesh):
    """把网格移到「xy 居中、z 从 0 起」——three.js 侧的房间约定。

    CR4 的原始坐标是 x[-7.5, 26.1] / y[-16.6, 17.0] / z[-1.25, 13.15]，
    不居中会让相机取景与网格包围盒对不上。
    """
    V = np.array(mesh["vertices"], dtype=float)
    lo, hi = V.min(0), V.max(0)
    off = np.array([(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, lo[2]])
    V = V - off
    mesh["vertices"] = [[round(float(x), 4) for x in p] for p in V]
    return ({"L": round(float(hi[0] - lo[0]), 3),
             "W": round(float(hi[1] - lo[1]), 3),
             "H": round(float(hi[2] - lo[2]), 3)}, off)


def derive_source_receiver(mesh):
    """由几何推导「舞台声源」与「观众区测点」的位置。

    ⚠️ **这不是数据集给出的坐标**。CR4 的声源/接收点位置在本地取不到：
    ① skp 解析器不返回实例树（`elements` 为空），所以放进去的 source/micro 组件定位不了；
    ② SOFA 里只有「相对听者」的 5 只扬声器位置；
    ③ 场景包只下载了前半截（`.skp` 与文档在后半截）。
    所以这里用**几何质心**代替：舞台（parquet 朝上面）与观众区（seating 朝上面）。
    网页上必须标注这一点。
    """
    V = np.array(mesh["vertices"], dtype=float)
    A, B, C = (V[[f[i] for f in mesh["faces"]]] for i in (0, 1, 2))
    n = np.cross(B - A, C - A)
    ln = np.linalg.norm(n, axis=1)
    ok = ln > 1e-9
    area = 0.5 * ln
    cen = (A + B + C) / 3.0
    nz = n[:, 2] / np.where(ln > 0, ln, 1)
    # ⚠️ 去重/定向后的网格用的是**裸材质名**（`concrete`），原网格是 `mat_scene11_concrete`。
    # 这里统一剥掉前缀，避免同一份代码只认一种写法（踩过一次：源/测点变成空数组）。
    mats = np.array([m.replace("mat_scene11_", "") for m in mesh["materials"]])

    def up_centroid(mat, low_half=False):
        sel = ok & (mats == mat) & (nz > 0.8)
        if not sel.any():
            return None
        if low_half:
            # 只取较低的一半（主层观众席），避免楼座把质心拉到 6 m 高
            z = cen[sel][:, 2]
            sel_idx = np.nonzero(sel)[0]
            sel = np.zeros_like(sel)
            sel[sel_idx[z <= (z.min() + z.max()) / 2]] = True
            if not sel.any():
                return None
        w = area[sel]
        return (cen[sel] * w[:, None]).sum(0) / w.sum()

    stage = up_centroid("parquet")
    audience = up_centroid("seating", low_half=True)
    # ⚠️ 顶点此时**已经**被 recenter 平移过，不要再减偏移（第一版减了两次，跑到房间外）
    out = {"sources": [], "receivers": []}
    if stage is not None:
        out["sources"].append([round(float(stage[0]), 2), round(float(stage[1]), 2),
                               round(float(stage[2] + 1.5), 2)])   # 台面上 1.5 m
    if audience is not None:
        out["receivers"].append([round(float(audience[0]), 2), round(float(audience[1]), 2),
                                 round(float(audience[2]), 2)])     # seating 质心高度 ≈ 耳高
    return out


def tri_area(V, f):
    a, b, c = (np.array(V[i], dtype=float) for i in f)
    return 0.5 * float(np.linalg.norm(np.cross(b - a, c - a)))


def assign_plaster(mesh, target_area):
    """把一部分墙面三角改成 plaster，**按面积精确**直到达标。

    墙面的 plaster / concrete 分区 BRAS 未给出（只给了面积），
    这里按"离前墙(y+)中心越近越优先"的顺序分配，属**示意的空间分布**，
    但面积严格等于官方的 34.93 m²。
    """
    V = mesh["vertices"]
    idx = [i for i, m in enumerate(mesh["materials"]) if m == "concrete"]
    if not idx:
        return 0.0
    ymax = max(v[1] for v in V)
    def key(i):
        c = np.mean([V[k] for k in mesh["faces"][i]], axis=0)
        return abs(c[1] - ymax) * 10 + abs(c[0])       # 前墙中间优先
    idx.sort(key=key)
    acc = 0.0
    changed = 0
    for i in idx:
        if acc >= target_area:
            break
        mesh["materials"][i] = "plaster"
        acc += tri_area(V, mesh["faces"][i])
        changed += 1
    return acc


def build_window_panes(room):
    """在 y− 墙上生成 3 片独立的窗（略微内凹，避免 z-fighting）。

    窗的**面积与位置**按 BRAS 官方面积 + 照片确认的形态：
    3 扇，各 1.805 × 1.80 m，z ∈ [0.9, 2.7]。
    """
    L, W = room["dims"]["L"], room["dims"]["W"]
    x0, x1 = -L / 2, L / 2
    y = -W / 2 + 0.02
    w = ROOM2_WINDOW["width"]
    gap = (x1 - x0 - 3 * w) / 4
    verts, faces = [], []
    pos = x0
    for _ in range(3):
        pos += gap
        b = len(verts)
        verts += [[pos, y, 0.9], [pos + w, y, 0.9], [pos + w, y, 2.7], [pos, y, 2.7]]
        faces += [[b, b + 1, b + 2], [b, b + 2, b + 3]]
        pos += w
    return verts, faces


# ─────────────────────────── 房间 1 的测量装置 ───────────────────────────
def read_rig(h5_path):
    """从 h5 读**实测**的麦克风与声源坐标。

    `data/location/receiver` = (64, 3)：水平面上的 64 点螺旋阵列
    `data/location/source`   = (1024, 3)：32×32 的声源扫描网格，高 0.753 m
    ⚠️ 这是**装置局部坐标**（不是房间坐标），所以页面上按相对几何绘制。
    """
    import h5py
    with h5py.File(h5_path, "r") as f:
        R = np.array(f["data/location/receiver"])
        S = np.array(f["data/location/source"])
    # ⚠️ 只居中 x/y，**保留 z**：麦克风在 z=0 平面、声源在 z=0.753 平面，
    #    这个 0.753 m 的层间距离是实测信息，连 z 一起减均值会把它抹掉。
    off = R[:, :2].mean(0)
    R = R.copy(); S = S.copy()
    R[:, :2] -= off
    S[:, :2] -= off
    xs = np.unique(np.round(S[:, 0], 4))
    ys = np.unique(np.round(S[:, 1], 4))
    return {
        "mics": [[round(float(v), 4) for v in p] for p in R],
        "mic_count": int(R.shape[0]),
        "source_grid": {
            "nx": int(len(xs)), "ny": int(len(ys)),
            "dx": round(float(np.diff(xs).mean()), 5) if len(xs) > 1 else 0.0,
            "dy": round(float(np.diff(ys).mean()), 5) if len(ys) > 1 else 0.0,
            "extent_x": round(float(xs.max() - xs.min()), 4),
            "extent_y": round(float(ys.max() - ys.min()), 4),
            "z": round(float(np.unique(np.round(S[:, 2], 4))[0]), 4),
            "count": int(S.shape[0]),
        },
    }


def main():
    ap = argparse.ArgumentParser()
    workspace = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    data = os.environ.get("RART_DATA_DIR", os.path.join(workspace, "261208-sa-temp"))
    ap.add_argument("--studio", default=os.path.join(workspace, "261204-space-audio"))
    ap.add_argument("--room1-obj", default=os.path.join(data, "room1/room_zxy_s.obj"))
    ap.add_argument("--room1-h5", default=os.path.join(data, "room1/SRA1-D.h5"))
    ap.add_argument("--room2-obj", default=os.path.join(data, "room2/cr2_final.obj"))
    ap.add_argument("--room3-obj",
                    default=os.path.join(data, "cr4/cr4_final/mesh.obj"),
                    help="CSG 去重 + 法向定向后的真实几何（EVAL03 §15）")
    ap.add_argument("--out", default="legacy-export")
    a = ap.parse_args()
    if os.path.isfile(os.path.join(a.out, "benchmarks.json")):
        ap.error("Legacy exporter cannot overwrite the current benchmark dataset. Use retest/export.py.")
    os.makedirs(a.out, exist_ok=True)
    meshes = os.path.join(a.out, "meshes")
    os.makedirs(meshes, exist_ok=True)

    scene = {"rooms": {}}

    # ── 房间 1 ──
    if os.path.exists(a.room1_obj):
        m1 = parse_obj(a.room1_obj)
        shutil.copy(a.room1_obj, os.path.join(meshes, "room1.obj"))
        scene["rooms"]["room1"] = {
            "dims": ROOM1["dims"],
            "mesh": m1,
            "rig": read_rig(a.room1_h5) if os.path.exists(a.room1_h5) else None,
            "rigPlacement": "装置局部坐标，图中置于房间中部（论文未给绝对位置）",
        }
        print(f"房间1: {len(m1['vertices'])} 顶点, {len(m1['faces'])} 三角")
    else:
        print(f"⚠️ 缺 {a.room1_obj}")

    # ── 房间 2 ──
    if os.path.exists(a.room2_obj):
        m2 = parse_obj(a.room2_obj)
        got = assign_plaster(m2, ROOM2_AREAS["plaster"])
        wv, wf = build_window_panes(ROOM2)
        base = len(m2["vertices"])
        m2["vertices"] += wv
        m2["faces"] += [[base + i for i in f] for f in wf]
        m2["materials"] += ["windows"] * len(wf)
        shutil.copy(a.room2_obj, os.path.join(meshes, "room2.obj"))
        scene["rooms"]["room2"] = {
            "dims": ROOM2["dims"],
            "mesh": m2,
            "sources": ROOM2_SOURCES,
            "receivers": ROOM2_RECEIVERS,
            "areas": ROOM2_AREAS,
            "windowRule": ROOM2_WINDOW,
        }
        print(f"房间2: {len(m2['vertices'])} 顶点, {len(m2['faces'])} 三角 "
              f"(plaster {got:.2f} m², 窗 {len(wf)//2} 扇)")
    else:
        print(f"⚠️ 缺 {a.room2_obj}")

    # ── 房间三（CR4）：3D 用**真实几何**（skp 转换，8 种材质）；数值仍来自体素网格 ──
    if os.path.exists(a.room3_obj):
        m3 = parse_obj(a.room3_obj)
        dims3, off3 = recenter(m3)
        sr = derive_source_receiver(m3)
        shutil.copy(a.room3_obj, os.path.join(meshes, "room3.obj"))
        # 腔体提取的逐三角标记（A2 的自动化判定，供网页红色复核）
        cavity = None
        flags_path = os.path.join(os.path.dirname(a.room3_obj), "..", "cr4_cavity",
                                  "cavity_flags.json")
        flags_path = os.path.normpath(flags_path)
        if os.path.exists(flags_path):
            fl = json.load(open(flags_path))
            if len(fl["keep"]) == len(m3["faces"]):
                cavity = fl
                dropped = sum(1 for x in fl["keep"] if not x)
                print(f"  腔体标记：{len(fl['keep'])} 面，剔除 {dropped} 面"
                      f"（voxel {fl['voxel']} m / thicken {fl['thicken']} m）")
        scene["rooms"]["room3"] = {
            "dims": dims3,
            "cavityKeep": cavity["keep"] if cavity else None,
            "mesh": m3,
            "renderMode": "glassbox",
            "note": "真实几何（scene11.skp）经腔体提取 + CSG 去重 + 法向定向后的最终网格："
                    "8 种材质、5957.6 m²（官方 5851.3，+1.8%）。下方的数值结果就用这份网格。",
            "sources": sr["sources"], "receivers": sr["receivers"],
            "markerScale": 8,        # 33 m 的房间里 7 cm 的标记看不见
            "srNote": "声源/测点由几何质心推导（舞台 parquet 面 +1.5 m、观众区 seating 面），"
                      "**非数据集给出的坐标**——skp 实例树解析不出、SOFA 只有相对听者的位置、"
                      "场景包只下了前半截。",
        }
        print(f"room3 源/测点: {sr}")
        print(f"房间3（真实几何）: {len(m3['vertices'])} 顶点, {len(m3['faces'])} 三角, "
              f"尺寸 {dims3['L']}×{dims3['W']}×{dims3['H']} m")
    else:
        print(f"⚠️ 缺 {a.room3_obj}")

    with open(os.path.join(a.out, "scene.json"), "w") as f:
        json.dump(scene, f, ensure_ascii=False)
    with open(os.path.join(a.out, "scene.js"), "w") as f:
        f.write("window.SCENE = ")
        json.dump(scene, f, ensure_ascii=False)
        f.write(";\n")
    print(f"→ {a.out}/scene.json + scene.js")

    # ── 结果 ──
    results = {
        "bands": BANDS,
        "metricNote": "仿真给出的是主极点的单指数衰减率；对单指数衰减 T20 = T30 = T60 "
                      "（数值相同），因此可直接与任一拟合窗口的实测值比较。"
                      "实测各房间的窗口不同，见每个房间的 measuredMetric。",
        "engineering": ENGINEERING,
        "rooms": [
            {**ROOM1, "configs": ROOM1_CONFIGS, "materials": ROOM1_MATERIALS,
             "materialSource": "由实测 T30 标定（引擎自标定，EDC 口径）"},
            {**ROOM2, "configs": ROOM2_CONFIGS, "materials": ROOM2_MATERIALS,
             "areas": ROOM2_AREAS,
             "materialSource": "BRAS 官方拟合值（不做反解）"},
            {**ROOM3, "configs": ROOM3_CONFIGS, "materials": ROOM3_MATERIALS,
             "areas": ROOM3_AREAS,
             "voxelConfigs": ROOM3_VOXEL_CONFIGS, "voxelBands": ROOM3_VOXEL_BANDS,
             "materialSource": "BRAS 官方 fitted_estimates（按 S=5851.3 / V=8656.5 拟合）"},
        ],
        "efficiency": EFFICIENCY,
    }
    with open(os.path.join(a.out, "results.json"), "w") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)
    with open(os.path.join(a.out, "results.js"), "w") as f:
        f.write("window.SITE_DATA = ")
        json.dump(results, f, ensure_ascii=False)
        f.write(";\n")
    print(f"→ {a.out}/results.json + results.js")


if __name__ == "__main__":
    main()
