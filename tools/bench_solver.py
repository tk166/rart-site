#!/usr/bin/env python3
"""RART 与参考实现 **raves** 的计算效率对标（同一份几何、同一份材质、同一采样参数）。

# 为什么要自己造几何

raves 的 `example environments/` 不在 PyPI 包里，而且要公平对比就**必须两边吃同一个 OBJ**。
所以这里直接生成鞋盒网格（`Patch_<1起>_Mat_<材料>`，法向朝内），
两边都从这一份文件出发。

# raves 的目录契约（实测自 `raves/src/utils/raves_io.py`）

| 要求 | 出处 |
|---|---|
| `mesh.obj` **第一行必须是** `mtllib mesh.mtl` | `load_mesh_as_arrays:411` |
| 面必须是三角形 | `:452` |
| `usemtl` 为 `Patch_<1起>_Mat_<材料名>` | `:479` |
| `materials.csv`：第一行 `Frequencies,…`，每个材料**出现两次**（先吸声后散射）| `:733` / `:747` |

# 分阶段计时

`raves.api.raves(..., skip_MoDART=True)` 只跑 ART；`skip_ART=True` 只跑 MoD-ART。
对应本实现的 `sabake art` 与 `sabake bake`。

# ⚠️ 必须用 release 构建

同一份网格，`target/debug/sabake` 比 `target/release/sabake` 慢一个数量级（实测约 15×）。
拿 debug 与参考实现对比会得出相反结论。本脚本默认指向 release 产物。

# 计时噪声

单次计时受页缓存与热降频影响，实测同一场景可差 3 倍（raves 6-patch 测到 7.3 / 20.0 / 8.9 s）。
因此每个阶段重复 `--reps` 次取中位数。

# 用法

```bash
uv run --with raves --with scipy --with numpy python tools/bench_solver.py \
    --out data/bench.json
```
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time

# ───────────────────────── 几何生成 ─────────────────────────
MATS = {"floor": "wood", "ceiling": "plaster",
        "x0": "plaster", "x1": "concrete", "y0": "concrete", "y1": "wood"}


def shoebox_faces(L, W, H, n_part):
    """返回 [(patch_name, material, [triangle, ...])]，法向一律朝房间内部。

    `n_part` = 每面墙沿两个方向的细分数（1 ⇒ 每面一个 patch，共 6 个）。

    ⚠️ 不手算顶点顺序：先按统一规则生成，再**自动翻转**朝外的三角，
    最后 `check_inward` 断言。手算方向在本项目已经错过一次。
    """
    out = []

    def emit(name, n, mapper):
        tris = []
        for i in range(n):
            for j in range(n):
                ua, ub = i / n, (i + 1) / n
                va, vb = j / n, (j + 1) / n
                p00, p10 = mapper(ua, va), mapper(ub, va)
                p11, p01 = mapper(ub, vb), mapper(ua, vb)
                tris += [[p00, p10, p11], [p00, p11, p01]]
        out.append((name, MATS[name], tris))

    def sc(u, lo, hi):
        return lo + (hi - lo) * u

    emit("floor",   n_part, lambda u, v: (sc(u, 0, L), sc(v, 0, W), 0.0))
    emit("ceiling", n_part, lambda u, v: (sc(u, 0, L), sc(v, 0, W), H))
    emit("x0",      n_part, lambda u, v: (0.0, sc(u, 0, W), sc(v, 0, H)))
    emit("x1",      n_part, lambda u, v: (L,   sc(u, 0, W), sc(v, 0, H)))
    emit("y0",      n_part, lambda u, v: (sc(u, 0, L), 0.0, sc(v, 0, H)))
    emit("y1",      n_part, lambda u, v: (sc(u, 0, L), W,   sc(v, 0, H)))

    orient_inward(out, (L / 2, W / 2, H / 2))
    return out


def tri_normal(t):
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = t
    u = (bx - ax, by - ay, bz - az)
    v = (cx - ax, cy - ay, cz - az)
    return (u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0])


def orient_inward(patches, center):
    """把朝外的三角翻转顶点顺序，使其法向指向房间内部。"""
    flipped = 0
    for _, _, tris in patches:
        for t in tris:
            n = tri_normal(t)
            m = (sum(p[0] for p in t) / 3 - center[0],
                 sum(p[1] for p in t) / 3 - center[1],
                 sum(p[2] for p in t) / 3 - center[2])
            # m 是从房间中心指向该三角的向量；n·m > 0 ⇒ 法向朝外 ⇒ 翻转
            if sum(a * b for a, b in zip(n, m)) > 0:
                t[1], t[2] = t[2], t[1]
                flipped += 1
    if flipped:
        print(f"    （自动翻转了 {flipped} 个三角的法向）")


def check_inward(patches, L, W, H):
    """法向必须朝内（写反会让 T60 从几百秒掉到 0.0x 秒，且不报错）。"""
    c = (L / 2, W / 2, H / 2)
    for name, _, tris in patches:
        for t in tris:
            n = tri_normal(t)
            m = (sum(p[0] for p in t) / 3 - c[0],
                 sum(p[1] for p in t) / 3 - c[1],
                 sum(p[2] for p in t) / 3 - c[2])
            if sum(a * b for a, b in zip(n, m)) > 0:
                raise SystemExit(f"❌ {name} 仍有法向朝外的三角")


def write_obj(path, patches, with_mtllib):
    lines = ["mtllib mesh.mtl"] if with_mtllib else []
    verts = []
    for i, (name, mat, tris) in enumerate(patches, start=1):
        lines.append(f"usemtl Patch_{i}_Mat_{mat}")
        for t in tris:
            idx = []
            for p in t:
                verts.append(p)
                idx.append(len(verts))
            lines.append("f " + " ".join(str(k) for k in idx))
    body = [f"v {x:.6f} {y:.6f} {z:.6f}" for x, y, z in verts]
    with open(path, "w") as f:
        f.write("\n".join(lines + body) + "\n")


def write_materials(path, freqs, absorb, scat):
    with open(path, "w") as f:
        f.write("Frequencies, " + ", ".join(str(float(x)) for x in freqs) + "\n")
        for name in sorted(absorb):
            f.write(f"{name}, " + ", ".join(f"{v}" for v in absorb[name]) + "\n")
            f.write(f"{name}, " + ", ".join(f"{v}" for v in scat[name]) + "\n")


# ───────────────────────── 计时 ─────────────────────────
def median(xs):
    xs = sorted(xs)
    n = len(xs)
    return xs[n // 2] if n % 2 else 0.5 * (xs[n // 2 - 1] + xs[n // 2])


R60 = re.compile(r"频段\s*(\d+).*?T60\s*=\s*\[([^\]]+)\]")


def run(cmd, **kw):
    t = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", **kw)
    return time.time() - t, r


def bench_raves(folder, band_freqs, pool):
    """返回 (ART 秒, MoD-ART 秒)；失败抛异常，**不静默填 0**。"""
    # raves 0.2.x 对二维向量调 np.cross，numpy>=2 会抛错 ⇒ 装兼容 shim（不改环境）
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import np_compat  # noqa: F401
    from raves.api import raves

    t = time.time()
    raves(folder, overwrite=True, skip_MoDART=True,
          points_per_square_meter=40.0, rays_per_hemisphere=2000,
          multiprocess_pool_size=pool, skip_T60_plots=True)
    art = time.time() - t

    t = time.time()
    raves(folder, overwrite=False, skip_ART=True,
          max_slopes_per_band=6, skip_T60_plots=True)
    modart = time.time() - t
    return art, modart


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/bench.json")
    workspace = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    exe = "rart-baker.exe" if os.name == "nt" else "rart-baker"
    ap.add_argument("--sabake", default=os.path.join("target", "release", exe))
    ap.add_argument("--studio", default=os.path.join(workspace, "rart-baker"))
    ap.add_argument("--work", default=os.path.join(workspace, "bench"))
    ap.add_argument("--pool", type=int, default=os.cpu_count() or 4)
    ap.add_argument("--reps", type=int, default=3,
                    help="每个阶段重复次数，取中位数（单次计时噪声可达 3 倍）")
    ap.add_argument("--scenes", default="6,12",
                    help="逗号分隔的 n_part：每面墙切 n×n 格 ⇒ patch 数 = 6·n²")
    a = ap.parse_args()

    sabake = a.sabake if os.path.isabs(a.sabake) else os.path.join(a.studio, a.sabake)
    if not os.path.exists(sabake):
        raise SystemExit(f"找不到 rart-baker：{sabake}（先在 rart-baker 执行 cargo build --release）")

    L, W, H = 8.0, 6.0, 3.0
    freqs = [125, 250, 500, 1000, 2000, 4000]
    absorb = {
        "plaster":  [0.02, 0.02, 0.03, 0.03, 0.04, 0.05],
        "wood":     [0.15, 0.15, 0.11, 0.10, 0.07, 0.06],
        "concrete": [0.01, 0.01, 0.01, 0.02, 0.02, 0.03],
    }
    scat = {
        "plaster":  [0.10] * 6,
        "wood":     [0.10] * 6,
        "concrete": [0.05] * 6,
    }

    os.makedirs(a.work, exist_ok=True)
    rows = []

    for spec in a.scenes.split(","):
        n = int(spec)
        npatch = 6 * n * n
        tag = f"sb{n}"
        base = os.path.join(a.work, tag)
        os.makedirs(base, exist_ok=True)

        patches = shoebox_faces(L, W, H, n)
        check_inward(patches, L, W, H)
        ntri = sum(len(t) for _, _, t in patches)

        # 两边共用的 OBJ 与材质
        obj = os.path.join(base, "mesh.obj")
        write_obj(obj, patches, with_mtllib=True)     # 第一行 mtllib ⇒ raves 可读
        open(os.path.join(base, "mesh.mtl"), "w").write("# stub\n")
        mats_csv = os.path.join(base, "materials.csv")
        write_materials(mats_csv, freqs, absorb, scat)

        print(f"\n=== {tag}：{npatch} patch / {ntri} 三角 / {len(freqs)} 频段 "
              f"/ {L}×{W}×{H} m", flush=True)

        # ① raves（重复取中位：单次计时受页缓存/热降频影响，实测可差 3 倍）
        ra_s, rm_s = [], []
        for _ in range(a.reps):
            ra, rm = bench_raves(base, freqs, a.pool)
            ra_s.append(ra); rm_s.append(rm)
            print(f"    raves  ART {ra:7.2f}  MoD-ART {rm:6.2f}", flush=True)
        ra, rm = median(ra_s), median(rm_s)
        print(f"  raves    中位 ART {ra:7.2f} s   MoD-ART {rm:7.2f} s", flush=True)

        # ② RART（本实现）
        artdir = os.path.join(base, "rart")
        sa_s, sm_s = [], []
        for _ in range(a.reps):
            dt, r = run([sabake, "art", obj, "--materials", mats_csv, "-o", artdir,
                         "--points", "40", "--rays", "2000",
                         "--air-at", "center", "--humidity", "50", "--temperature", "20"])
            if r.returncode != 0:
                raise SystemExit(f"sabake art 失败：\n{r.stdout[-1500:]}\n{r.stderr[-1500:]}")
            sa_s.append(dt)
            dt, r = run([sabake, "bake", artdir, "-o", os.path.join(base, "rart.sabundle"),
                         "--nev", "6", "--fs", "5000"])
            if r.returncode != 0:
                raise SystemExit(f"sabake bake 失败：\n{r.stdout[-1500:]}")
            sm_s.append(dt)
            print(f"    RART   ART {sa_s[-1]:7.2f}  bake    {sm_s[-1]:6.2f}", flush=True)
        sa, sm = median(sa_s), median(sm_s)
        t60 = {}
        for m in R60.finditer(r.stdout):
            t60[int(m.group(1))] = float(m.group(2).split(",")[0])
        print(f"  RART     中位 ART {sa:7.2f} s   bake    {sm:7.2f} s", flush=True)

        rows.append({
            "scene": tag, "n_patch": npatch, "n_triangle": ntri,
            "bands": len(freqs), "pool": a.pool,
            "raves_art": round(ra, 2), "raves_modart": round(rm, 2),
            "rart_art": round(sa, 2), "rart_bake": round(sm, 2),
            "reps": a.reps, "raw": {"raves_art": [round(x, 2) for x in ra_s],
                                    "rart_art": [round(x, 2) for x in sa_s]},
            "speedup_art": round(ra / sa, 2),
            "speedup_total": round((ra + rm) / (sa + sm), 2),
            "rart_t60": [t60.get(i + 1) for i in range(len(freqs))],
        })

    payload = {
        "note": "同一份 OBJ、同一份材质表、同样 40 点/m² 与 2000 射线；"
                "raves 用 multiprocess（pool=%d），RART 用 rayon 全核。" % a.pool,
        "cpu": os.popen("sysctl -n machdep.cpu.brand_string 2>/dev/null || uname -m").read().strip(),
        "cores": a.pool,
        "rows": rows,
    }
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with open(a.out, "w") as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)
    with open(os.path.splitext(a.out)[0] + ".js", "w") as f:
        f.write("window.BENCH = ")
        json.dump(payload, f, ensure_ascii=False)
        f.write(";\n")
    print(f"\n→ {a.out}")
    for r in rows:
        print(f"  {r['scene']:>5}  {r['n_patch']:>3} patch  "
              f"ART {r['speedup_art']:>5.1f}×  合计 {r['speedup_total']:>5.1f}×")


if __name__ == "__main__":
    main()
