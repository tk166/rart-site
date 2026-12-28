/* 声学基准测试页：双语图表 + 4 房 3D 几何 + 左侧导航 Scroll-Spy + 每图下方图例含义说明 */
import { mountRoom, meshAreas } from "./room3d.js?v=20";

const B = window.BENCHMARKS;
const S = window.SCENE;
const C = window.COLORS;

const chartMap = new Map();
const charts = [];
const mounted3D = [];

/* ─────────────────── 通用工具 ─────────────────── */
function currentLang() {
  if (typeof window.getSiteLang === "function") return window.getSiteLang();
  return document.documentElement.dataset.lang === "en" ? "en" : "zh";
}

function makeChart(elId, option) {
  const el = document.getElementById(elId);
  if (!el) return null;
  let ch = chartMap.get(elId);
  if (!ch) {
    ch = echarts.init(el, null, { renderer: "canvas" });
    chartMap.set(elId, ch);
    charts.push(ch);
  }
  ch.setOption(option, true);
  return ch;
}

function renderLegendExplain(chartElId, items, isEn) {
  const chartEl = document.getElementById(chartElId);
  if (!chartEl) return;
  const sep = isEn ? ": " : "：";
  let box = chartEl.nextElementSibling;
  if (!box || !box.classList.contains("chart-explain")) {
    box = document.createElement("div");
    box.className = "chart-explain";
    chartEl.insertAdjacentElement("afterend", box);
  }
  box.innerHTML = items
    .map(([color, style, label, desc]) => {
      const cls = style === "bar" ? "ce-swatch bar" : style === "dashed" ? "ce-swatch dashed" : "ce-swatch";
      const st = style === "dashed" ? `color:${color}` : `background:${color}`;
      return `<div class="chart-explain-item"><span class="${cls}" style="${st}"></span><span><strong>${label}</strong>${sep}${desc}</span></div>`;
    })
    .join("");
}

function legendHTML(entries, extra = []) {
  const row = (color, label, shape) =>
    `<div class="legend-row"><span class="swatch ${shape || ""}" style="background:${color}"></span>${label}</div>`;
  return (
    entries.map(([mat, label]) => row(C[mat] || "#8899aa", label)).join("") +
    extra.map(([color, label, shape]) => row(color, label, shape)).join("")
  );
}

function hudHTML(lines) {
  return lines
    .map(([k, v]) => `<div class="hud-row"><span class="faint">${k}</span><span class="mono">${v}</span></div>`)
    .join("");
}

function relErrPct(sim, meas) {
  return ((sim - meas) / meas) * 100;
}

function fmtSigned(v, digits = 1, unit = "") {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const sign = v >= 0 ? "+" : "";
  return `${sign}${Number(v).toFixed(digits)}${unit}`;
}

function matName(mat, isEn) {
  const table = isEn ? window.MAT_LABEL_EN || window.MAT_LABEL : window.MAT_LABEL;
  if (!table) return mat;
  return table[mat] || table[mat.replace(/^mat_scene11_/, "")] || mat;
}

/* ─────────────────── 1. 左侧导航 Scroll-Spy ─────────────────── */
(function initScrollSpy() {
  const links = [...document.querySelectorAll(".sidebar .sb-link")];
  const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const sections = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);

  const setActive = (id) => {
    links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${id}`));
  };

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) setActive(visible[0].target.id);
      },
      { rootMargin: "-76px 0px -60% 0px", threshold: 0.01 }
    );
    sections.forEach((sec) => io.observe(sec));
  }

  links.forEach((a) => {
    a.addEventListener("click", () => setActive(a.getAttribute("href").slice(1)));
  });
})();

/* ─────────────────── 2. 挂载 3D 房间模型（WebGL 画布仅初始化一次） ─────────────────── */
function register3DScene(stageId, hudId, legendId, sceneKey, extraLegendZh, extraLegendEn) {
  const room = S.rooms[sceneKey];
  if (!room) return;
  mountRoom(stageId, room);
  const a = meshAreas(room);
  const total = Object.values(a).reduce((s, v) => s + v, 0);
  const sortedMats = Object.entries(a).sort((x, y) => y[1] - x[1]);
  mounted3D.push({ room, sortedMats, total, hudId, legendId, extraLegendZh, extraLegendEn });
}

function render3DLabels(isEn) {
  for (const item of mounted3D) {
    const { room, sortedMats, total, hudId, legendId, extraLegendZh, extraLegendEn } = item;
    const hudEl = document.getElementById(hudId);
    if (hudEl) {
      hudEl.innerHTML = hudHTML(
        isEn
          ? [
              ["Dimensions", `${room.dims.L.toFixed(1)}×${room.dims.W.toFixed(1)}×${room.dims.H.toFixed(1)} m`],
              ["Triangles", `${room.mesh.faces.length}`],
              ["Materials", `${sortedMats.length}`],
            ]
          : [
              ["尺寸", `${room.dims.L.toFixed(1)}×${room.dims.W.toFixed(1)}×${room.dims.H.toFixed(1)} m`],
              ["三角面", `${room.mesh.faces.length}`],
              ["材质数", `${sortedMats.length}`],
            ]
      );
    }

    const legendEl = document.getElementById(legendId);
    if (legendEl) {
      legendEl.innerHTML = legendHTML(
        sortedMats.map(([m, area]) => [
          m,
          isEn
            ? `${matName(m, true)} — ${area.toFixed(1)} m² (${((area / total) * 100).toFixed(0)}%)`
            : `${matName(m, false)}　${area.toFixed(1)} m²（${((area / total) * 100).toFixed(0)}%）`,
        ]),
        isEn ? extraLegendEn : extraLegendZh
      );
    }
  }
}

register3DScene(
  "stage-cr2",
  "hud-cr2",
  "legend-cr2",
  "room2",
  [
    [C.source, "扬声器 × 2", "dot"],
    [C.receiver, "测点 × 5", "dot"],
  ],
  [
    [C.source, "Loudspeakers × 2", "dot"],
    [C.receiver, "Receivers × 5", "dot"],
  ]
);

register3DScene(
  "stage-cr3",
  "hud-cr3",
  "legend-cr3",
  "cr3",
  [
    [C.source, "舞台声源区", "dot"],
    [C.receiver, "观众席测点区", "dot"],
  ],
  [
    [C.source, "Stage Source Zone", "dot"],
    [C.receiver, "Audience Receiver Zone", "dot"],
  ]
);

register3DScene(
  "stage-cr4",
  "hud-cr4",
  "legend-cr4",
  "room3",
  [
    [C.source, "舞台声源", "dot"],
    [C.receiver, "观众区测点", "dot"],
  ],
  [
    [C.source, "Stage Sources", "dot"],
    [C.receiver, "Audience Receivers", "dot"],
  ]
);

register3DScene(
  "stage-sr",
  "hud-sr",
  "legend-sr",
  "room1",
  [
    [C.source, "声源扫描面（32×32）", "dot"],
    [C.receiver, "麦克风阵列（64 只）", "dot"],
  ],
  [
    [C.source, "Source Scan Plane (32×32)", "dot"],
    [C.receiver, "Microphone Array (64 mics)", "dot"],
  ]
);

/* ─────────────────── 3. 图表与表格渲染函数 ─────────────────── */
function renderOverviewChart(isEn) {
  const seriesName = isEn ? "RART Mean |Δ| Error" : "RART 仿真平均误差";
  const refLabel = isEn ? "10% reference" : "10% 参考线";

  makeChart(
    "chart-overview",
    Object.assign({}, window.chartTheme, {
      grid: { left: 60, right: 24, top: 44, bottom: 48 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        valueFormatter: (v) => `${Number(v).toFixed(2)}%`,
      }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: [seriesName],
      }),
      xAxis: Object.assign(window.axisX(""), {
        type: "category",
        data: B.roomOverview.map((r) => `${isEn ? r.nameEn : r.name}\n(${r.volume})`),
        axisLabel: { color: "#cbd5e1", fontSize: 12, lineHeight: 17 },
      }),
      yAxis: Object.assign(
        window.axisY(isEn ? "Mean Relative Error |Δ| (%)" : "平均相对误差 |Δ| (%)"),
        { type: "value", min: 0, max: 12 }
      ),
      series: [
        {
          name: seriesName,
          type: "bar",
          barMaxWidth: 46,
          data: B.roomOverview.map((r) => r.meanErr),
          itemStyle: { color: "#4ade80", borderRadius: [5, 5, 0, 0] },
          label: {
            show: true,
            position: "top",
            color: "#4ade80",
            fontFamily: "ui-monospace, monospace",
            fontSize: 12,
            fontWeight: 600,
            formatter: (p) => `${p.value.toFixed(2)}%`,
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "rgba(34,211,238,0.55)", type: "dashed", width: 1.4 },
            label: { color: "#22d3ee", fontSize: 11, formatter: refLabel },
            data: [{ yAxis: 10 }],
          },
        },
      ],
    })
  );

  renderLegendExplain(
    "chart-overview",
    isEn
      ? [
          [
            "#4ade80",
            "bar",
            "RART Mean |Δ| Error",
            "Mean absolute relative error between RART's production baking solver (Acoustic Radiance Transfer + Energy Decay Curve) and official measured reverberation times across the six octave bands (125 Hz – 4 kHz).",
          ],
          [
            "#22d3ee",
            "dashed",
            "10% Reference Line",
            "Engineering acceptance reference threshold (approx. 2× the ~5% perceptual JND for reverberation time); all 5 real rooms fall below this bound.",
          ],
        ]
      : [
          [
            "#4ade80",
            "bar",
            "RART 仿真平均误差",
            "125 Hz – 4 kHz 六个倍频程上，RART 最终烘焙算法（声学辐射度传递 + 能量衰减曲线）与官方实测混响时间的平均绝对相对误差。",
          ],
          [
            "#22d3ee",
            "dashed",
            "10% 参考线",
            "工程验收参考阈值（相当于人耳混响时间感知阈 JND 约 5% 的两倍带宽），全 5 个真实房间均位于参考线以内。",
          ],
        ],
    isEn
  );
}

function renderRoomRtChart(elId, room, measuredDesc, isEn) {
  const allVals = [...room.official, ...room.simulated];
  const lo = Math.max(0, Math.floor((Math.min(...allVals) - 0.15) * 10) / 10);
  const hi = Math.ceil((Math.max(...allVals) + 0.15) * 10) / 10;
  const offName = isEn ? room.officialLabelEn : room.officialLabel;
  const simName = isEn ? room.simLabelEn : room.simLabel;

  makeChart(
    elId,
    Object.assign({}, window.chartTheme, {
      grid: { left: 56, right: 20, top: 50, bottom: 40 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "axis",
        valueFormatter: (v) => `${Number(v).toFixed(3)} s`,
      }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: [offName, simName],
      }),
      xAxis: Object.assign(window.axisX(""), { type: "category", data: B.bandLabels }),
      yAxis: Object.assign(
        window.axisY(isEn ? "Reverberation Time (s)" : "混响时间 (s)"),
        { type: "value", min: lo, max: hi }
      ),
      series: [
        {
          name: offName,
          type: "line",
          data: room.official,
          symbol: "circle",
          symbolSize: 8,
          lineStyle: { width: 4, color: "#22d3ee", cap: "round" },
          itemStyle: { color: "#22d3ee" },
          z: 5,
        },
        {
          name: simName,
          type: "line",
          data: room.simulated,
          symbol: "diamond",
          symbolSize: 8,
          lineStyle: { width: 2.4, type: "dashed", color: "#4ade80" },
          itemStyle: { color: "#4ade80" },
          z: 8,
        },
      ],
    })
  );

  renderLegendExplain(
    elId,
    [
      ["#22d3ee", "solid", offName, measuredDesc],
      [
        "#4ade80",
        "dashed",
        simName,
        isEn
          ? "Reverberation time computed by RART's offline baking pipeline (1:1 watertight geometry and measured temperature/humidity, solved via Acoustic Radiance Transfer and Energy Decay Curve fitting)."
          : "RART 最终离线烘焙链路计算的混响时间（基于 1:1 封闭几何与实测温湿度，通过声学辐射度传递与能量衰减曲线拟合得到）。",
      ],
    ],
    isEn
  );
}

function renderRoomClarityChart(elId, cl, isEn) {
  const c80Meas = isEn ? "C80 Measured (dB)" : "C80 实测 (dB)";
  const c80Sim = isEn ? "C80 Simulated (dB)" : "C80 仿真 (dB)";
  const d50Meas = isEn ? "D50 Measured (%)" : "D50 实测 (%)";
  const d50Sim = isEn ? "D50 Simulated (%)" : "D50 仿真 (%)";

  makeChart(
    elId,
    Object.assign({}, window.chartTheme, {
      grid: { left: 54, right: 54, top: 52, bottom: 40 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, { trigger: "axis" }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: [c80Meas, c80Sim, d50Meas, d50Sim],
      }),
      xAxis: Object.assign(window.axisX(""), { type: "category", data: B.bandLabels }),
      yAxis: [
        Object.assign(window.axisY("C80 (dB)"), { type: "value", nameGap: 38 }),
        {
          type: "value",
          name: "D50 (%)",
          nameLocation: "middle",
          nameGap: 38,
          nameRotate: -90,
          nameTextStyle: { color: "#66738a", fontSize: 12 },
          axisLine: { show: false },
          axisLabel: { color: "#9aa7b8" },
          splitLine: { show: false },
          min: 0,
          max: 65,
        },
      ],
      series: [
        {
          name: c80Meas,
          type: "line",
          yAxisIndex: 0,
          data: cl.c80Official,
          symbolSize: 7,
          lineStyle: { width: 3, color: "#22d3ee" },
          itemStyle: { color: "#22d3ee" },
        },
        {
          name: c80Sim,
          type: "line",
          yAxisIndex: 0,
          data: cl.c80Sim,
          symbol: "emptyCircle",
          symbolSize: 6,
          lineStyle: { width: 2.2, type: "dashed", color: "#4ade80" },
          itemStyle: { color: "#4ade80" },
        },
        {
          name: d50Meas,
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 14,
          data: cl.d50Official,
          itemStyle: { color: "rgba(167,139,250,0.45)", borderRadius: [3, 3, 0, 0] },
        },
        {
          name: d50Sim,
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 14,
          data: cl.d50Sim,
          itemStyle: { color: "rgba(224,169,74,0.68)", borderRadius: [3, 3, 0, 0] },
        },
      ],
    })
  );

  renderLegendExplain(
    elId,
    isEn
      ? [
          [
            "#22d3ee",
            "solid",
            "C80 Measured / Simulated (left axis, dB)",
            "Musical clarity index: logarithmic ratio of early sound energy (0–80 ms) to late reverberant energy (>80 ms); higher values sound clearer.",
          ],
          [
            "#e0a94a",
            "bar",
            "D50 Measured / Simulated (right axis, %)",
            "Speech definition index: fraction of total sound energy arriving within the first 50 ms, capturing the direct + early reflection balance.",
          ],
        ]
      : [
          [
            "#22d3ee",
            "solid",
            "C80 实测 / 仿真（左轴，dB）",
            "音乐清晰度指标，80 ms 内早期声能与 80 ms 后晚期混响声能的对数比值，越高听感越清晰。",
          ],
          [
            "#e0a94a",
            "bar",
            "D50 实测 / 仿真（右轴，%）",
            "语音明晰度指标，前 50 ms 早期声能占总声能的百分比，反映直达声与早期反射能量比例。",
          ],
        ],
    isEn
  );
}

function renderRoomTable(headId, bodyId, room, isEn) {
  const offName = isEn ? room.officialLabelEn : room.officialLabel;
  const simName = isEn ? room.simLabelEn : room.simLabel;
  const metricCol = isEn ? "Metric" : "指标";
  const meanCol = isEn ? "Mean |Δ|" : "平均 |Δ|";
  const errRowLabel = isEn ? "Relative Error Δ (Sim vs. Measured)" : "相对误差 Δ（仿真 vs 实测）";

  document.getElementById(headId).innerHTML =
    `<tr><th>${metricCol}</th>${B.bandLabels.map((b) => `<th class="num">${b}</th>`).join("")}<th class="num">${meanCol}</th></tr>`;

  const diffs = room.simulated.map((v, i) => relErrPct(v, room.official[i]));
  const rows = [
    `<tr><td><strong>${offName}</strong></td>${room.official
      .map((v) => `<td class="num"><strong>${v.toFixed(3)} s</strong></td>`)
      .join("")}<td class="num faint">—</td></tr>`,
    `<tr><td><strong>${simName}</strong></td>${room.simulated
      .map((v) => `<td class="num">${v.toFixed(3)} s</td>`)
      .join("")}<td class="num ok"><strong>${room.meanErr.toFixed(2)}%</strong></td></tr>`,
    `<tr class="summary-row"><td>${errRowLabel}</td>${diffs
      .map((d) => `<td class="num ${window.fmt.cls(d, 5, 10)}">${fmtSigned(d, 1, "%")}</td>`)
      .join("")}<td class="num ok">${room.meanErr.toFixed(2)}%</td></tr>`,
  ];
  document.getElementById(bodyId).innerHTML = rows.join("");
}

function deltaBandChart(elId, seriesList, yMin, yMax, explainItems, isEn) {
  const names = seriesList.map((s) => (isEn && s.nameEn ? s.nameEn : s.name));
  makeChart(
    elId,
    Object.assign({}, window.chartTheme, {
      grid: { left: 56, right: 20, top: 52, bottom: 40 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "axis",
        valueFormatter: (v) => (v === null || v === undefined ? "—" : `${fmtSigned(v, 1, " dB")}`),
      }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: names,
      }),
      xAxis: Object.assign(window.axisX(""), { type: "category", data: B.bandLabels }),
      yAxis: Object.assign(
        window.axisY(isEn ? "Level Deviation Δ (dB)" : "电平偏差 Δ (dB)"),
        { type: "value", min: yMin, max: yMax }
      ),
      series: seriesList.map((s, idx) => ({
        name: names[idx],
        type: "line",
        data: s.data,
        connectNulls: false,
        symbolSize: 7,
        lineStyle: { width: 2.3, type: s.dashed ? "dashed" : "solid", color: s.color },
        itemStyle: { color: s.color },
        markLine:
          idx === 0
            ? {
                silent: true,
                symbol: "none",
                lineStyle: { color: "rgba(74,222,128,0.45)", type: "dashed", width: 1.2 },
                label: { color: "#4ade80", fontSize: 10, formatter: "{b}" },
                data: [
                  { yAxis: 3, name: "+3 dB" },
                  { yAxis: -3, name: "−3 dB" },
                ],
              }
            : undefined,
      })),
    })
  );
  renderLegendExplain(elId, explainItems, isEn);
}

function renderRs3(isEn) {
  const timeSeriesName = isEn ? "Arrival Time Error Δt (Sim − Meas)" : "到达时刻误差 Δt（仿真 − 实测）";
  const timeGateLabel = isEn ? "−1.0 ms criterion" : "−1.0 ms 判据";

  makeChart(
    "chart-rs3-time",
    Object.assign({}, window.chartTheme, {
      grid: { left: 56, right: 20, top: 44, bottom: 54 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "axis",
        valueFormatter: (v) => `${fmtSigned(v, 2, " ms")}`,
      }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: [timeSeriesName],
      }),
      xAxis: Object.assign(window.axisX(""), {
        type: "category",
        data: B.rs.rs3.paths.map((p) => (isEn ? p.labelEn : p.label)),
        axisLabel: { color: "#9aa7b8", rotate: 18, fontSize: 11 },
      }),
      yAxis: Object.assign(
        window.axisY(isEn ? "Time Deviation Δt (ms)" : "时刻偏差 Δt (ms)"),
        { type: "value", min: -1.4, max: 0.2 }
      ),
      series: [
        {
          name: timeSeriesName,
          type: "bar",
          barMaxWidth: 28,
          data: B.rs.rs3.paths.map((p) => p.dtMs),
          itemStyle: { color: "#4ade80", borderRadius: [0, 0, 4, 4] },
          label: {
            show: true,
            position: "bottom",
            color: "#cbd5e1",
            fontFamily: "ui-monospace, monospace",
            fontSize: 11,
            formatter: (p) => fmtSigned(p.value, 2),
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#fbbf24", type: "dashed" },
            label: { color: "#fbbf24", fontSize: 11, formatter: timeGateLabel },
            data: [{ yAxis: -1.0 }],
          },
        },
      ],
    })
  );

  renderLegendExplain(
    "chart-rs3-time",
    isEn
      ? [
          [
            "#4ade80",
            "bar",
            "Arrival Time Error Δt (Sim − Meas)",
            "Unified Sim − Meas convention matching level deviations: predicted image-source arrival minus measured impulse peak across orders 0–4 (all 7 paths within |Δt| ≤ 1.13 ms).",
          ],
          [
            "#fbbf24",
            "dashed",
            "−1.0 ms Reference Line",
            "Early-reflection arrival timing reference threshold (equivalent to ~34 cm acoustic path length).",
          ],
        ]
      : [
          [
            "#4ade80",
            "bar",
            "到达时刻误差 Δt（仿真 − 实测）",
            "与电平偏差统一采用「仿真 − 实测」符号口径：镜像源法预测到达时刻减实测脉冲峰时刻（0–4 阶 7 条路径全部 |Δt| ≤ 1.13 ms）。",
          ],
          [
            "#fbbf24",
            "dashed",
            "−1.0 ms 判据线",
            "早期反射到达时刻精度参考线（对应声程误差约 34 cm）。",
          ],
        ],
    isEn
  );

  deltaBandChart(
    "chart-rs3-level",
    [
      {
        name: "1–4 阶反射平均绝对误差 |Δ| (dB)",
        nameEn: "Orders 1–4 Reflection Mean |Δ| (dB)",
        data: B.rs.rs3.s2ReflMeanAbs,
        color: "#fbbf24",
      },
      {
        name: "1–4 阶反射带符号均值 Δ (dB)",
        nameEn: "Orders 1–4 Reflection Signed Mean Δ (dB)",
        data: B.rs.rs3.s2ReflSignedMean,
        color: "#38bdf8",
        dashed: true,
      },
    ],
    -5,
    10,
    isEn
      ? [
          [
            "#fbbf24",
            "solid",
            "Orders 1–4 Mean |Δ|",
            "Unbiased mean absolute deviation across the 6 reflection paths (excluding Order 0 direct sound, which is 0.0 dB by definition): 8.12 dB at 125 Hz and 4.45 dB at 2 kHz due to finite-plate Fresnel truncation.",
          ],
          [
            "#38bdf8",
            "dashed",
            "Orders 1–4 Signed Mean Δ",
            "Signed arithmetic average of the 6 reflection paths (note that large opposite-sign errors such as +18.8 dB and −11.8 dB at 125 Hz partially cancel in signed means).",
          ],
          [
            "#4ade80",
            "dashed",
            "±3 dB Tolerance Band",
            "Per-band reflection attenuation reference band.",
          ],
        ]
      : [
          [
            "#fbbf24",
            "solid",
            "1–4 阶反射平均绝对误差 |Δ|",
            "严格排除恒为 0.0 dB 的 0 阶直达声，仅对 6 条反射路径取平均绝对误差（125 Hz 为 8.12 dB、2 kHz 为 4.45 dB，反映有限板低频/高阶 Fresnel 截断偏差）。",
          ],
          [
            "#38bdf8",
            "dashed",
            "1–4 阶反射带符号均值 Δ",
            "6 条反射路径的带符号算术平均（注意 125 Hz 存在 +18.8 与 −11.8 dB 异号抵消，不能替代 |Δ| 评估单路径精度）。",
          ],
          [
            "#4ade80",
            "dashed",
            "±3 dB 判据线",
            "逐频段反射衰减精度参考区间。",
          ],
        ],
    isEn
  );

  document.getElementById("thead-rs3").innerHTML = isEn
    ? `<tr><th>Reflection Order / Path</th><th class="num">Path (m)</th><th class="num">Pred / Meas Time (ms)</th><th class="num">Δt (Sim−Meas)</th>${B.bandLabels
        .map((b) => `<th class="num">${b} Δ(dB)</th>`)
        .join("")}</tr>`
    : `<tr><th>反射阶数 / 路径</th><th class="num">路程 (m)</th><th class="num">预测 / 实测时刻 (ms)</th><th class="num">时刻偏差 (仿−测)</th>${B.bandLabels
        .map((b) => `<th class="num">${b} Δ(dB)</th>`)
        .join("")}</tr>`;

  document.getElementById("tbody-rs3").innerHTML = B.rs.rs3.paths
    .map(
      (p) =>
        `<tr><td><strong>${isEn ? p.labelEn : p.label}</strong></td><td class="num">${p.dist.toFixed(1)}</td><td class="num">${p.tAnalytic.toFixed(
          2
        )} / ${p.tMeas.toFixed(2)}</td><td class="num ok">${fmtSigned(p.dtMs, 2, " ms")}</td>${p.s2
          .map((d) => `<td class="num ${window.fmt.cls(d, 3, 6)}">${fmtSigned(d, 1)}</td>`)
          .join("")}</tr>`
    )
    .join("");
}

function renderRsDiff(utdElId, covElId, rsObj, sceneDescZh, sceneDescEn, isEn) {
  const utdSeriesName = isEn ? "UTD Absolute Level Deviation" : "UTD 绝对电平偏差";
  const covSeriesName = isEn ? "RART Arrival Coverage" : "RART 到达覆盖率";
  const targetSeriesName = isEn ? "80% Target Threshold" : "80% 目标门禁";

  makeChart(
    utdElId,
    Object.assign({}, window.chartTheme, {
      grid: { left: 56, right: 20, top: 44, bottom: 40 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "axis",
        valueFormatter: (v) => fmtSigned(v, 1, " dB"),
      }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: [utdSeriesName],
      }),
      xAxis: Object.assign(window.axisX(""), { type: "category", data: B.bandLabels }),
      yAxis: Object.assign(window.axisY("Δ_abs (dB)"), { type: "value", min: -10, max: 6 }),
      series: [
        {
          name: utdSeriesName,
          type: "bar",
          barMaxWidth: 30,
          data: rsObj.utd.map((v) => ({
            value: v,
            itemStyle: {
              color: Math.abs(v) <= 3 ? "#4ade80" : Math.abs(v) <= 5.5 ? "#fbbf24" : "#f87171",
              borderRadius: v >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
            },
          })),
          label: {
            show: true,
            position: "outside",
            color: "#cbd5e1",
            fontFamily: "ui-monospace, monospace",
            fontSize: 11,
            formatter: (p) => fmtSigned(p.value, 1),
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "rgba(74,222,128,0.45)", type: "dashed" },
            data: [{ yAxis: 3 }, { yAxis: -3 }],
          },
        },
      ],
    })
  );

  renderLegendExplain(
    utdElId,
    isEn
      ? [
          [
            "#4ade80",
            "bar",
            "UTD Absolute Level Deviation (green ≤3 dB / amber ≤5.5 dB / red >5.5 dB)",
            `Per-band absolute diffracted sound pressure error (simulated − measured) for ${sceneDescEn}.`,
          ],
          ["#4ade80", "dashed", "±3 dB Tolerance Band", "Target acceptance band for absolute diffraction level."],
        ]
      : [
          [
            "#4ade80",
            "bar",
            "UTD 绝对电平偏差（绿 ≤3 dB / 黄 ≤5.5 dB / 红 >5.5 dB）",
            `${sceneDescZh}绕射声压的逐频段绝对电平误差（仿真 − 实测）。`,
          ],
          ["#4ade80", "dashed", "±3 dB 判据线", "衍射绝对电平验收目标带。"],
        ],
    isEn
  );

  makeChart(
    covElId,
    Object.assign({}, window.chartTheme, {
      grid: { left: 56, right: 20, top: 44, bottom: 40 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "item",
        formatter: (p) => `${p.marker} ${p.seriesName}: <strong>${p.value}%</strong>`,
      }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: [covSeriesName, targetSeriesName],
      }),
      xAxis: Object.assign(window.axisX(""), {
        type: "category",
        data: isEn
          ? [`RART Sim (${rsObj.coverageStr})`, "Target (80%)"]
          : [`RART 仿真 (${rsObj.coverageStr})`, "验收目标"],
      }),
      yAxis: Object.assign(
        window.axisY(isEn ? "Measured Peak Coverage (%)" : "实测峰覆盖率 (%)"),
        { type: "value", min: 0, max: 100 }
      ),
      series: [
        {
          name: covSeriesName,
          type: "bar",
          stack: "cov",
          barMaxWidth: 52,
          data: [rsObj.coveragePct, null],
          itemStyle: { color: "#38bdf8", borderRadius: [4, 4, 0, 0] },
          label: {
            show: true,
            position: "top",
            color: "#e6ebf2",
            fontFamily: "ui-monospace, monospace",
            formatter: "{c}%",
          },
        },
        {
          name: targetSeriesName,
          type: "bar",
          stack: "cov",
          barMaxWidth: 52,
          data: [null, 80],
          itemStyle: {
            color: "rgba(74,222,128,0.32)",
            borderColor: "#4ade80",
            borderWidth: 1.5,
            borderRadius: [4, 4, 0, 0],
          },
          label: {
            show: true,
            position: "top",
            color: "#4ade80",
            fontFamily: "ui-monospace, monospace",
            formatter: "{c}%",
          },
        },
      ],
    })
  );

  renderLegendExplain(
    covElId,
    isEn
      ? [
          [
            "#38bdf8",
            "bar",
            "RART Arrival Coverage (Time-Window)",
            `Fraction of measured impulse peaks that have at least one simulated arrival inside the time-tolerance window with 1st-order reflection–diffraction coupling enabled (${rsObj.coverageStr} peaks; ${rsObj.simArrivals} total simulated arrivals vs. ${rsObj.measArrivals} measured — non-1:1 window coverage, so a single simulated edge arrival can cover adjacent measured peaks).`,
          ],
          [
            "#4ade80",
            "bar",
            "Target Threshold (80%)",
            "Reference threshold for structural arrival completeness; unmatched peaks stem mainly from higher-order combined diffraction paths.",
          ],
        ]
      : [
          [
            "#38bdf8",
            "bar",
            "RART 到达覆盖率（时间容差窗口径）",
            `默认开启一阶反射+衍射耦合时，实测脉冲峰在时间容差窗内存在至少一条仿真到达的比例（${rsObj.coverageStr} 条峰；仿真总到达 ${rsObj.simArrivals} vs 实测 ${rsObj.measArrivals} 条——非一对一匹配，单条仿真棱衍射到达可落入相邻多个实测峰的时间窗内）。`,
          ],
          [
            "#4ade80",
            "bar",
            "验收目标（80%）",
            "结构到达完整性参考门槛，未覆盖部分主要来自高阶组合绕射路径。",
          ],
        ],
    isEn
  );
}

/* ─────────────────── 4. 全页动态内容统一渲染（支持语言实时切换） ─────────────────── */
function renderAllDynamic() {
  const isEn = currentLang() === "en";

  const BRAS_T20_DESC = isEn
    ? "Published room impulse response measurements from the BRAS dataset (reverberation time T20 fitted over the ISO 3382 −5…−25 dB window)."
    : "BRAS 数据集公布的房间脉冲响应实测值（按 ISO 3382 −5…−25 dB 窗口线性拟合得到的混响时间 T20）。";
  const SRIRACHA_T30_DESC = isEn
    ? "Median across multi-position measured impulse responses from the SRIRACHA dataset (reverberation time T30 fitted over the ISO 3382 −5…−35 dB window)."
    : "SRIRACHA 数据集多测点实测脉冲响应中位数（按 ISO 3382 −5…−35 dB 窗口线性拟合得到的混响时间 T30）。";

  /* 3D HUD & Legend Labels */
  render3DLabels(isEn);

  /* Overview */
  renderOverviewChart(isEn);

  /* CR2 */
  renderRoomRtChart("chart-cr2-rt", B.cr.cr2, BRAS_T20_DESC, isEn);
  renderRoomClarityChart("chart-cr2-clarity", B.cr.cr2.clarity, isEn);
  renderRoomTable("thead-cr2", "tbody-cr2", B.cr.cr2, isEn);

  /* CR3 */
  renderRoomRtChart("chart-cr3-rt", B.cr.cr3, BRAS_T20_DESC, isEn);
  renderRoomClarityChart("chart-cr3-clarity", B.cr.cr3.clarity, isEn);
  renderRoomTable("thead-cr3", "tbody-cr3", B.cr.cr3, isEn);

  /* CR4 */
  renderRoomRtChart("chart-cr4-rt", B.cr.cr4, BRAS_T20_DESC, isEn);
  renderRoomClarityChart("chart-cr4-clarity", B.cr.cr4.clarity, isEn);
  renderRoomTable("thead-cr4", "tbody-cr4", B.cr.cr4, isEn);

  /* RS1 */
  deltaBandChart(
    "chart-rs1",
    B.rs.rs1.series,
    -8,
    11,
    isEn
      ? [
          [
            "#38bdf8",
            "solid",
            "Rigid Plate",
            "Per-band level deviation (simulated − measured) for a hard acoustically reflective plane (error ≤0.5 dB from 1 to 4 kHz).",
          ],
          [
            "#4ade80",
            "solid",
            "Absorber Plate",
            "Reflection level deviation for a porous sound-absorbing panel; all measured bands lie inside the tolerance band.",
          ],
          [
            "#fbbf24",
            "solid",
            "Diffuser Plate",
            "Periodic geometric acoustic diffuser (500 Hz structural resonance scattering is not yet finely modeled in geometric acoustics).",
          ],
          [
            "#4ade80",
            "dashed",
            "±3 dB Tolerance Band",
            "Reference tolerance for free-field reflection/diffraction benchmarks; 125 Hz is excluded due to anechoic windowing limits.",
          ],
        ]
      : [
          ["#38bdf8", "solid", "刚性板（rigid）", "硬质全反射平面的逐频段仿真电平减实测电平偏差（1–4 kHz 误差 ≤0.5 dB）。"],
          ["#4ade80", "solid", "吸声板（absorbing）", "表面敷设多孔吸声材料的反射电平偏差，全频段均在判据内。"],
          ["#fbbf24", "solid", "扩散板（diffuse）", "带周期凹凸结构的声学扩散体（500 Hz 处结构谐振散射，当前几何声学尚未精细建模）。"],
          ["#4ade80", "dashed", "±3 dB 判据线", "自由场反射/衍射基准的参考容差区间；125 Hz 受消声室窗长限制未纳入统计。"],
        ],
    isEn
  );

  /* RS2 */
  deltaBandChart(
    "chart-rs2-spec",
    B.rs.rs2.spec,
    -5,
    5,
    isEn
      ? [
          [
            "#38bdf8",
            "solid",
            "1 m Rigid / Absorber Plate",
            "Level deviation (simulated − measured) within the valid specular reflection zone of a 1 m finite square plate.",
          ],
          [
            "#a78bfa",
            "solid",
            "2 m Rigid / Absorber Plate",
            "Level deviation within the specular zone of a 2 m square plate; all four size/material configurations stay near ±3 dB.",
          ],
          ["#4ade80", "dashed", "±3 dB Tolerance Band", "Reference tolerance range for specular reflection benchmarks."],
        ]
      : [
          ["#38bdf8", "solid", "1m 刚性 / 吸声方板", "边长 1 m 有限方板在镜面反射有效区内的电平偏差（仿真 − 实测）。"],
          ["#a78bfa", "solid", "2m 刚性 / 吸声方板", "边长 2 m 有限方板在镜面反射有效区内的电平偏差，4 组材质尺寸全部落入 ±3 dB 附近。"],
          ["#4ade80", "dashed", "±3 dB 判据线", "镜面反射基准参考容差范围。"],
        ],
    isEn
  );

  deltaBandChart(
    "chart-rs2-diff",
    B.rs.rs2.diffShadow,
    -12,
    24,
    isEn
      ? [
          [
            "#fbbf24",
            "solid",
            "1 m / 2 m Edge Diffraction Zone",
            "Receivers outside the specular boundary dominated by edge diffraction (high-frequency multi-edge coherent summation remains active work).",
          ],
          [
            "#94a3b8",
            "dashed",
            "1 m / 2 m Shadow Zone",
            "Diffracted level deviation behind the occluded back side of the plate (adequate SNR available only at 2–4 kHz).",
          ],
          ["#4ade80", "dashed", "±3 dB Tolerance Band", "Reference tolerance range for free-field diffraction benchmarks."],
        ]
      : [
          ["#fbbf24", "solid", "1m / 2m 边缘衍射区", "接收点位于镜面反射边界之外、由板边衍射主导的测点组（多棱高频相干叠加仍待后续精细化）。"],
          ["#94a3b8", "dashed", "1m / 2m 阴影区", "接收点位于方板背面遮挡阴影区内的绕射电平偏差（仅 2–4 kHz 具备有效信噪比）。"],
          ["#4ade80", "dashed", "±3 dB 判据线", "自由场衍射基准参考容差范围。"],
        ],
    isEn
  );

  /* RS3 */
  renderRs3(isEn);

  /* RS4 */
  deltaBandChart(
    "chart-rs4",
    B.rs.rs4.series,
    -11,
    17,
    isEn
      ? [
          [
            "#38bdf8",
            "solid",
            "On-Center · Specular Zone",
            "Per-band level deviation with the source aimed at the center of the 9-plate array and receivers inside the specular coverage zone.",
          ],
          [
            "#f87171",
            "solid",
            "On-Center · Diffraction Zone",
            "Per-band level deviation for on-center illumination with receivers in the edge diffraction zone (strong low-frequency Fresnel effects on small plates).",
          ],
          [
            "#fbbf24",
            "solid",
            "Off-Center · Diffraction Zone",
            "Asymmetric edge diffraction level deviation under off-axis illumination of the 9-plate array.",
          ],
          ["#4ade80", "dashed", "±3 dB Tolerance Band", "Reference benchmark tolerance band."],
        ]
      : [
          ["#38bdf8", "solid", "正对中心 · 镜面区", "声源正对 9 块板阵列中心且接收点处于有效镜面反射覆盖区内的逐带电平偏差。"],
          ["#f87171", "solid", "正对中心 · 衍射区", "声源正对阵列中心、接收点位于有限板边缘衍射区的逐带电平偏差（低频有限板 Fresnel 效应显著）。"],
          ["#fbbf24", "solid", "偏离中心 · 衍射区", "声源偏轴照射 9 块板阵列时的非对称边缘衍射电平偏差。"],
          ["#4ade80", "dashed", "±3 dB 判据线", "基准参考容差区间。"],
        ],
    isEn
  );

  /* RS5 & RS6 */
  renderRsDiff(
    "chart-rs5-utd",
    "chart-rs5-s8",
    B.rs.rs5,
    "无限楔体单棱 UTD ",
    "single-edge UTD diffraction around an infinite wedge",
    isEn
  );
  renderRsDiff(
    "chart-rs6-utd",
    "chart-rs6-s8",
    B.rs.rs6,
    "有限厚体双棱遮挡 UTD ",
    "double-edge occluded UTD diffraction around a finite thick body",
    isEn
  );

  /* SRIRACHA SR & SRA */
  renderRoomRtChart("chart-sr-rt", B.sriracha.sr, SRIRACHA_T30_DESC, isEn);
  renderRoomTable("thead-sr", "tbody-sr", B.sriracha.sr, isEn);

  renderRoomRtChart("chart-sra-rt", B.sriracha.sra, SRIRACHA_T30_DESC, isEn);
  renderRoomTable("thead-sra", "tbody-sra", B.sriracha.sra, isEn);
}

renderAllDynamic();
window.fitCharts(charts);
window.addEventListener("rart:langchange", renderAllDynamic);
