/* 公开声学基准测试数据集（BRAS CR2–CR4、BRAS RS1–RS6、SRIRACHA SR/SRA）
 * 仅保留最终生产落地算法与官方实测的统一口径对照。
 */
window.BENCHMARKS = {
  bands: [125, 250, 500, 1000, 2000, 4000],
  bandLabels: ["125 Hz", "250 Hz", "500 Hz", "1 kHz", "2 kHz", "4 kHz"],

  /* ── 5 个真实房间混响时间平均误差总览（CR 优先） ── */
  roomOverview: [
    { id: "cr2", name: "CR2 · 研讨室",     nameEn: "CR2 · Seminar Room",      meanErr: 1.84, volume: "146 m³" },
    { id: "cr3", name: "CR3 · 室内乐厅",   nameEn: "CR3 · Chamber Hall",      meanErr: 6.40, volume: "3,331 m³" },
    { id: "cr4", name: "CR4 · 大礼堂",     nameEn: "CR4 · Auditorium",        meanErr: 8.14, volume: "8,657 m³" },
    { id: "sr",  name: "SR · 实验室空房",  nameEn: "SR · Empty Lab",          meanErr: 3.88, volume: "73.5 m³" },
    { id: "sra", name: "SRA · 实验室吸声", nameEn: "SRA · Absorber Lab",      meanErr: 6.35, volume: "73.5 m³" },
  ],

  /* ══════════════════ 1. BRAS 真实厅堂 (CR2 / CR3 / CR4) ══════════════════ */
  cr: {
    cr2: {
      id: "cr2",
      officialLabel: "官方实测 T20",
      officialLabelEn: "Measured T20",
      simLabel: "RART 仿真（ART-EDC）",
      simLabelEn: "RART Sim (ART-EDC)",
      official: [1.453, 1.345, 2.018, 1.934, 1.715, 1.604],
      simulated: [1.439, 1.352, 1.998, 1.934, 1.837, 1.626],
      meanErr: 1.84,
      clarity: {
        c80Official: [0.55, 0.90, -1.86, -0.61, -0.48, 0.16],
        c80Sim:      [0.96, 1.29, -1.00, -0.80, -0.51, 0.18],
        c80Mean:     0.32,
        d50Official: [29.5, 39.4, 27.8, 32.1, 35.6, 36.6],
        d50Sim:      [39.8, 42.0, 30.5, 31.3, 32.7, 36.1],
        d50Mean:     3.28,
      },
    },

    cr3: {
      id: "cr3",
      officialLabel: "官方实测 T20",
      officialLabelEn: "Measured T20",
      simLabel: "RART 仿真（ART-EDC）",
      simLabelEn: "RART Sim (ART-EDC)",
      official: [1.563, 1.497, 1.258, 1.341, 1.320, 1.049],
      simulated: [1.458, 1.393, 1.178, 1.259, 1.238, 0.985],
      meanErr: 6.40,
      clarity: {
        c80Official: [-0.95, 0.57, 1.24, 1.35, 1.40, 2.72],
        c80Sim:      [-0.25, 0.24, 1.02, 0.52, 0.83, 2.51],
        c80Mean:     0.48,
        d50Official: [27.7, 40.3, 42.3, 39.9, 41.2, 49.0],
        d50Sim:      [34.8, 37.1, 40.9, 38.4, 40.0, 48.1],
        d50Mean:     2.53,
      },
    },

    cr4: {
      id: "cr4",
      officialLabel: "官方实测 T20",
      officialLabelEn: "Measured T20",
      simLabel: "RART 仿真（ART-EDC）",
      simLabelEn: "RART Sim (ART-EDC)",
      official: [2.263, 2.378, 2.043, 2.145, 1.887, 1.405],
      simulated: [2.065, 2.180, 1.845, 2.000, 1.724, 1.311],
      meanErr: 8.14,
      clarity: {
        c80Official: [-1.41, -1.73, -0.34, -2.15, -0.35, 1.68],
        c80Sim:      [-2.40, -2.49, -1.51, -1.93, -0.92, 0.93],
        c80Mean:     0.74,
        d50Official: [31.8, 27.3, 34.4, 27.3, 36.3, 45.4],
        d50Sim:      [26.9, 26.3, 30.6, 28.6, 33.3, 41.9],
        d50Mean:     2.91,
      },
    },
  },

  /* ══════════════════ 2. BRAS 物理基准 (RS1–RS6) ══════════════════ */
  rs: {
    rs1: {
      series: [
        { name: "刚性板（5带均|Δ| 2.04 dB；n=38加权 1.2 dB）", nameEn: "Rigid Plate (5-band |Δ| 2.04 dB; n=38 1.2 dB)",    data: [null, -6.1, -3.2, -0.2, -0.5, -0.2], color: "#38bdf8" },
        { name: "吸声板（5带均|Δ| 0.90 dB；n=34加权 1.1 dB）", nameEn: "Absorber Plate (5-band |Δ| 0.90 dB; n=34 1.1 dB)", data: [null, -1.9, -0.6,  0.7, -0.8,  0.5], color: "#4ade80" },
        { name: "扩散板（5带均|Δ| 2.84 dB；n=37加权 3.0 dB）", nameEn: "Diffuser Plate (5-band |Δ| 2.84 dB; n=37 3.0 dB)", data: [null, -0.9,  9.1,  1.0,  0.4, -2.8], color: "#fbbf24" },
      ],
    },
    rs2: {
      spec: [
        { name: "1m 刚性方板", nameEn: "1 m Rigid Plate",    data: [null,  2.6, 1.7, 0.0, -3.1, -1.2], color: "#38bdf8" },
        { name: "1m 吸声方板", nameEn: "1 m Absorber Plate", data: [null,  2.1, 2.0, 0.2, -2.8, -1.7], color: "#4ade80" },
        { name: "2m 刚性方板", nameEn: "2 m Rigid Plate",    data: [null, -2.4, 2.2, 2.1, -0.1, -0.8], color: "#a78bfa" },
        { name: "2m 吸声方板", nameEn: "2 m Absorber Plate", data: [null, -1.3, 2.5, 3.3,  0.1,  0.4], color: "#22d3ee" },
      ],
      diffShadow: [
        { name: "1m 刚性 · 边缘衍射", nameEn: "1 m Rigid · Edge Diffraction",    data: [null, -9.6, -4.1,  0.7,  8.1, 15.4], color: "#fbbf24" },
        { name: "1m 吸声 · 边缘衍射", nameEn: "1 m Absorber · Edge Diffraction", data: [null, -9.3, -6.6,  1.6,  6.1, 14.0], color: "#f59e0b" },
        { name: "2m 刚性 · 边缘衍射", nameEn: "2 m Rigid · Edge Diffraction",    data: [null, null,  3.4, 11.7, 18.3, 21.6], color: "#f87171" },
        { name: "2m 吸声 · 边缘衍射", nameEn: "2 m Absorber · Edge Diffraction", data: [null, null,  1.7, 10.5, 17.3, 19.9], color: "#fb7185" },
        { name: "2m 刚性 · 阴影区",   nameEn: "2 m Rigid · Shadow Zone",         data: [null, null, null, null, -7.9, -4.5], color: "#94a3b8", dashed: true },
        { name: "1m 刚性 · 阴影区",   nameEn: "1 m Rigid · Shadow Zone",         data: [null, null, null, null, -1.5,  0.1], color: "#64748b", dashed: true },
      ],
    },
    rs3: {
      paths: [
        { label: "0 阶 · 直达",    labelEn: "Order 0 · Direct",    dist: 4.0,  tAnalytic: 11.66, tMeas: 11.79, dtMs: -0.13, s2: [  0.0,  0.0,  0.0,  0.0,  0.0,  0.0] },
        { label: "1 阶 · 板0",     labelEn: "Order 1 · Plate 0",   dist: 10.0, tAnalytic: 29.16, tMeas: 29.27, dtMs: -0.11, s2: [ -3.4, -1.5,  1.7,  5.3,  3.5,  0.6] },
        { label: "2 阶 · 0→1",     labelEn: "Order 2 · 0→1",       dist: 16.0, tAnalytic: 46.65, tMeas: 47.78, dtMs: -1.13, s2: [  5.8, -4.0, -2.6, -0.1, -1.5, -0.2] },
        { label: "2 阶 · 1→0",     labelEn: "Order 2 · 1→0",       dist: 24.0, tAnalytic: 69.97, tMeas: 70.45, dtMs: -0.48, s2: [  4.5,  1.6, -3.6, -6.6, -4.2, -0.1] },
        { label: "3 阶 · 0→1→0",   labelEn: "Order 3 · 0→1→0",     dist: 30.0, tAnalytic: 87.46, tMeas: 88.03, dtMs: -0.57, s2: [ 18.8,  6.3, -0.9, -1.3, -1.7,  2.5] },
        { label: "4 阶 · 0→1→0→1", labelEn: "Order 4 · 0→1→0→1",   dist: 36.0, tAnalytic: 104.96,tMeas: 105.69,dtMs: -0.73, s2: [  4.4,  3.4,  1.9, -0.2, -7.4, -5.1] },
        { label: "4 阶 · 1→0→1→0", labelEn: "Order 4 · 1→0→1→0",   dist: 44.0, tAnalytic: 128.28,tMeas: 128.93,dtMs: -0.65, s2: [-11.8,  1.0,  0.1, -4.9, -8.4, -4.2] },
      ],
      /* 仅统计 1–4 阶 6 条反射路径（不含恒为 0.0 dB 的 0 阶直达声） */
      s2ReflMeanAbs: [8.12, 2.97, 1.80, 3.07, 4.45, 2.12],
      s2ReflSignedMean: [3.05, 1.13, -0.57, -1.30, -3.28, -1.08],
    },
    rs4: {
      series: [
        { name: "正对中心 · 镜面区", nameEn: "On-Center · Specular Zone",    data: [null,  0.5,  6.5, 3.4, 2.3, -2.5], color: "#38bdf8" },
        { name: "正对中心 · 衍射区", nameEn: "On-Center · Diffraction Zone", data: [null, null, 14.9, 5.6, 1.7, -7.8], color: "#f87171" },
        { name: "偏离中心 · 衍射区", nameEn: "Off-Center · Diffraction Zone",data: [null,  1.1,  3.6, 1.7, 1.8, -8.7], color: "#fbbf24" },
      ],
    },
    rs5: {
      utd: [-4.9, -1.2, -1.6, -5.2, -3.7, -2.8],
      coveragePct: 70,
      coverageStr: "26 / 37",
      simArrivals: 35,
      measArrivals: 37,
    },
    rs6: {
      utd: [3.1, 0.6, -2.5, -5.6, -5.9, -8.6],
      coveragePct: 60,
      coverageStr: "21 / 35",
      simArrivals: 18,
      measArrivals: 35,
    },
  },

  /* ══════════════════ 3. SRIRACHA 实验室 (SR / SRA) ══════════════════ */
  sriracha: {
    sr: {
      id: "sr",
      officialLabel: "官方实测 T30",
      officialLabelEn: "Measured T30",
      simLabel: "RART 仿真（ART-EDC）",
      simLabelEn: "RART Sim (ART-EDC)",
      official: [1.533, 1.423, 1.558, 1.630, 1.573, 1.318],
      simulated: [1.476, 1.383, 1.513, 1.551, 1.499, 1.261],
      meanErr: 3.88,
    },
    sra: {
      id: "sra",
      officialLabel: "官方实测 T30",
      officialLabelEn: "Measured T30",
      simLabel: "RART 仿真（ART-EDC）",
      simLabelEn: "RART Sim (ART-EDC)",
      official: [0.906, 0.863, 0.789, 0.742, 0.709, 0.629],
      simulated: [0.978, 0.839, 0.739, 0.690, 0.646, 0.597],
      meanErr: 6.35,
    },
  },
};
