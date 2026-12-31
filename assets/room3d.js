/* 房间三维模型：外壳 + 材质分色 + 声源 + 麦克风阵列
 *
 * 几何来自 data/scene.js（由 tools/export_data.py 从烘焙管线实际使用的 OBJ 导出，
 * 房间一的麦克风/声源坐标来自数据集 h5 的实测值）。
 * 坐标是 z 向上，与烘焙管线一致。
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js?v=2";

const C = window.COLORS;

/* 房间一的测量装置：麦克风阵列平面高度（论文未给，取 1.0 m 并标注） */
const RIG_MIC_Z = 1.0;

function areaOf(V, f) {
  const a = new THREE.Vector3(...V[f[0]]);
  const b = new THREE.Vector3(...V[f[1]]);
  const c = new THREE.Vector3(...V[f[2]]);
  return 0.5 * new THREE.Vector3().subVectors(b, a)
    .cross(new THREE.Vector3().subVectors(c, a)).length();
}

/* 材质外观。
 * 墙类必须半透明（否则看不到室内），但**透明度要够低才分得出颜色**：
 * 混凝土与抹灰是两种材质，若都做成 0.16 就看不出区别了。 */
const WALL_OPACITY = { concrete: 0.26, plaster: 0.34, structuredPlaster: 0.18, ceiling: 0.16, rsPlane: 0.42, rsFloor: 0.38 };

function materialFor(mat, opts) {
  const color = new THREE.Color(C[mat] || "#999999");
  /* ⚠️ 只让 concrete/plaster/ceiling 半透明（原设定）。把砖墙/白色饰面板也做成半透明
     会让整个大厅只剩线框——实测过，看起来像"几何丢了"。 */
  const isWall = mat in WALL_OPACITY;
  const wallOpacity = WALL_OPACITY[mat];

  if (mat === "windows") {
    return new THREE.MeshStandardMaterial({
      color, transparent: true, opacity: 0.55, side: THREE.DoubleSide,
      metalness: 0.35, roughness: 0.12, emissive: color.clone().multiplyScalar(0.22),
      depthWrite: false,
    });
  }
  return new THREE.MeshStandardMaterial({
    color,
    /* 房间三的体素壳有 13040 个面，DoubleSide + 半透明会叠成实心块。
       它的法向朝内 ⇒ 用 FrontSide 时外侧被剔除，能直接看进室内。 */
    side: THREE.DoubleSide,
    clippingPlanes: opts && opts.clipPlane ? [opts.clipPlane] : null,
    transparent: isWall,
    /* 剖切时把墙画成不透明，剖面才清晰；否则仍用半透明看穿。 */
    opacity: isWall ? (opts && opts.cutaway ? 1 : wallOpacity) : 1,
    metalness: 0,
    roughness: 0.85,
    depthWrite: !isWall,
    emissive: color.clone().multiplyScalar(isWall ? 0.05 : 0.08),
  });
}

/* 共面重叠时的绘制优先级：靠前的材质胜出（座位读起来比地面更有信息量）。 */
/* ⚠️ 去重后的网格用的是**裸材质名**（`seating`），带前缀的旧名字会让这里整体失配
   ⇒ 所有面都落到同一个 polygonOffset 层级（共面处又开始闪烁）。两套都留着。 */
const LAYER_PRIORITY = [
  "seating", "windows", "woodPanels", "parquet",
  "whitePanels", "brickwall", "concrete", "linoleum",
].flatMap((m) => [m, "mat_scene11_" + m]);

/* ── 建网格：按材质拆成独立 mesh ──
 *
 * `glassbox` 模式（大礼堂用）：把「顶面 + 侧面」单独挑出来，画成
 * **半透明面 + 折线框**，地面/座椅/舞台等内部构件保持实体。
 * 这样不剖切也能看到室内布局。
 */
function buildMesh(room, cut) {
  const glass = room.renderMode === "glassbox";
  const V = room.mesh.vertices;
  const group = new THREE.Group();
  const mats = [...new Set(room.mesh.materials)];
  const H = room.dims ? room.dims.H : 1;

  /* 判断一个三角属于「外壳」（顶面、侧面，或 CR3 顶棚纹理抹灰/天花）还是「内部构件」。 */
  const isShell = (f, mat) => {
    if (mat === "ceiling" || mat === "structuredPlaster") return true;
    const a = new THREE.Vector3(...V[f[0]]);
    const b = new THREE.Vector3(...V[f[1]]);
    const c = new THREE.Vector3(...V[f[2]]);
    const n = new THREE.Vector3().subVectors(b, a)
      .cross(new THREE.Vector3().subVectors(c, a));
    if (n.length() < 1e-12) return false;
    n.normalize();
    const cz = (a.z + b.z + c.z) / 3;
    return Math.abs(n.z) < 0.45 || cz > H * 0.72;   // 竖直面，或高处平面
  };

  const passes = glass ? [false, true] : [false];    // false=内部构件，true=外壳
  const cav = room.cavityKeep;                        // A2 的自动化判定（1=属于腔体）

  for (const mat of mats) {
    for (const shellPass of passes) {
      const pos = [];
      room.mesh.faces.forEach((f, i) => {
        if (room.mesh.materials[i] !== mat) return;
        // 被腔体提取判定为「不属于大厅」的面，不进正常外观
        if (cav && !cav[i]) return;
        if (glass && isShell(f, mat) !== shellPass) return;
        if (cut) {
          const cy = (V[f[0]][1] + V[f[1]][1] + V[f[2]][1]) / 3;
          if (cy < cut.atY) return;
        }
        f.forEach((k) => pos.push(...V[k]));
      });
      if (!pos.length) continue;

      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const col = new THREE.Color(C[mat] || "#9aa7b8");

      if (glass && shellPass) {
        /* 外壳：几乎透明的面 + 只保留折边的框线 */
        group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({
          color: col, transparent: true, opacity: 0.16, depthWrite: false,
          side: THREE.DoubleSide, metalness: 0, roughness: 0.9,
        })));
        group.add(new THREE.LineSegments(
          new THREE.EdgesGeometry(g, 25),
          new THREE.LineBasicMaterial({
            color: col.clone().multiplyScalar(1.3),
            transparent: true, opacity: 0.6,
          })
        ));
        continue;
      }

      const material = materialFor(mat, { cutaway: !!cut, glass: glass && shellPass });
      /* 源模型里有共面重叠（seating 与 linoleum 在同一平面，占 746.5 m² / 10%），
         两块面同向朝上 ⇒ 深度测试来回选 ⇒ 红绿闪烁。
         给每个材质一个确定的绘制优先级（polygonOffsetUnits 随优先级递减），
         同一平面就只会有一个稳定胜出。 */
      /* ⚠️ polygonOffsetUnits 越负 = 越靠近相机 = 赢深度测试。
         所以「优先级越高」要给「越负」的值：idx 0 得 -(N) 最负，最后一名得 -1。
         （第一版写成 -idx，方向反了，结果地面压过了座位。） */
      const n = LAYER_PRIORITY.length;
      const idx = LAYER_PRIORITY.indexOf(mat);
      material.polygonOffset = true;
      material.polygonOffsetFactor = 0;
      material.polygonOffsetUnits = idx < 0 ? -1 : -(n - idx);
      const mesh = new THREE.Mesh(g, material);
      mesh.userData.mat = mat;
      group.add(mesh);

      /* 非 glassbox 时，半透明的墙与自由场测试板/障板加边线，轮廓一目了然 */
      const wallLike = ["concrete", "plaster", "ceiling", "rsPlane", "rsFloor", "rsPlate", "rsArray", "rsBarrier", "rsBox"].includes(mat);
      if (!glass && !cut && wallLike) {
        const isRsSolid = ["rsPlate", "rsArray", "rsBarrier", "rsBox"].includes(mat);
        group.add(new THREE.LineSegments(
          new THREE.EdgesGeometry(g, 20),
          new THREE.LineBasicMaterial({
            color: isRsSolid ? 0xf8fafc : col.clone().multiplyScalar(0.9),
            transparent: true,
            opacity: isRsSolid ? 0.65 : 0.5,
          })
        ));
      }
    }
  }
  /* 被剔除的面：红色半透明 + 线框。只为人工复核自动化的判定。 */
  if (room.cavityKeep) {
    const pos = [];
    room.mesh.faces.forEach((f, i) => {
      if (room.cavityKeep[i]) return;
      f.forEach((k) => pos.push(...V[k]));
    });
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({
        color: 0xef4444, transparent: true, opacity: 0.35,
        side: THREE.DoubleSide, depthWrite: false,
        emissive: new THREE.Color(0xef4444).multiplyScalar(0.35),
      })));
      group.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(g, 25),
        new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.75 })
      ));
    }
  }

  return group;
}

/* ── 扬声器：球 + 朝向短线 ── */
function speakerMarker(color = C.source) {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 20, 14),
    new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.85, roughness: 0.4,
    })
  );
  g.add(ball);
  g.add(new THREE.Mesh(
    new THREE.RingGeometry(0.115, 0.145, 24),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  ));
  return g;
}

/* ── 麦克风：小球 ── */
function micMarker(color = C.receiver, r = 0.032) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(r, 12, 8),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.5 })
  );
}

/* ── 房间一的测量装置：64 麦克风阵列 + D 组声源扫描面 ── */
function buildRig(rig) {
  const group = new THREE.Group();
  const dz = RIG_MIC_Z;

  /* 麦克风阵列：点 + 外圈，外圈让"这是一个平面阵列"一眼可读 */
  const rMax = Math.max(...rig.mics.map(([x, y]) => Math.hypot(x, y)));
  rig.mics.forEach(([x, y, z]) => {
    const m = micMarker(C.receiver, 0.042);
    m.position.set(x, y, z + dz);
    group.add(m);
  });
  const ringPts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (2 * Math.PI * i) / 64;
    ringPts.push(new THREE.Vector3(rMax * Math.cos(a), rMax * Math.sin(a), dz));
  }
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({ color: C.receiver, transparent: true, opacity: 0.5 })
  ));

  /* 声源扫描面：网格线每 4 格画一条，避免密到变成一块板 */
  const sg = rig.source_grid;
  const hx = sg.extent_x / 2, hy = sg.extent_y / 2, zs = sg.z + dz;
  const step = 4, wire = [];
  for (let i = 0; i <= sg.nx; i += step) {
    const x = -hx + (2 * hx * i) / sg.nx;
    wire.push(new THREE.Vector3(x, -hy, zs), new THREE.Vector3(x, hy, zs));
  }
  for (let j = 0; j <= sg.ny; j += step) {
    const y = -hy + (2 * hy * j) / sg.ny;
    wire.push(new THREE.Vector3(-hx, y, zs), new THREE.Vector3(hx, y, zs));
  }
  group.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(wire),
    new THREE.LineBasicMaterial({ color: C.source, transparent: true, opacity: 0.42 })
  ));

  // D-grid subset positions are closely spaced, so use small individual markers.
  rig.samples.forEach(([x, y, z]) => {
    const point = micMarker(C.source, 0.011);
    point.position.set(x, y, z + dz);
    group.add(point);
  });
  const emitter = speakerMarker(C.source);
  emitter.scale.setScalar(0.9);
  emitter.children[0].visible = false;
  emitter.position.set(0, 0, zs);
  group.add(emitter);

  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, dz), new THREE.Vector3(0, 0, zs),
    ]),
    new THREE.LineDashedMaterial({
      color: 0x8fa3bd, dashSize: 0.06, gapSize: 0.05, transparent: true, opacity: 0.7,
    })
  ).computeLineDistances());

  return group;
}

/* ── 房间二：扬声器 + 测点 ── */
function buildSourcesAndReceivers(room) {
  const group = new THREE.Group();
  const sc = room.markerScale || 1;        // 大房间要放大标记，否则看不见
  (room.sources || []).forEach(([x, y, z], idx) => {
    const s = speakerMarker(C.source);
    s.position.set(x, y, z);
    s.scale.setScalar(sc);
    group.add(s);
    if (room.aims && room.aims[idx]) {
      const a = room.aims[idx];
      const len = 0.55 * sc;
      const aimLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x, y, z),
          new THREE.Vector3(x + a[0] * len, y + a[1] * len, z + a[2] * len),
        ]),
        new THREE.LineBasicMaterial({ color: C.source, transparent: true, opacity: 0.9 })
      );
      group.add(aimLine);
    }
  });
  (room.receivers || []).forEach(([x, y, z]) => {
    const m = micMarker(C.receiver, 0.055 * sc);
    m.position.set(x, y, z);
    group.add(m);
    /* 测点加一圈细环，方便在缩小时也能看到 */
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.085 * sc, 0.1 * sc, 20),
      new THREE.MeshBasicMaterial({
        color: C.receiver, side: THREE.DoubleSide, transparent: true, opacity: 0.5,
      })
    );
    ring.position.set(x, y, z);
    group.add(ring);
  });
  (room.rays || []).forEach((ray) => {
    if (!ray.pts || ray.pts.length < 2) return;
    const pts = ray.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = ray.dashed
      ? new THREE.LineDashedMaterial({ color: ray.color || "#fbbf24", dashSize: 0.18, gapSize: 0.1, transparent: true, opacity: 0.85 })
      : new THREE.LineBasicMaterial({ color: ray.color || "#fbbf24", transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geom, mat);
    if (ray.dashed) line.computeLineDistances();
    line.renderOrder = 90;
    group.add(line);
  });
  return group;
}

/* ─────────────────────── 主入口 ─────────────────────── */
export function mountRoom(hostId, room) {
  const host = document.getElementById(hostId);
  if (!host) return null;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  /* 大礼堂用体素壳，半透明叠加后看不进去。
     改用「剖切」：沿 y = 0 切掉靠近相机的一半，室内剖面一目了然。 */
  const canCut = room.renderMode === "cutaway";
  let cutOn = canCut;                    // 默认就剖切，否则看不到室内
  renderer.setSize(host.clientWidth, host.clientHeight);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, host.clientWidth / host.clientHeight, 0.05, 500);
  camera.up.set(0, 0, 1);

  const D = room.dims;
  const box = new THREE.Box3(
    new THREE.Vector3(-D.L / 2, -D.W / 2, 0),
    new THREE.Vector3(D.L / 2, D.W / 2, D.H)
  );
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const dist = Math.max(size.x, size.y, size.z) * 1.45;

  camera.position.set(center.x + dist, center.y - dist, center.z + dist * 0.72);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(center);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = size.length() * 0.35;
  controls.maxDistance = size.length() * 4;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.5;

  scene.add(new THREE.AmbientLight(0xffffff, 0.78));
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(center.x + 8, center.y - 10, center.z + 14);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fb6ff, 0.4);
  fill.position.set(center.x - 10, center.y + 9, center.z + 4);
  scene.add(fill);

  /* 房间轮廓参照框 */
  const boxHelper = new THREE.Box3Helper(box);
  boxHelper.material.color.set(0x35496a);
  boxHelper.material.transparent = true;
  boxHelper.material.opacity = 0.85;
  scene.add(boxHelper);

  /* 地面网格 */
  const grid = new THREE.GridHelper(Math.max(D.L, D.W) * 2, 24, 0x1b2534, 0x141b26);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = -0.004;
  scene.add(grid);

  const shell = new THREE.Group();
  scene.add(shell);
  const rebuild = () => {
    while (shell.children.length) shell.remove(shell.children[0]);
    shell.add(buildMesh(room, cutOn ? { atY: 0 } : null));
  };
  rebuild();
  // Keep the measurement overlay visible through seats, panels and glass walls.
  const markers = room.rig ? buildRig(room.rig) :
    (room.sources || room.receivers) ? buildSourcesAndReceivers(room) : null;
  if (markers) {
    markers.traverse(obj => {
      if (!obj.isMesh) return;
      obj.renderOrder = 100;
      obj.material.transparent = true;
      obj.material.depthTest = false;
      obj.material.depthWrite = false;
    });
    scene.add(markers);
  }

  /* 只在可见时渲染；不可见时停掉，避免两个 WebGL 上下文同时占 GPU */
  let visible = true;
  if (window.IntersectionObserver) {
    new IntersectionObserver((es) => es.forEach((e) => (visible = e.isIntersecting)),
      { threshold: 0.01 }).observe(host);
  }

  const loop = () => {
    requestAnimationFrame(loop);
    if (!visible) return;
    controls.update();
    renderer.render(scene, camera);
  };
  loop();

  const onResize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", onResize);
  requestAnimationFrame(onResize);

  /* 剖切开关 */
  const cutBtn = document.getElementById(`${hostId}-cut`);
  if (cutBtn && canCut) {
    const apply = () => {
      cutBtn.setAttribute("aria-pressed", String(cutOn));
      cutBtn.textContent = cutOn ? "剖切：开" : "剖切：关";
    };
    apply();
    cutBtn.addEventListener("click", () => { cutOn = !cutOn; rebuild(); apply(); });
  }

  /* 暂停/继续自动旋转 */
  const btn = document.getElementById(`${hostId}-spin`);
  if (btn) {
    btn.setAttribute("aria-pressed", "true");
    btn.addEventListener("click", () => {
      controls.autoRotate = !controls.autoRotate;
      btn.setAttribute("aria-pressed", String(controls.autoRotate));
    });
  }

  return { scene, camera, controls, renderer, box };
}

/* ─────────────────────── 逐材质面积（浏览器内从三角面算） ─────────────────────── */
export function meshAreas(room) {
  const V = room.mesh.vertices;
  const out = {};
  room.mesh.faces.forEach((f, i) => {
    const m = room.mesh.materials[i];
    out[m] = (out[m] || 0) + areaOf(V, f);
  });
  return out;
}
