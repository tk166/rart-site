/* 声学基准测试页：双语图表 + 11 景 3D 几何（5 房 + RS1–RS6）+ CR2–CR4 ISO 3382-1 多指标 + RS1–RS6 响度时间轴 ETC */
import { mountRoom, meshAreas } from "./room3d.js?v=24";

const B = window.BENCHMARKS;
const S = window.SCENE;

for (const el of document.querySelectorAll("[data-rs-time]")) {
  const summary = B.rs[el.dataset.rsTime].summary;
  el.textContent = el.dataset.fields.split(",")
    .map(key => summary[key].toFixed(Number(el.dataset.precision))).join("–");
}
const C = window.COLORS;

const chartMap = new Map();
const charts = [];
const mounted3D = [];

/* Track active interactive tab per widget so language toggles preserve user selection */
const activeIsoTab = { cr2: "c80_db", cr3: "c80_db", cr4: "c80_db" };
const activeEtcTab = { rs1: 0, rs2: 0, rs3: 0, rs4: 0, rs5: 0, rs6: 0 };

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
  ch.setOption(Object.assign({ animationDuration: 320 }, option), true);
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
  const jump = document.querySelector(".room-jump");
  function translateJump() {
    const current = jump.value || location.hash || "#overview";
    jump.replaceChildren(...links.map(a => new Option(
      a.querySelector('[data-lang="' + currentLang() + '"]').textContent, a.hash)));
    jump.value = current === "#retest" ? "#overview" : current;
  }
  translateJump();
  window.addEventListener("rart:langchange", translateJump);
  jump.addEventListener("change", () => { location.hash = jump.value; });
  const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const sections = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);

  const setActive = (id) => {
    jump.value = "#" + id;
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

/* ─────────────────── 2. 挂载 11 景 3D 模型（5 真实房 + RS1–RS6） ─────────────────── */
function register3DScene(stageId, hudId, legendId, sceneKey, extraLegendZh, extraLegendEn) {
  const room = S.rooms[sceneKey];
  if (!room) return;
  try {
    mountRoom(stageId, room);
  } catch (error) {
    console.warn("Room preview unavailable", stageId, error);
    const el = document.getElementById(stageId);
    if (el) el.innerHTML = '<p class="source-note">3D · WebGL unavailable</p>';
  }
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
            ? `${matName(m, true)} — ${area.toFixed(1)} m² (${((area / Math.max(total, 1e-6)) * 100).toFixed(0)}%)`
            : `${matName(m, false)}　${area.toFixed(1)} m²（${((area / Math.max(total, 1e-6)) * 100).toFixed(0)}%）`,
        ]),
        isEn ? extraLegendEn : extraLegendZh
      );
    }
  }
}

for (const key of Object.keys(B.rooms)) {
  const room = S.rooms[key];
  if (!room) continue;
  const ns = room.rig ? room.rig.samples.length : room.sources.length;
  const nr = room.rig ? room.rig.mics.length : room.receivers.length;
  register3DScene("stage-" + key, "hud-" + key, "legend-" + key, key,
    [[C.source, "声源位置 × " + ns, "dot"], [C.receiver, "麦克风位置 × " + nr, "dot"]],
    [[C.source, "Source positions × " + ns, "dot"], [C.receiver, "Microphone positions × " + nr, "dot"]]);
}

const RS_RAY_LEGEND = {
  rs1: [[["#22d3ee", "直达声路径", ""], ["#fbbf24", "一阶镜面反射路径", ""]],
        [["#22d3ee", "Direct path", ""], ["#fbbf24", "1st-order specular path", ""]]],
  rs2: [[["#fbbf24", "镜面反射路径", ""], ["#a78bfa", "板边衍射路径（阴影区）", ""]],
        [["#fbbf24", "Specular reflection path", ""], ["#a78bfa", "Edge diffraction path (shadow)", ""]]],
  rs3: [[["#22d3ee", "0 阶直达", ""], ["#fbbf24", "1 阶反射", ""], ["#4ade80", "2–4 阶平行板往复路径", ""]],
        [["#22d3ee", "Order 0 direct", ""], ["#fbbf24", "Order 1 bounce", ""], ["#4ade80", "Orders 2–4 parallel bounce", ""]]],
  rs4: [[["#22d3ee", "直达声路径", ""], ["#fbbf24", "9 块阵列反射路径", ""]],
        [["#22d3ee", "Direct path", ""], ["#fbbf24", "9-plate canopy reflection", ""]]],
  rs5: [[["#fbbf24", "板顶棱一阶绕射", ""], ["#a78bfa", "地面反射 + 顶棱绕射链", ""]],
        [["#fbbf24", "Top-edge 1st-order diffraction", ""], ["#a78bfa", "Floor-bounce + edge diffraction", ""]]],
  rs6: [[["#fbbf24", "双顶棱二阶 BTM 绕射", ""], ["#a78bfa", "地面反射 + 双顶棱二阶链", ""]],
        [["#fbbf24", "2nd-order BTM double diffraction", ""], ["#a78bfa", "Ground-bounce + double diffraction", ""]]],
};

for (const rk of ["rs1", "rs2", "rs3", "rs4", "rs5", "rs6"]) {
  const room = S.rooms[rk];
  if (!room) continue;
  const ns = (room.sources || []).length;
  const nr = (room.receivers || []).length;
  const [rayZh, rayEn] = RS_RAY_LEGEND[rk];
  register3DScene("stage-" + rk, "hud-" + rk, "legend-" + rk, rk,
    [[C.source, "声源（8020C）× " + ns, "dot"], [C.receiver, "接收点 × " + nr, "dot"], ...rayZh],
    [[C.source, "Source (8020C) × " + ns, "dot"], [C.receiver, "Receivers × " + nr, "dot"], ...rayEn]);
}

/* ─────────────────── 3. 五房 ART T20 + CR2–CR4 ISO 3382-1 多指标/EDC ─────────────────── */
function renderRetest(en) {
  const keys = Array.from(document.querySelectorAll(".scene-section"), el => el.id).filter(k => B.rooms[k]);
  const t = (zh, english) => (en ? english : zh);
  const axes = (x, y) => ({
    ...window.chartTheme,
    tooltip: { ...window.chartTheme.tooltip, trigger: "axis" },
    xAxis: { ...window.axisX(""), type: "category", data: x },
    yAxis: { ...window.axisY(y), type: "value" },
  });
  makeChart("chart-overview", {
    ...axes(keys.map(k => k.toUpperCase()), "MAPE (%)"),
    yAxis: { ...window.axisY("MAPE (%)"), type: "value", min: 0, max: v => Math.max(12, Math.ceil(v.max + 2)) },
    series: [{
      type: "bar",
      markLine: {
        silent: true, symbol: "none", lineStyle: { type: "dashed", width: 2, color: "#fbbf24" },
        label: { position: "insideEndTop", color: "#fbbf24", formatter: t("10% 验收线", "10% acceptance threshold") },
        data: [{ yAxis: 10 }],
      },
      barMaxWidth: 64, itemStyle: { color: "#22d3ee" },
      label: { show: true, position: "top", color: "#cbd5e1", formatter: "{c}%" },
      data: keys.map(k => +B.rooms[k].mape.toFixed(2)),
    }],
  });
  for (const [k, r] of Object.entries(B.rooms)) {
    const labels = B.bandLabels.map((s, i) => (r.error[i] === null ? s + " *" : s));
    const series = [
      [t("实测中位数", "Measured median"), r.t20, "#22d3ee"],
      ["ART", r.sim, "#fbbf24"],
    ];
    makeChart("chart-" + k + "-rt", {
      ...axes(labels, "T20 (s)"),
      series: series.map(([name, data, color]) => ({ type: "line", name, data, color, symbolSize: 7 })),
    });
    document.getElementById("thead-" + k).innerHTML = "<tr><th>T20 (s)</th>" + labels.map(b => '<th class="num">' + b + "</th>").join("") + "</tr>";
    const rows = [...series, [t("相对偏差", "Relative error"), r.error]];
    document.getElementById("tbody-" + k).innerHTML = rows.map(([name, values], i) =>
      "<tr><td>" + name + "</td>" + values.map(v => '<td class="num">' + (v === null ? "—" : i === 2 ? fmtSigned(v, 2, "%") : v.toFixed(4)) + "</td>").join("") + "</tr>"
    ).join("");
    document.getElementById("stats-" + k).textContent =
      "MAPE " + r.mape.toFixed(2) + "% · " + r.count + " RIR · " + r.temperature + " °C · " + r.humidity + "% RH · " +
      r.geometry.area_m2.toFixed(2) + " m² · " + t("边界边 ", "Boundary edges ") + r.geometry.edges_used_once +
      t(" · 多于两面共边 ", " · Edges with >2 faces ") + r.geometry.edges_used_gt2;
    document.getElementById("sampling-" + k).textContent =
      r.points + t(" 点/m²", " points/m²") + " × " + r.rays + t(" 射线/点", " rays/point") +
      t(" · 基准逃逸射线 ", " · Escaped rays ") + r.primaryQC.escaped + "/" + r.primaryQC.total +
      t(" · 镜面缺样回退列 ", " · Specular fallback columns ") + r.primaryQC.specularFallback + "/" + r.primaryQC.paths;
  }
}

const ISO_TABS = [
  { id: "c80_db",   zh: "C80 清晰度",    en: "C80 Clarity",    unit: "dB", jnd: 1.0,  jndZh: "ISO 3382-1 JND = 1.0 dB", jndEn: "ISO 3382-1 JND = 1.0 dB" },
  { id: "d50_pct",  zh: "D50 明晰度",    en: "D50 Definition", unit: "%",  jnd: 5.0,  jndZh: "ISO 3382-1 JND = 5%",     jndEn: "ISO 3382-1 JND = 5%" },
  { id: "edt_s",    zh: "EDT 早期衰变",  en: "EDT Decay",      unit: "s",  jnd: null, jndZh: "ISO 3382-1 JND = 5%",     jndEn: "ISO 3382-1 JND = 5%" },
  { id: "ts_ms",    zh: "Ts 重心时间",   en: "Ts Center Time", unit: "ms", jnd: 10.0, jndZh: "ISO 3382-1 JND = 10 ms",  jndEn: "ISO 3382-1 JND = 10 ms" },
  { id: "t30_s",    zh: "T30 混响",      en: "T30 RT",         unit: "s",  jnd: null, jndZh: "−5 至 −35 dB 外推",       jndEn: "−5 to −35 dB regression" },
  { id: "edc_1000", zh: "EDC 1 kHz",     en: "EDC 1 kHz",      unit: "dB", isEdc: true, band: "1000" },
  { id: "edc_500",  zh: "EDC 500 Hz",    en: "EDC 500 Hz",     unit: "dB", isEdc: true, band: "500" },
];

function renderCrIso(roomKey, isEn) {
  const iso = B.rooms[roomKey] && B.rooms[roomKey].iso3382;
  if (!iso) return;
  const tabHost = document.getElementById(`tabs-${roomKey}-iso`);
  const kpiHost = document.getElementById(`kpi-${roomKey}-iso`);
  const curId = activeIsoTab[roomKey] || "c80_db";

  if (tabHost) {
    tabHost.innerHTML = ISO_TABS.map(tb =>
      `<button type="button" class="chart-tab${tb.id === curId ? " active" : ""}" data-tab="${tb.id}">${isEn ? tb.en : tb.zh}</button>`
    ).join("");
    tabHost.querySelectorAll(".chart-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        activeIsoTab[roomKey] = btn.dataset.tab;
        renderCrIso(roomKey, currentLang() === "en");
      });
    });
  }

  // Summary strip showing mean absolute error for C80 / D50 / Ts / EDT across 6 bands
  if (kpiHost) {
    const maeOf = (k) => {
      const m = iso.measured[k].median;
      const s = iso.simulated_rt[k].median;
      const diffs = m.map((v, i) => (v !== null && s[i] !== null ? Math.abs(s[i] - v) : null)).filter(v => v !== null);
      return diffs.reduce((a, b) => a + b, 0) / Math.max(diffs.length, 1);
    };
    kpiHost.innerHTML = [
      `<span>C80 MAE: <strong>${maeOf("c80_db").toFixed(2)} dB</strong> (JND 1 dB)</span>`,
      `<span>D50 MAE: <strong>${maeOf("d50_pct").toFixed(1)}%</strong> (JND 5%)</span>`,
      `<span>Ts MAE: <strong>${maeOf("ts_ms").toFixed(1)} ms</strong> (JND 10 ms)</span>`,
      `<span>EDT MAE: <strong>${maeOf("edt_s").toFixed(2)} s</strong></span>`,
    ].join("");
  }

  const tab = ISO_TABS.find(x => x.id === curId) || ISO_TABS[0];
  const chartId = `chart-${roomKey}-iso`;

  if (tab.isEdc) {
    const times = iso.edc_times_s;
    const mEdc = iso.edc_measured_db[tab.band];
    const sEdc = iso.edc_simulated_rt_db[tab.band];
    const mName = isEn ? `Measured EDC Median (${tab.band} Hz)` : `实测 Schroeder EDC 中位数 (${tab.band} Hz)`;
    const sName = isEn ? `Simulated RT EDC (${tab.band} Hz)` : `射线直方图仿真 EDC (${tab.band} Hz)`;
    makeChart(chartId, {
      ...window.chartTheme,
      grid: { left: 56, right: 20, top: 44, bottom: 44 },
      tooltip: {
        ...window.chartTheme.tooltip,
        trigger: "axis",
        valueFormatter: v => (v === null || v === undefined ? "—" : `${Number(v).toFixed(1)} dB`),
      },
      legend: { ...window.chartTheme.legend, data: [mName, sName] },
      xAxis: { ...window.axisX(isEn ? "Time after Direct Arrival (s)" : "相对直达声时间 (s)"), type: "category", data: times.map(x => x.toFixed(2)) },
      yAxis: { ...window.axisY(isEn ? "Energy Decay (dB)" : "能量衰减 (dB)"), type: "value", min: -55, max: 2 },
      series: [
        { name: mName, type: "line", data: mEdc, showSymbol: false, lineStyle: { width: 2.4, color: "#22d3ee" }, itemStyle: { color: "#22d3ee" },
          areaStyle: { color: "rgba(34,211,238,0.08)" } },
        { name: sName, type: "line", data: sEdc, showSymbol: false, lineStyle: { width: 2.2, color: "#fbbf24", type: "dashed" }, itemStyle: { color: "#fbbf24" } },
      ],
    });
    renderLegendExplain(chartId, isEn
      ? [
          ["#22d3ee", "solid", mName, `Median Schroeder backward-integrated energy decay curve over all 10 measured dodecahedron RIRs in ${roomKey.toUpperCase()}.`],
          ["#fbbf24", "dashed", sName, "Median Schroeder EDC computed from 1 ms energy histograms (rart-eval sim-rt, 50k rays, random-incidence α, ISO air). Curves are clipped at −55 dB."],
        ]
      : [
          ["#22d3ee", "solid", mName, `${roomKey.toUpperCase()} 全部 10 条实测脉冲响应的 Schroeder 逆向积分能量衰减中位曲线。`],
          ["#fbbf24", "dashed", sName, "由 rart-eval sim-rt（50,000 射线、随机入射吸声、ISO 空气吸收）1 ms 能量直方图积分得到的仿真衰减曲线。两条曲线的显示下限为 −55 dB。"],
        ],
      isEn
    );
    return;
  }

  const mObj = iso.measured[tab.id];
  const sObj = iso.simulated_rt[tab.id];
  const mName = isEn ? "Measured Median (10 RIRs)" : "实测中位数（10 测位）";
  const sName = isEn ? "Simulated RT Median (10 pos)" : "射线直方图仿真中位数（10 测位）";
  const iqrName = isEn ? "Measured IQR (P25–P75)" : "实测空间分布（P25–P75）";
  // Stack the positive IQR width on P25 even when the lower quartile is negative.
  const baseP25 = mObj.p25;
  const spanIqr = mObj.p75.map((v, i) => (v !== null && baseP25[i] !== null ? v - baseP25[i] : null));

  makeChart(chartId, {
    ...window.chartTheme,
    grid: { left: 58, right: 20, top: 46, bottom: 40 },
    tooltip: {
      ...window.chartTheme.tooltip,
      trigger: "axis",
      formatter: (params) => {
        const idx = params[0].dataIndex;
        const head = `<strong>${B.bandLabels[idx]}</strong>`;
        const mVal = mObj.median[idx];
        const sVal = sObj.median[idx];
        const diff = (mVal !== null && sVal !== null) ? sVal - mVal : null;
        return [
          head,
          `${isEn ? "Measured" : "实测"}: <strong>${mVal} ${tab.unit}</strong> (IQR ${mObj.p25[idx]}–${mObj.p75[idx]})`,
          `${isEn ? "Simulated" : "仿真"}: <strong>${sVal} ${tab.unit}</strong> (IQR ${sObj.p25[idx]}–${sObj.p75[idx]})`,
          `Δ (Sim−Meas): <strong>${fmtSigned(diff, tab.unit === "ms" ? 1 : 2, " " + tab.unit)}</strong>`,
        ].join("<br>");
      },
    },
    legend: { ...window.chartTheme.legend, data: [mName, sName, iqrName] },
    xAxis: { ...window.axisX(""), type: "category", data: B.bandLabels },
    yAxis: { ...window.axisY(`${isEn ? tab.en : tab.zh} (${tab.unit})`), type: "value", scale: true },
    series: [
      { name: "_iqr_base", type: "line", stack: "iqr", data: baseP25, symbol: "none", lineStyle: { opacity: 0 }, silent: true, tooltip: { show: false } },
      { name: iqrName, type: "line", stack: "iqr", stackStrategy: "all", data: spanIqr, symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: "rgba(34,211,238,0.16)" }, itemStyle: { color: "rgba(34,211,238,0.45)" } },
      { name: mName, type: "line", data: mObj.median, symbolSize: 8, lineStyle: { width: 2.5, color: "#22d3ee" }, itemStyle: { color: "#22d3ee" } },
      { name: sName, type: "line", data: sObj.median, symbolSize: 8, lineStyle: { width: 2.4, color: "#fbbf24" }, itemStyle: { color: "#fbbf24" } },
    ],
  });
  renderLegendExplain(chartId, isEn
    ? [
        ["#22d3ee", "solid", mName, `Median across all 10 measured source–receiver pairs in ${roomKey.toUpperCase()} (shaded band = P25–P75 spatial interquartile range).`],
        ["#fbbf24", "solid", sName, `Per-position ray-tracing echogram median (50k rays, random-incidence α, ISO 9613-1 air). Reference: ${tab.jndEn}.`],
      ]
    : [
        ["#22d3ee", "solid", mName, `${roomKey.toUpperCase()} 全部 10 对实测源-接收点的逐频带中位数（浅青色阴影为 P25–P75 空间四分位区间）。`],
        ["#fbbf24", "solid", sName, `同 10 组坐标的射线直方图仿真中位数（50k 射线、随机入射 α、ISO 空气吸收）。感知参考：${tab.jndZh}。`],
      ],
    isEn
  );
}

/* ─────────────────── 4. RS1–RS6 响度时间轴（ETC: dB vs ms） ─────────────────── */
function renderRsEtc(rsKey, isEn) {
  const rs = B.rs[rsKey];
  if (!rs || !rs.etc || !rs.etc.length) return;
  const tabHost = document.getElementById(`tabs-${rsKey}-etc`);
  const curIdx = Math.min(activeEtcTab[rsKey] || 0, rs.etc.length - 1);
  if (tabHost) {
    tabHost.innerHTML = rs.etc.map((c, idx) =>
      `<button type="button" class="chart-tab${idx === curIdx ? " active" : ""}" data-idx="${idx}">${isEn ? c.labelEn : c.labelZh}</button>`
    ).join("");
    tabHost.querySelectorAll(".chart-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        activeEtcTab[rsKey] = Number(btn.dataset.idx);
        renderRsEtc(rsKey, currentLang() === "en");
      });
    });
  }

  const c = rs.etc[curIdx];
  const chartId = `chart-${rsKey}-etc`;
  const mName = isEn ? "Measured ETC (SOFA)" : "实测响度包络（BRAS SOFA）";
  const sName = isEn
    ? (rsKey === "rs6" ? "RART Sim · 2nd-Order BTM (G2)" : rsKey === "rs3" ? "RART Sim · Multi-KA 3DGL (G2)" : "RART Simulated ETC")
    : (rsKey === "rs6" ? "RART 仿真 · 二阶 BTM（G2）" : rsKey === "rs3" ? "RART 仿真 · 多阶 KA 3DGL（G2）" : "RART 仿真响度包络");
  const g1Name = isEn
    ? (rsKey === "rs6" ? "Economic profile (G1)" : "RART Economic SEP (G1)")
    : (rsKey === "rs6" ? "经济配置（G1 对照）" : "RART 经济型 SEP（G1）");

  const markLines = (c.markers || []).map(mk => ({
    xAxis: String(c.t_ms.reduce((best, v) => (Math.abs(v - mk.t_ms) < Math.abs(best - mk.t_ms) ? v : best), c.t_ms[0])),
    label: { formatter: isEn ? mk.labelEn : mk.labelZh, color: "#94a3b8", fontSize: 10, position: "insideEndTop" },
  }));

  const series = [
    {
      name: mName, type: "line", data: c.meas_db, showSymbol: false,
      lineStyle: { width: 2.2, color: "#22d3ee" }, itemStyle: { color: "#22d3ee" },
      areaStyle: { color: "rgba(34,211,238,0.10)" },
      markLine: markLines.length ? { silent: true, symbol: "none", lineStyle: { color: "rgba(148,163,184,0.38)", type: "dashed", width: 1 }, data: markLines } : undefined,
    },
    {
      name: sName, type: "line", data: c.sim_db, showSymbol: false,
      lineStyle: { width: 2.2, color: "#fbbf24" }, itemStyle: { color: "#fbbf24" },
    },
  ];
  const legendNames = [mName, sName];
  if (c.sim_g1_db) {
    series.push({
      name: g1Name, type: "line", data: c.sim_g1_db, showSymbol: false,
      lineStyle: { width: 1.5, color: "#94a3b8", type: "dashed" }, itemStyle: { color: "#94a3b8" },
    });
    legendNames.push(g1Name);
  }

  makeChart(chartId, {
    ...window.chartTheme,
    grid: { left: 58, right: 20, top: 44, bottom: 44 },
    tooltip: {
      ...window.chartTheme.tooltip,
      trigger: "axis",
      valueFormatter: v => (v === null || v === undefined ? "—" : `${Number(v).toFixed(1)} dB`),
    },
    legend: { ...window.chartTheme.legend, data: legendNames },
    xAxis: { ...window.axisX(isEn ? "Propagation Time (ms)" : "声波传播时间 (ms)"), type: "category", data: c.t_ms.map(String) },
    yAxis: { ...window.axisY(isEn ? c.unitEn : c.unitZh), type: "value", min: -50, max: 5 },
    series,
  });

  const explain = isEn
    ? [
        ["#22d3ee", "solid", mName, "Octave-band-filtered Hann-RMS loudness envelope of the raw measured BRAS SOFA impulse response."],
        ["#fbbf24", "solid", sName, "RART 6-band simulated IR filtered through the identical octave-band filter bank and RMS window so peak timing and loudness are directly comparable."],
      ]
    : [
        ["#22d3ee", "solid", mName, "原始 BRAS SOFA 实测脉冲响应经倍频程滤波与短窗 Hann-RMS 平滑后的能量时间曲线（ETC）。"],
        ["#fbbf24", "solid", sName, "RART 仿真 6 频带脉冲经完全相同的倍频程滤波器组与平滑窗处理，确保到达时刻与脉冲峰高逐峰可比。"],
      ];
  if (c.sim_g1_db) {
    explain.push(isEn
      ? ["#94a3b8", "dashed", g1Name, rsKey === "rs6" ? "G1 disables both double-edge and lit-side diffraction and uses five samples per band." : "Unified universal-economic profile (SEP + complex6, " + B.rs.rs3.summary.sim_ms_g1.toFixed(1) + " ms/pos)."]
      : ["#94a3b8", "dashed", g1Name, rsKey === "rs6" ? "G1 同时关闭双棱绕射和受照侧绕射，每带采用 5 个子频点。" : "通用经济型参数组（SEP + complex6，仅 " + B.rs.rs3.summary.sim_ms_g1.toFixed(1) + " ms/pos）。"]
    );
  }
  renderLegendExplain(chartId, explain, isEn);
}

/* ─────────────────── 5. RS1–RS6 逐频带偏差与达标率图表 ─────────────────── */
function deltaBandChart(elId, seriesList, yMin, yMax, explainItems, isEn) {
  const names = seriesList.map((s) => (isEn && s.nameEn ? s.nameEn : s.name));
  makeChart(
    elId,
    Object.assign({}, window.chartTheme, {
      grid: { left: 56, right: 20, top: 52, bottom: 40 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "axis",
        valueFormatter: (v) => (v === null || v === undefined ? "—" : `${fmtSigned(v, 2, " dB")}`),
      }),
      legend: Object.assign({}, window.chartTheme.legend, { data: names }),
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
                data: [{ yAxis: 3, name: "+3 dB" }, { yAxis: -3, name: "−3 dB" }],
              }
            : undefined,
      })),
    })
  );
  renderLegendExplain(elId, explainItems, isEn);
}

function renderRs3(isEn) {
  const timeSeriesName = isEn ? "Arrival Time Error Δt (Sim − Meas)" : "到达时刻误差 Δt（仿真 − 实测）";
  const timeGateLabel = isEn ? "±1.0 ms criterion" : "±1.0 ms 判据";

  makeChart("chart-rs3-time", {
    ...window.chartTheme,
    grid: { left: 56, right: 20, top: 44, bottom: 54 },
    tooltip: { ...window.chartTheme.tooltip, trigger: "axis", valueFormatter: (v) => `${fmtSigned(v, 2, " ms")}` },
    legend: { ...window.chartTheme.legend, data: [timeSeriesName] },
    xAxis: {
      ...window.axisX(""), type: "category",
      data: B.rs.rs3.paths.map((p) => (isEn ? p.labelEn : p.label)),
      axisLabel: { color: "#9aa7b8", rotate: 18, fontSize: 11 },
    },
    yAxis: { ...window.axisY(isEn ? "Time Deviation Δt (ms)" : "时刻偏差 Δt (ms)"), type: "value", min: -1.5, max: 1.5 },
    series: [{
      name: timeSeriesName, type: "bar", barMaxWidth: 28,
      data: B.rs.rs3.paths.map((p) => p.dtMs),
      itemStyle: { color: "#4ade80", borderRadius: [4, 4, 4, 4] },
      label: { show: true, position: "top", color: "#cbd5e1", fontFamily: "ui-monospace, monospace", fontSize: 11, formatter: (p) => fmtSigned(p.value, 2) },
      markLine: {
        silent: true, symbol: "none", lineStyle: { color: "#fbbf24", type: "dashed" },
        label: { color: "#fbbf24", fontSize: 11, formatter: timeGateLabel },
        data: [{ yAxis: 1.0 }, { yAxis: -1.0 }],
      },
    }],
  });
  renderLegendExplain("chart-rs3-time", isEn
    ? [["#4ade80", "bar", timeSeriesName, "Inner-face path length divided by 341.63 m/s minus measured onset (25% of the smoothed peak). Maximum absolute error 0.863 ms."]]
    : [["#4ade80", "bar", timeSeriesName, "按板内表面路径长度与声速 341.63 m/s 计算到达时刻，减去实测包络达到峰值 25% 的时刻。最大绝对误差 0.863 ms。"]],
    isEn
  );

  deltaBandChart(
    "chart-rs3-level",
    [
      { name: "特化最优 3DGL+c19 平均 |Δ| (1.59 dB)", nameEn: "Best 3DGL+c19 Mean |Δ| (1.59 dB)", data: B.rs.rs3.s2ReflMeanAbs, color: "#4ade80" },
      { name: "通用经济型 SEP+c6 平均 |Δ| (1.93 dB)", nameEn: "Economic SEP+c6 Mean |Δ| (1.93 dB)", data: B.rs.rs3.s2ReflMeanAbsG1, color: "#fbbf24" },
      { name: "3DGL+c19 带符号均值 Δ (dB)", nameEn: "3DGL+c19 Signed Mean Δ (dB)", data: B.rs.rs3.s2ReflSignedMean, color: "#38bdf8", dashed: true },
    ],
    -5, 6,
    isEn
      ? [
          ["#4ade80", "solid", "Best 3DGL + complex19 Mean |Δ|", "Exact 3D Gauss-Legendre cascaded Kirchhoff integral with 19-band complex directivity (27/30 = 90.0% within ±3 dB)."],
          ["#fbbf24", "solid", "Economic SEP + complex6 Mean |Δ|", "Separable 1D×1D Fresnel fast path with 6-band complex directivity (24/30 = 80.0% pass, only " + B.rs.rs3.summary.sim_ms_g1.toFixed(1) + " ms/pos)."],
          ["#38bdf8", "dashed", "Signed Mean Δ", "Near-zero systematic bias across 250 Hz–4 kHz (+0.62 dB overall)."],
        ]
      : [
          ["#4ade80", "solid", "特化最优 3DGL + complex19 平均 |Δ|", "三维 Gauss-Legendre 级联 Kirchhoff 积分 + 19 频段复指向性（250–4k 达标 27/30 = 90.0%，MAE 1.59 dB）。"],
          ["#fbbf24", "solid", "通用经济型 SEP + complex6 平均 |Δ|", "1D×1D 可分离 Fresnel 快速通路 + 6 带复指向性（24/30 = 80.0%，单测位仅 " + B.rs.rs3.summary.sim_ms_g1.toFixed(1) + " ms）。"],
          ["#38bdf8", "dashed", "带符号均值 Δ", "250 Hz–4 kHz 整体系统偏置仅 +0.62 dB，高阶频带趋势与实测高度吻合。"],
        ],
    isEn
  );

  document.getElementById("thead-rs3").innerHTML = isEn
    ? `<tr><th>Reflection Order / Path</th><th class="num">Path (m)</th><th class="num">Pred / Meas (ms)</th><th class="num">Δt</th>${B.bandLabels.map((b) => `<th class="num">${b} Δ(dB)</th>`).join("")}</tr>`
    : `<tr><th>反射阶数 / 路径</th><th class="num">路程 (m)</th><th class="num">预测 / 实测 (ms)</th><th class="num">Δt</th>${B.bandLabels.map((b) => `<th class="num">${b} Δ(dB)</th>`).join("")}</tr>`;

  document.getElementById("tbody-rs3").innerHTML = B.rs.rs3.paths
    .map((p) => `<tr><td><strong>${isEn ? p.labelEn : p.label}</strong></td><td class="num">${p.dist.toFixed(1)}</td><td class="num">${p.tAnalytic.toFixed(2)} / ${p.tMeas.toFixed(2)}</td><td class="num ok">${fmtSigned(p.dtMs, 2, " ms")}</td>${p.s2.map((d) => `<td class="num ${window.fmt.cls(d, 3, 6)}">${fmtSigned(d, 2)}</td>`).join("")}</tr>`)
    .join("");
}

function renderRsDiff(utdElId, passElId, rsObj, descZh, descEn, isEn) {
  const utdName = isEn ? "Signed Mean Δ_abs (Sim − Meas)" : "逐带均值偏差 Δ_abs（仿真 − 实测）";
  const absName = isEn ? "Mean |Δ_abs| (MAE)" : "逐带平均绝对误差 |Δ|";
  const passName = isEn ? "±3 dB Pass Rate (%)" : "±3 dB 达标率 (%)";

  makeChart(utdElId, {
    ...window.chartTheme,
    grid: { left: 56, right: 20, top: 44, bottom: 40 },
    tooltip: { ...window.chartTheme.tooltip, trigger: "axis", valueFormatter: (v) => fmtSigned(v, 2, " dB") },
    legend: { ...window.chartTheme.legend, data: [utdName, absName] },
    xAxis: { ...window.axisX(""), type: "category", data: B.bandLabels },
    yAxis: { ...window.axisY("Δ_abs (dB)"), type: "value", min: -5, max: 5 },
    series: [
      {
        name: utdName, type: "bar", barMaxWidth: 26,
        data: rsObj.utd.map((v) => ({
          value: v,
          itemStyle: { color: Math.abs(v) <= 2 ? "#4ade80" : Math.abs(v) <= 3 ? "#38bdf8" : "#fbbf24", borderRadius: v >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4] },
        })),
        label: { show: true, position: "outside", color: "#cbd5e1", fontFamily: "ui-monospace, monospace", fontSize: 11, formatter: (p) => fmtSigned(p.value, 2) },
        markLine: { silent: true, symbol: "none", lineStyle: { color: "rgba(74,222,128,0.45)", type: "dashed" }, data: [{ yAxis: 3 }, { yAxis: -3 }] },
      },
      {
        name: absName, type: "line", data: rsObj.utdAbs, symbolSize: 7,
        lineStyle: { width: 2.2, color: "#fbbf24" }, itemStyle: { color: "#fbbf24" },
      },
    ],
  });
  renderLegendExplain(utdElId, isEn
    ? [
        ["#4ade80", "bar", utdName, `Signed mean absolute-level deviation across all positions for ${descEn}.`],
        ["#fbbf24", "solid", absName, "Mean absolute error |Δ| per octave band (all 6 bands well below 3 dB)."],
      ]
    : [
        ["#4ade80", "bar", utdName, `${descZh}全测位逐频段带符号平均偏差（仿真 − 实测）。`],
        ["#fbbf24", "solid", absName, "逐频段平均绝对误差 |Δ|（125 Hz–4 kHz 全 6 频带均远低于 ±3 dB 验收线）。"],
      ],
    isEn
  );

  makeChart(passElId, {
    ...window.chartTheme,
    grid: { left: 56, right: 20, top: 44, bottom: 40 },
    tooltip: { ...window.chartTheme.tooltip, trigger: "axis", valueFormatter: (v) => `${Number(v).toFixed(1)}%` },
    legend: { ...window.chartTheme.legend, data: [passName] },
    xAxis: { ...window.axisX(""), type: "category", data: B.bandLabels },
    yAxis: { ...window.axisY(passName), type: "value", min: 0, max: 105 },
    series: [{
      name: passName, type: "bar", barMaxWidth: 32,
      data: rsObj.passByBand.map(v => ({
        value: v,
        itemStyle: { color: v >= 90 ? "#4ade80" : v >= 80 ? "#38bdf8" : "#fbbf24", borderRadius: [4, 4, 0, 0] },
      })),
      label: { show: true, position: "top", color: "#e6ebf2", fontFamily: "ui-monospace, monospace", fontSize: 11, formatter: "{c}%" },
      markLine: {
        silent: true, symbol: "none", lineStyle: { color: "#fbbf24", type: "dashed", width: 1.5 },
        label: { color: "#fbbf24", formatter: isEn ? "80% target" : "80% 目标线" },
        data: [{ yAxis: 80 }],
      },
    }],
  });
  renderLegendExplain(passElId, isEn
    ? [["#4ade80", "bar", passName, `Percentage of source–receiver pairs within ±3 dB at each octave band (${rsObj.summary.pass3_str || rsObj.summary.g2_pass3_str} overall).`]]
    : [["#4ade80", "bar", passName, `各倍频程满足 |Δ| ≤ 3 dB 的测位比例（总计 ${rsObj.summary.pass3_str || rsObj.summary.g2_pass3_str} 达标）。`]],
    isEn
  );
}

/* ─────────────────── 6. 全页动态内容统一渲染（支持语言实时切换） ─────────────────── */
function renderAllDynamic() {
  const isEn = currentLang() === "en";

  render3DLabels(isEn);
  renderRetest(isEn);

  /* CR2 / CR3 / CR4 ISO 3382-1 multi-metric & EDC */
  for (const rk of ["cr2", "cr3", "cr4"]) renderCrIso(rk, isEn);

  /* RS1–RS6 ETC Loudness Timelines */
  for (const rk of ["rs1", "rs2", "rs3", "rs4", "rs5", "rs6"]) renderRsEtc(rk, isEn);

  /* RS1 */
  deltaBandChart("chart-rs1", B.rs.rs1.series, -5, 6,
    isEn
      ? [
          ["#38bdf8", "solid", "Rigid Plate (MAE 0.74 dB)", "100% pass (50/50 cells within ±3 dB) with official BRAS 8020C directivity & ISO air."],
          ["#4ade80", "solid", "Absorber Plate (MAE 0.85 dB)", "97.8% pass (44/45 cells) with angle-dependent porous absorption."],
          ["#fbbf24", "solid", "Diffuser Plate (MAE 1.61 dB)", "78.0% pass (39/50 cells); periodic geometric scattering resonance at 500 Hz remains slight."],
        ]
      : [
          ["#38bdf8", "solid", "刚性板（MAE 0.74 dB）", "50/50 格 100% 满足 ±3 dB，采用官方 8020C 实测指向性与 ISO 空气吸收。"],
          ["#4ade80", "solid", "吸声板（MAE 0.85 dB）", "44/45 格（97.8%）达标，逐角度局部反应吸声精准还原。"],
          ["#fbbf24", "solid", "扩散板（MAE 1.61 dB）", "39/50 格（78.0%）达标，整体误差已压至 1.61 dB。"],
        ],
    isEn
  );

  /* RS2 */
  deltaBandChart("chart-rs2-spec", B.rs.rs2.spec, -6, 6,
    isEn
      ? [
          ["#38bdf8", "solid", "1 m / 2 m Finite Plates (KA)", "Specular-zone level deviation across 1 m & 2 m rigid/absorbing plates using finite-plate Kirchhoff integration."],
          ["#4ade80", "dashed", "±3 dB Tolerance Band", "Reference acceptance band."],
        ]
      : [
          ["#38bdf8", "solid", "1 m / 2 m 有限方板（KA）", "基于有限板 Kirchhoff 面积分的镜面反射区逐频带电平偏差。"],
          ["#4ade80", "dashed", "±3 dB 判据线", "自由场反射基准参考容差区间。"],
        ],
    isEn
  );

  deltaBandChart("chart-rs2-diff", B.rs.rs2.diffShadow, -10, 6,
    isEn
      ? [
          ["#fbbf24", "solid", "1 m / 2 m Boundary Zone (KA)", "Mean MAE 2.12 dB with 80/80 coverage, 58/80 within ±3 dB."],
          ["#94a3b8", "dashed", "1 m / 2 m Shadow Zone (UTD)", "UTD MAE 7.06 dB over 30 valid cells. Ten cells have no separate pulse in the scoring window."],
        ]
      : [
          ["#fbbf24", "solid", "1 m / 2 m 边缘衍射区（KA）", "均值 MAE 2.12 dB、覆盖 80/80，58/80 在 ±3 dB 内。"],
          ["#94a3b8", "dashed", "1 m / 2 m 背面阴影区（UTD）", "UTD 在 30 个有效格的 MAE 为 7.06 dB，另有 10 格缺测。"],
        ],
    isEn
  );

  /* RS3 */
  renderRs3(isEn);

  /* RS4 */
  deltaBandChart("chart-rs4", B.rs.rs4.series, -5, 5,
    isEn
      ? [
          ["#38bdf8", "solid", "On-Center (MAE 1.40 dB)", "Signed mean deviation for on-center illumination of the 9-plate array."],
          ["#fbbf24", "solid", "Off-Center (MAE 1.43 dB)", "Signed mean deviation for off-center gap illumination — matches on-center accuracy!"],
          ["#4ade80", "dashed", "Clean 76-Cell Mean |Δ| (1.24 dB)", "Unbiased per-band MAE across all 76 high-SNR cells (70/76 = 92.1% pass)."],
        ]
      : [
          ["#38bdf8", "solid", "正对中心（MAE 1.40 dB）", "声源正对 9 块板阵列中心时的逐带均值偏差。"],
          ["#fbbf24", "solid", "偏离中心（MAE 1.43 dB）", "声源偏轴照射（镜面点落入板缝）的逐带均值偏差，与正对中心同等精准。"],
          ["#4ade80", "dashed", "高信噪比 76 格均 |Δ|（1.24 dB）", "高信噪比 76 格平均绝对误差（70/76 = 92.1% 满足 ±3 dB）。"],
        ],
    isEn
  );

  /* RS5 & RS6 */
  renderRsDiff("chart-rs5-utd", "chart-rs5-s8", B.rs.rs5, "薄隔板统一可见性 UTD + 频带相干窗", "thin-barrier unified UTD + band-adaptive coherent synthesis", isEn);
  renderRsDiff("chart-rs6-utd", "chart-rs6-s8", B.rs.rs6, "0.72 m 厚箱体 2D 对称 BTM 二阶衍射", "0.72 m thick-box symmetric 2D BTM double diffraction", isEn);
}

renderAllDynamic();
window.fitCharts(charts);
window.addEventListener("rart:langchange", renderAllDynamic);
