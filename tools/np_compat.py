"""让在 numpy<2 下写的代码能在 numpy>=2 上跑（不改环境、不改上游）。

本项目用到的是 raves 0.2.x：它在 `compute_ART` 里对**二维向量**调 `np.cross`，
numpy<2 会静默返回标量（z 分量），numpy>=2 直接抛
`ValueError: Both input arrays must be (arrays of) 3-dimensional vectors`。
这里把旧行为补回来，并顺带补上几个 numpy2 删掉的别名。
"""
import numpy as np

_orig_cross = np.cross


def _cross(a, b, axisa=-1, axisb=-1, axisc=-1, axis=None):
    a_arr, b_arr = np.asarray(a), np.asarray(b)
    # numpy<2 的行为：两个 2 维向量 ⇒ 返回标量（叉积的 z 分量）
    if a_arr.ndim >= 1 and b_arr.ndim >= 1 and a_arr.shape[-1] == 2 and b_arr.shape[-1] == 2:
        if axis is not None:
            axisa = axisb = axisc = axis
        out = a_arr[..., 0] * b_arr[..., 1] - a_arr[..., 1] * b_arr[..., 0]
        return out
    return _orig_cross(a, b, axisa=axisa, axisb=axisb, axisc=axisc, axis=axis)


np.cross = _cross

# numpy 2 删掉的别名（raves 及一些依赖可能仍在用）
for _name, _val in [("float_", float), ("int_", int), ("bool_", bool),
                    ("object_", object), ("unicode_", str), ("str_", str),
                    ("complex_", complex), ("longfloat", np.longdouble),
                    ("infty", np.inf), ("Inf", np.inf), ("NaN", np.nan)]:
    if not hasattr(np, _name):
        setattr(np, _name, _val)
if not hasattr(np, "alltrue"):
    np.alltrue = np.all
if not hasattr(np, "sometrue"):
    np.sometrue = np.any

print("[np_compat] numpy", np.__version__, "已启用二维 cross 兼容")
