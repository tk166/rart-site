"""Alignment for measured BRAS ETC exports with known geometric arrival times."""
import numpy as np


def align_meas_to_direct(ir_meas: np.ndarray, fs: float, t_direct_s: float) -> np.ndarray:
    """Align the local direct peak without wrapping discarded samples."""
    target = round(t_direct_s * fs)
    if not 0 <= target < len(ir_meas):
        raise ValueError("Expected direct arrival outside recording")
    # BRAS timing tolerance. A later reflection can exceed the direct peak.
    radius = round(0.0007 * fs)
    start = max(0, target - radius)
    window = np.abs(ir_meas[start:target + radius + 1])
    if not np.isfinite(window).all() or not window.any():
        raise ValueError("No usable direct peak within 0.7 ms of expected arrival")
    shift = target - (start + int(window.argmax()))
    out = np.zeros_like(ir_meas)
    if shift >= 0:
        out[shift:] = ir_meas[:len(out) - shift]
    else:
        out[:shift] = ir_meas[-shift:]
    return out
