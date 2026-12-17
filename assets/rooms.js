/* 房间页：两个 3D 模型 + 两张对比图 + 表格（全部从 data/*.js 读） */
import { mountRoom, meshAreas } from "./room3d.js?v=19";

const D = window.SITE_DATA;
const S = window.SCENE;
const C = window.COLORS;
const charts = [];

/* ── 图例（材质配色 + 对象） ── */
function legendHTML(entries, extra = []) {
  const row = (color, label, shape) =>
    `<div class="legend-row"><span class="swatch ${shape || ""}" style="background:${color}"></span>${label}</div>`;
  return entries.map(([mat, label]) => row(C[mat], label)).join("") +
    extra.map(([color, label, shape]) => row(color, label, shape)).join("");
}

/* ── 房间一的 64 麦克风 + 声源面数量说明 ── */
function hudHTML(lines) {
  return lines.map(([k, v]) =>
    `<div class="hud-row"><span class="faint">${k}</span><span class="mono">${v}</span></div>`
  ).join("");
}

/* ─────────────────── 房间一 ─────────────────── */
{
  const room = S.rooms.room1;
  mountRoom("stage1", room);

  const a = meshAreas(room);
  const total = Object.values(a).reduce((sum, v) => sum + v, 0);
  const absorb = (a.absorber || 0) + (a.foam || 0);
  document.getElementById("hud1").innerHTML = hudHTML([
    ["房间壳", a.concrete.toFixed(2) + " m²"],
    ["吸声板", (a.absorber || 0).toFixed(2) + " m²"],
    ["泡棉柱", (a.foam || 0).toFixed(2) + " m²"],
    ["吸声面占比", ((absorb / total) * 100).toFixed(1) + "%"],
  ]);

  document.getElementById("legend1").innerHTML = legendHTML([
    ["concrete", "房间壳（墙 / 地 / 顶）"],
    ["absorber", "吸声板 × 3"],
    ["foam", "角部泡棉柱 × 2"],
  ], [
    [C.source, "声源扫描面（32×32）"],
    [C.receiver, "麦克风阵列（64 只）"],
  ]);
}

/* ─────────────────── 房间二 ─────────────────── */
{
  const room = S.rooms.room2;
  mountRoom("stage2", room);

  const area = room.areas;                 // 官方表面积
  const legendOrder = ["floor", "ceiling", "concrete", "plaster", "windows"];
  const total = Object.values(area).reduce((s, v) => s + v, 0);
  const vol = D.rooms.find((r) => r.id === "room2").volume;
  document.getElementById("hud2").innerHTML = hudHTML([
    ["房间体积", vol + " m³"],
    ["扬声器", room.sources.length + " 只"],
    ["测点", room.receivers.length + " 个"],
    ["材质分区", legendOrder.length + " 种"],
  ]);

  document.getElementById("legend2").innerHTML = legendHTML(
    legendOrder.map((m) => [m, `${window.MAT_LABEL[m]}　${area[m].toFixed(1)} m²（${((area[m] / total) * 100).toFixed(0)}%）`]),
    [
      [C.source, "扬声器 × 2"],
      [C.receiver, "测点 × 5"],
    ]
  );
}

/* ─────────────────── 曲线 ─────────────────── */
/* 每个「房间 × 配置」一张图：实测（粗实线）+ 仿真（细虚线）。
 * 两条线常常几乎重合（房间一 SRA 只差 0.1%），所以**必须靠线宽 + 线型 + 颜色**
 * 三重区分，而不是只靠颜色深浅。 */
const BANDS = D.bands;
const bandsOf = (room) => room.bands || BANDS;
const labelsOf = (room) => bandsOf(room).map((b) => window.fmt.hz(b));

function pairChart(elId, room, cfg) {
  const series = [
    {
      name: room.baselineLabel || "实测",
      type: "line",
      data: cfg.measured,
      symbol: "circle",
      symbolSize: 8,
      lineStyle: { width: 4.5, color: window.COLORS.measured, cap: "round" },
      itemStyle: { color: window.COLORS.measured },
      z: 3,
    },
    {
      name: room.simLabel || "仿真",
      type: "line",
      data: cfg.simulated,
      symbol: "emptyCircle",
      symbolSize: 7,
      lineStyle: {
        width: 1.6, type: "dashed", color: window.COLORS.simulated,
        dashOffset: 2,
      },
      itemStyle: {
        color: "#0b0e13", borderColor: window.COLORS.simulated, borderWidth: 1.6,
      },
      z: 5,          // 细线画在粗线**上面**，才看得见
    },
  ];


  const chart = echarts.init(document.getElementById(elId), null, { renderer: "canvas" });
  chart.setOption(Object.assign({}, window.chartTheme, {
    grid: { left: 60, right: 26, top: 44, bottom: 46 },
    tooltip: Object.assign({}, window.chartTheme.tooltip, {
      trigger: "axis",
      valueFormatter: (v) => Number(v).toFixed(3) + " s",
    }),
    legend: Object.assign({}, window.chartTheme.legend, {
      data: [room.baselineLabel || "实测", room.simLabel || "仿真"], itemWidth: 22, itemGap: 22,
    }),
    xAxis: Object.assign(window.axisX("倍频程"), {
      type: "category", data: labelsOf(room), boundaryGap: false,
    }),
    /* 纵轴是「混响时间」而非「T60」：两个房间的实测窗口不同，
       仿真侧是单指数衰减率；写死 T60 会与实际口径矛盾。 */
    yAxis: Object.assign(window.axisY("混响时间 (s)"), {
      type: "value", scale: true,
      splitNumber: 4,
    }),
    series,
  }));
  charts.push(chart);
}

D.rooms.forEach((room, ri) => {
  room.configs.forEach((cfg, i) => {
    const el = document.getElementById(`chart-room${ri + 1}-${i}`);
    if (el) pairChart(`chart-room${ri + 1}-${i}`, room, cfg);
  });
});

window.fitCharts(charts);

/* ─────────────────── 表格 ─────────────────── */
const bandHead = () => BANDS.map((b) => `<th class="num">${window.fmt.hz(b)}</th>`).join("");

/* 单配置表：**横置**（行为指标、列为频段），比「一频段一行」省一半高度。
 * 口径必须逐字写清：实测窗口各房间不同（房间一 T30、房间二 T20），
 * 仿真列是主极点的单指数衰减率。 */
function pairTable(headId, bodyId, room, cfg) {
  document.getElementById(headId).innerHTML =
    `<tr><th>项目</th>${bandsOf(room).map((b) => `<th class="num">${window.fmt.hz(b)}</th>`).join("")}</tr>`;

  const st = window.pairStats(cfg.measured, cfg.simulated);
  const row = (label, cells, cls) =>
    `<tr><td class="nowrap">${label}</td>${cells}</tr>`;

  const measured = cfg.measured.map((v) => `<td class="num">${v.toFixed(3)}</td>`).join("");
  const sim = cfg.simulated.map((v) => `<td class="num">${v.toFixed(3)}</td>`).join("");
  const dev = cfg.measured.map((m, i) => {
    const d = (cfg.simulated[i] / m - 1) * 100;
    return `<td class="num ${window.fmt.cls(d, 5, 15)}">${window.fmt.pct(d)}</td>`;
  }).join("");

  document.getElementById(bodyId).innerHTML =
    row(room.baselineLabel ? `${room.baselineLabel}（${room.measuredMetric}）`
                           : `实测 ${room.measuredMetric}`, measured) +
    row(`仿真（${room.simMetric}）`, sim) +
    row("偏差", dev) +

    `<tr><td>汇总</td><td class="small" colspan="${bandsOf(room).length}">` +
    `最大偏差 <b class="${window.fmt.cls(st.max, 5, 15)}">${st.max.toFixed(1)}%</b>　·　` +
    `谱形残差 <b class="${window.fmt.cls(st.shape, 5, 15)}">${st.shape.toFixed(1)}%</b></td></tr>`;
}

function materialTable(headId, bodyId, room) {
  document.getElementById(headId).innerHTML =
    `<tr><th>材质</th>${bandHead()}</tr>`;
  document.getElementById(bodyId).innerHTML = room.materials.map((m) =>
    `<tr>
      <td class="nowrap"><span class="swatch" style="background:${C[m.mat] || "#999"}"></span> ${m.name}</td>
      ${m.alpha.map((v) => `<td class="num">${v.toFixed(3)}</td>`).join("")}
    </tr>`
  ).join("");
}

D.rooms.forEach((room, ri) => {
  room.configs.forEach((cfg, i) => {
    pairTable(`thead-room${ri + 1}-${i}`, `tbody-room${ri + 1}-${i}`, room, cfg);
  });
});
["thead-mat1", "tbody-mat1", "thead-mat2", "tbody-mat2"]
  .forEach((id) => { if (!document.getElementById(id)) return; });
materialTable("thead-mat1", "tbody-mat1", D.rooms[0]);
materialTable("thead-mat2", "tbody-mat2", D.rooms[1]);

/* 汇总 */
document.getElementById("tbody-summary").innerHTML = D.rooms.map((room) => {
  const worst = room.configs
    .map((cfg) => window.pairStats(cfg.measured, cfg.simulated))
    .reduce((a, b) => (a.max >= b.max ? a : b));
  return `<tr>
    <td><b>${room.name}</b><br><span class="small faint">${room.dataset}</span></td>
    <td class="num">${room.volume} m³</td>
    <td class="num">${room.configs.length}</td>
    <td class="num ${window.fmt.cls(worst.max, 5, 15)}">${worst.max.toFixed(1)}%</td>
    <td class="num ${window.fmt.cls(worst.shape, 5, 15)}">${worst.shape.toFixed(1)}%</td>
  </tr>`;
}).join("");

/* ─────────────────── 房间三（大礼堂） ─────────────────── */
{
  const room = S.rooms.room3;
  if (room) {
    mountRoom("stage3", room);
    const mats = [...new Set(room.mesh.materials)];
    const r3 = D.rooms.find((r) => r.id === "room3") || {};
    document.getElementById("hud3").innerHTML = hudHTML([
      ["材质", `${mats.length} 种（真实几何）`],
      ["三角 / 顶点", `${room.mesh.faces.length} / ${room.mesh.vertices.length}`],
      ["表面积", `${r3.surface || "—"} m²（官方 5 851.3，+1.8%）`],
      ["采样", "0.15 点/m² · 20 射线"],
    ]);
    // 材质名在去重后的网格里是**裸名**（concrete / seating …）；面积取自站点数据，
    // 不再手抄——手抄过一次，和导出的网格对不上。
    const A3 = r3.areas || {};
    const label = {
      concrete: "混凝土", whitePanels: "白色饰面板", linoleum: "油毡地面",
      brickwall: "砖墙", seating: "座椅", woodPanels: "木饰面",
      parquet: "拼花地板", windows: "窗",
    };
    document.getElementById("legend3").innerHTML = legendHTML(
      mats.slice().sort((a, b) => ((A3[b] || {}).ours || 0) - ((A3[a] || {}).ours || 0))
          .map((m) => [m, `${label[m] || m}　${((A3[m] || {}).ours || 0).toFixed(0)} m²`
                        + `　<span class="faint small">官方 ${((A3[m] || {}).official || 0).toFixed(0)}</span>`])
    );
  }
}

/* ─────────────────── 求解器效率：分阶段 ─────────────────── */
{
  const E = D.efficiency;
  if (E && E.scenes.length) {
    const rows = E.scenes;
    /* ⚠️⚠️ ECharts 的柱形**永远从 0 画起**（value 轴的零点是柱基线）：
       - 放 log 轴 ⇒ 基线被钉在 1（log(0) 无定义），`min:0.1` 无效；
       - 放线性轴 + 值取 log10 ⇒ 基线在 0，也就是 10⁰ = **1 s**，照样错。
       `min`/`axisLine.onZero` 都只动轴线，不动柱基线（踩了两次）。
       解法：把 0.1 s 映射到 0 再取对数 ⇒ `T(v) = log10(v) + 1`，
       基线 0 与轴最小值同为「0.1 s」，柱子就只能向上长。*/
    const L = (v) => Math.log10(v) + 1;      // 0.1 s → 0
    const sec = (v) => Math.pow(10, v - 1);  // 逆变换
    const seriesOf = (key, stage, label, color) => ({
      name: label,
      type: "bar",
      barMaxWidth: 26,
      // 某场景缺一侧数据（如 CR2 没有同网格的 raves 记录）⇒ null，ECharts 不画柱
      data: rows.map((r) => (r[key]
        ? L(stage === "total" ? r[key].art + r[key].poles : r[key][stage])
        : null)),
      itemStyle: { color, borderRadius: [3, 3, 0, 0] },
      label: {
        show: true, position: "top", color: "#c9d3e0", fontSize: 10.5,
        formatter: (p) => {
          const v = sec(p.value);
          return v >= 60 ? (v / 60).toFixed(1) + " min"
               : v >= 100 ? v.toFixed(0) + " s"
               : v >= 10 ? v.toFixed(1) + " s" : v.toFixed(2) + " s";
        },
      },
    });

    const chart = echarts.init(document.getElementById("chart-eff"), null, { renderer: "canvas" });
    chart.setOption(Object.assign({}, window.chartTheme, {
      grid: { left: 70, right: 28, top: 56, bottom: 52 },
      tooltip: Object.assign({}, window.chartTheme.tooltip, {
        trigger: "axis",
        valueFormatter: (v) => {
          const x = sec(v);
          return x >= 60 ? (x / 60).toFixed(2) + " min" : x.toFixed(3) + " s";
        },
      }),
      legend: Object.assign({}, window.chartTheme.legend, {
        data: ["RART · ART", "RART · T60", "raves · ART", "raves · T60"],
        itemGap: 14,
      }),
      xAxis: Object.assign(window.axisX("场景（平面片数）"), {
        // ⚠️ 横轴用简写：全名（"612 patch（CR4，真实几何）"）会互相遮挡，实测只显示得出两项
        type: "category", data: rows.map((r) => r.short || r.label),
      }),
      yAxis: Object.assign(window.axisY("耗时（秒，对数刻度）"), {
        type: "value", min: 0, max: 5.31, interval: 1,
        axisLabel: {
          color: "#9aa7b8",
          showMaxLabel: false,   // 4.31 会让顶端刻度写成 "20000" 的科学计数，直接藏掉
          formatter: (v) => {
            const x = sec(v);
            return x >= 1 ? String(Math.round(x)) : x.toFixed(1);
          },
        },
      }),
      series: [
        seriesOf("rart", "art", "RART · ART", "#2dd4bf"),
        seriesOf("rart", "poles", "RART · T60", "#38bdf8"),
        seriesOf("raves", "art", "raves · ART", "#8b6f9e"),
        seriesOf("raves", "poles", "raves · T60", "#c08bd0"),
      ],
    }));
    charts.push(chart);
    window.fitCharts(charts);

    document.getElementById("eff-caption").textContent = E.note;
    if (E.footnote) {
      const fn = document.createElement("p");
      fn.className = "caption";
      fn.style.margin = "6px 0 0";
      fn.textContent = E.footnote;
      document.getElementById("eff-caption").after(fn);
    }

    /* 表格**转置**：指标为行、场景为列。
       原来「场景为行」时有 10 列，读者要横向扫；转置后每列就能竖着读一个场景的全部数字。*/
    const fmt = (v) => (v >= 60 ? (v / 60).toFixed(1) + " min" : v.toFixed(2) + " s");
    const has = (v) => v !== undefined && v !== null;
    const cols = rows.map((r) => {
      // 端到端必须两段都在；缺一段就留空，否则会把单段当整机
      const ra = (has(r.rart.art) && has(r.rart.poles)) ? r.rart.art + r.rart.poles : null;
      const rv = (r.raves && has(r.raves.art) && has(r.raves.poles))
        ? r.raves.art + r.raves.poles : null;
      return { r, ra, rv };
    });

    document.getElementById("thead-eff").innerHTML =
      `<tr><th>指标</th>${cols.map((c) => `<th class="num nowrap">${c.r.short || c.r.label}</th>`).join("")}</tr>`;

    const line = (title, cell, cls) =>
      `<tr><td class="nowrap">${title}</td>${cols.map((c) => `<td class="num nowrap ${cls || ""}">${cell(c)}</td>`).join("")}</tr>`;

    document.getElementById("tbody-eff").innerHTML =
      line("patch", (c) => c.r.patch) +
      line('采样<span class="faint"> 点/m² · 射线</span>', (c) => c.r.sampling || "—", "faint") +
      line("RART ART", (c) => (has(c.r.rart.art) ? fmt(c.r.rart.art) : "—")) +
      line("raves ART", (c) => (c.r.raves && has(c.r.raves.art) ? fmt(c.r.raves.art) : "—")) +
      line("ART 倍数", (c) => (c.r.raves && has(c.r.raves.art) && has(c.r.rart.art)
            ? (c.r.raves.art / c.r.rart.art).toFixed(1) + "×" : "—"), "ok") +
      line('T60 方法<span class="faint"> RART</span>', (c) => c.r.t60Method || "—", "faint") +
      line("RART T60", (c) => fmt(c.r.rart.poles)) +
      line("raves T60", (c) => (c.r.raves && c.r.raves.poles != null ? fmt(c.r.raves.poles) : "—")) +
      line("端到端 RART", (c) => (c.ra === null ? "—" : fmt(c.ra))) +
      line("端到端 raves", (c) => (c.rv === null ? "—" : fmt(c.rv))) +
      line("端到端倍数", (c) => (c.rv === null || c.ra === null ? "—" : (c.rv / c.ra).toFixed(1) + "×"),
           "ok");

  }
}
