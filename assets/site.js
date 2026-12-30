/* 共享：导航高亮、格式化、材质配色、图表主题 */
(function () {
  "use strict";

  /* ── 用 KaTeX 渲染 \mathbb 标记（品牌名与主标题） ── */
  document.querySelectorAll("[data-tex]").forEach((el) => {
    const tex = el.getAttribute("data-tex");
    if (window.katex) {
      try {
        window.katex.render(tex, el, { throwOnError: false, displayMode: false });
        return;
      } catch (e) { /* 落回纯文本 */ }
    }
    el.textContent = "RART";
  });

  const here = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav-links a").forEach((a) => {
    if (a.getAttribute("href") === here) a.setAttribute("aria-current", "page");
  });

  /* ── 全站中英文切换（持久化到 localStorage，向图表/3D 派发 rart:langchange） ── */
  const LANG_KEY = "rart_site_lang";
  function readSavedLang() {
    try {
      const v = localStorage.getItem(LANG_KEY) || localStorage.getItem("rart_theory_lang");
      if (v === "en" || v === "zh") return v;
    } catch (e) {}
    return document.documentElement.dataset.lang === "en" ? "en" : "zh";
  }

  window.getSiteLang = function () {
    return document.documentElement.dataset.lang === "en" ? "en" : "zh";
  };

  window.setSiteLang = function (lang, emit = true) {
    const chosen = lang === "en" ? "en" : "zh";
    document.documentElement.dataset.lang = chosen;
    document.documentElement.lang = chosen === "en" ? "en" : "zh-CN";
    const tAttr = chosen === "en" ? "data-title-en" : "data-title-zh";
    const newTitle = document.documentElement.getAttribute(tAttr);
    if (newTitle) document.title = newTitle;
    document.querySelectorAll("[data-set-lang]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-set-lang") === chosen ? "true" : "false");
    });
    try {
      localStorage.setItem(LANG_KEY, chosen);
    } catch (e) {}
    if (emit) {
      window.dispatchEvent(new CustomEvent("rart:langchange", { detail: { lang: chosen } }));
    }
  };

  document.querySelectorAll("[data-set-lang]").forEach((btn) => {
    btn.addEventListener("click", () => window.setSiteLang(btn.getAttribute("data-set-lang"), true));
  });
  window.setSiteLang(readSavedLang(), false);

  /* ── 材质 / 对象的统一配色（3D、图表、图例三处共用） ── */
  window.COLORS = {
    /* 房间一 */
    concrete: "#7f8ea3",
    absorber: "#c89b3c",
    foam: "#9b6bd6",
    /* 房间三（大礼堂，8 种材质）。⚠️ 两套键名：老网格是 mat_scene11_xxx，
       现在的网格是裸名。少了裸名会让整栋楼渲染成一个灰度（踩过）。 */
    whitePanels: "#d8d2c4",
    linoleum: "#9aa8a0",
    brickwall: "#a8705a",
    seating: "#b34452",
    woodPanels: "#b08454",
    parquet: "#8d6e52",
    mat_scene11_concrete: "#7f8ea3",
    mat_scene11_whitePanels: "#d8d2c4",
    mat_scene11_linoleum: "#9aa8a0",
    mat_scene11_brickwall: "#a8705a",
    mat_scene11_seating: "#b34452",
    mat_scene11_woodPanels: "#b08454",
    mat_scene11_parquet: "#8d6e52",
    mat_scene11_windows: "#4fc3e8",
    /* 房间二 / CR3 */
    floor: "#8d6e52",
    ceiling: "#b9c2cc",
    plaster: "#d8c9a8",
    structuredPlaster: "#c7a97e",
    stagePanels: "#e6dfd3",
    windows: "#4fc3e8",
    /* RS1–RS6 自由场物理基准 */
    rsPlane: "#64748b",
    rsFloor: "#64748b",
    rsPlate: "#d8c9a8",
    rsArray: "#e0a94a",
    rsBarrier: "#c084fc",
    rsBox: "#b08454",
    /* 声源与测点 */
    source: "#ef4444",
    receiver: "#22d3ee",
    /* 曲线 */
    measured: "#22d3ee",
    simulated: "#e0a94a",
  };

  window.MAT_LABEL = {
    concrete: "混凝土",
    absorber: "吸声板",
    foam: "泡棉",
    floor: "地面",
    ceiling: "天花",
    plaster: "抹灰墙",
    structuredPlaster: "纹理抹灰",
    stagePanels: "舞台悬吊反射板",
    whitePanels: "白色反射板云",
    linoleum: "亚麻地板",
    brickwall: "砖墙",
    seating: "观众席",
    woodPanels: "木饰面",
    parquet: "舞台木地板",
    windows: "窗",
    rsPlane: "反射平面（刚性/吸声/扩散）",
    rsFloor: "硬质地面（MDF / 刚性）",
    rsPlate: "有限反射方板（MDF）",
    rsArray: "9 块悬吊反射板阵列",
    rsBarrier: "薄隔板（无限楔衍射体）",
    rsBox: "有限厚体箱（0.72 m MDF）",
  };

  window.MAT_LABEL_EN = {
    concrete: "Concrete",
    absorber: "Absorber Panels",
    foam: "Corner Foam",
    floor: "Floor",
    ceiling: "Ceiling",
    plaster: "Plaster Wall",
    structuredPlaster: "Structured Plaster",
    stagePanels: "Stage Canopy Panels",
    whitePanels: "Acoustic Cloud Panels",
    linoleum: "Linoleum Floor",
    brickwall: "Brick Wall",
    seating: "Audience Seating",
    woodPanels: "Wood Panels",
    parquet: "Stage Parquet",
    windows: "Windows",
    rsPlane: "Reflecting Plane (Rigid / Absorber / Diffuser)",
    rsFloor: "Rigid Floor Plane",
    rsPlate: "Finite Square Plate (MDF)",
    rsArray: "9-Plate Reflector Array",
    rsBarrier: "Thin Barrier (Wedge Diffractor)",
    rsBox: "Thick Solid Box (0.72 m MDF)",
  };

  /* ── 统计：仿真相对实测 ── */
  window.pairStats = function (measured, simulated) {
    const q = measured.map((m, i) => simulated[i] / m);
    const mean = q.reduce((s, v) => s + v, 0) / q.length;
    const sd = Math.sqrt(q.reduce((s, v) => s + (v - mean) ** 2, 0) / q.length);
    return {
      level: (mean - 1) * 100,
      shape: (sd / mean) * 100,
      max: Math.max(...q.map((v) => Math.abs(v - 1))) * 100,
    };
  };

  window.fmt = {
    s: (v, d = 3) => Number(v).toFixed(d),
    pct: (v, d = 1) => (v >= 0 ? "+" : "") + Number(v).toFixed(d) + "%",
    cls: (v, good, warn) => (Math.abs(v) <= good ? "ok" : Math.abs(v) <= warn ? "warn" : "bad"),
    hz: (b) => (b >= 1000 ? b / 1000 + " kHz" : b + " Hz"),
  };

  /* ── ECharts 深色主题 ── */
  window.chartTheme = {
    backgroundColor: "transparent",
    textStyle: { color: "#9aa7b8" },
    grid: { left: 58, right: 26, top: 46, bottom: 48 },
    tooltip: {
      backgroundColor: "rgba(18,23,34,.96)",
      borderColor: "#232c3b",
      textStyle: { color: "#e6ebf2", fontSize: 13 },
    },
    legend: { textStyle: { color: "#9aa7b8", fontSize: 12.5 }, top: 6, itemGap: 16 },
  };

  const axisX = (name) => ({
    name,
    nameLocation: "middle",
    nameGap: 30,
    nameTextStyle: { color: "#66738a", fontSize: 12 },
    axisLine: { lineStyle: { color: "#232c3b" } },
    axisLabel: { color: "#9aa7b8" },
    splitLine: { show: false },
  });
  const axisY = (name) => ({
    name,
    nameLocation: "middle",
    nameGap: 46,
    nameRotate: 90,
    nameTextStyle: { color: "#66738a", fontSize: 12 },
    axisLine: { show: false },
    axisLabel: { color: "#9aa7b8" },
    splitLine: { lineStyle: { color: "#1b2330" } },
  });
  window.axisX = axisX;
  window.axisY = axisY;

  window.fitCharts = function (charts) {
    const resize = () => charts.forEach((c) => c && c.resize());
    window.addEventListener("resize", resize);
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(resize);
      charts.forEach((c) => c && ro.observe(c.getDom()));
    }
    return resize;
  };
})();
