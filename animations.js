(() => {
  'use strict';

  // =========================================================================
  // DOM References
  // =========================================================================
  const canvas = document.getElementById('geoCanvas');
  const ctx = canvas.getContext('2d');
  const stageWrap = document.getElementById('stageWrap');
  const stageControls = document.getElementById('stageControls');
  const stageStatusText = document.getElementById('stageStatusText');

  const telLabel1 = document.getElementById('telLabel1');
  const telVal1 = document.getElementById('telVal1');
  const telLabel2 = document.getElementById('telLabel2');
  const telVal2 = document.getElementById('telVal2');
  const telLabel3 = document.getElementById('telLabel3');
  const telVal3 = document.getElementById('telVal3');

  const viewportShell = document.getElementById('viewportShell');
  const demoBar = document.getElementById('demoBar');
  const hideDemoBarBtn = document.getElementById('hideDemoBar');
  const restoreDemoBarBtn = document.getElementById('restoreDemoBar');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // =========================================================================
  // Shared State
  // =========================================================================
  const state = {
    scene: 'mesh', // 'mesh' | 'layers' | 'lines'
    isMobilePreview: false,
    width: 600,
    height: 440,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    time: 0,
    pointer: { x: 0.5, y: 0.5, active: false, down: false },

    // Scene 1: Mesh
    meshAuto: true,
    meshNodes: [],
    meshCols: 15,
    meshRows: 10,

    // Scene 2: Layers
    layersExploded: true,
    layersExplodeVal: 1,
    activeLayer: 2, // default highlight Geogrid (index 2)
    hoverLayer: -1,

    // Scene 3: Lines
    linesMode: 'road', // 'road' | 'hydro' | 'industrial'
    linesMorph: 1,
  };

  // =========================================================================
  // Helpers
  // =========================================================================
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function mixColor(c1, c2, t) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return `rgb(${r}, ${g}, ${b})`;
  }

  const COL_BASALT = [18, 22, 25];
  const COL_SLATE = [110, 120, 126];
  const COL_COBALT = [20, 70, 160];
  const COL_STRESS = [200, 90, 23];

  // =========================================================================
  // Canvas Resize & Mesh Initialization
  // =========================================================================
  function initMeshNodes() {
    const isNarrow = state.width < 430;
    state.meshCols = isNarrow ? 9 : 15;
    state.meshRows = isNarrow ? 7 : 10;
    state.meshNodes = [];

    const padX = isNarrow ? 24 : 48;
    const padTop = isNarrow ? 94 : 88;
    const padBottom = isNarrow ? 26 : 42;
    const usableW = state.width - padX * 2;
    const usableH = state.height - padTop - padBottom;

    for (let r = 0; r < state.meshRows; r++) {
      for (let c = 0; c < state.meshCols; c++) {
        const u = c / (state.meshCols - 1);
        const v = r / (state.meshRows - 1);
        const bx = padX + u * usableW;
        const by = padTop + v * usableH;
        state.meshNodes.push({
          r,
          c,
          bx,
          by,
          x: bx,
          y: by,
          vx: 0,
          vy: 0,
          stress: 0,
        });
      }
    }
  }

  function resizeCanvas() {
    const rect = stageWrap.getBoundingClientRect();
    state.width = Math.max(280, Math.floor(rect.width));
    state.height = Math.max(280, Math.floor(rect.height));
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = state.width * state.dpr;
    canvas.height = state.height * state.dpr;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    initMeshNodes();
  }

  const ro = new ResizeObserver(() => resizeCanvas());
  ro.observe(stageWrap);

  // =========================================================================
  // Scene Metadata & Controls Rendering
  // =========================================================================
  const sceneMeta = {
    mesh: {
      status: 'Георешётка СД-40 · Армирование',
      tel1: 'Нагрузка в узле',
      tel2: 'Удлинение ребра',
      tel3: 'Материал',
    },
    layers: {
      status: 'Дорожная конструкция · Послойный разрез',
      tel1: 'Выбранный слой',
      tel2: 'Функция',
      tel3: 'Спецификация',
    },
    lines: {
      status: 'Отраслевые решения · Стабилизация грунта',
      tel1: 'Отрасль',
      tel2: 'Стабилизация',
      tel3: 'Решение',
    },
  };

  function renderStageControls() {
    stageControls.innerHTML = '';

    if (state.scene === 'mesh') {
      const modes = [
        { id: 'auto', label: 'Авто-нагрузка', active: state.meshAuto },
        { id: 'cursor', label: 'Только курсор', active: !state.meshAuto },
      ];
      modes.forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stage-chip${m.active ? ' is-active' : ''}`;
        btn.textContent = m.label;
        btn.addEventListener('click', () => {
          state.meshAuto = m.id === 'auto';
          renderStageControls();
        });
        stageControls.appendChild(btn);
      });
    } else if (state.scene === 'layers') {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = `stage-chip${state.layersExploded ? ' is-active' : ''}`;
      toggleBtn.textContent = state.layersExploded ? 'Собрать разрез' : 'Раскрыть слои';
      toggleBtn.addEventListener('click', () => {
        state.layersExploded = !state.layersExploded;
        renderStageControls();
      });
      stageControls.appendChild(toggleBtn);

      const quickLayers = [
        { idx: 2, label: 'Георешётка' },
        { idx: 3, label: 'Геотекстиль' },
        { idx: 1, label: 'Щебень' },
      ];
      quickLayers.forEach((ql) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stage-chip${state.activeLayer === ql.idx ? ' is-active' : ''}`;
        btn.textContent = ql.label;
        btn.addEventListener('click', () => {
          state.activeLayer = ql.idx;
          state.layersExploded = true;
          renderStageControls();
        });
        stageControls.appendChild(btn);
      });
    } else if (state.scene === 'lines') {
      const sectors = [
        { id: 'road', label: 'Автодороги' },
        { id: 'hydro', label: 'Гидротехника' },
        { id: 'industrial', label: 'Промплощадки' },
      ];
      sectors.forEach((sec) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stage-chip${state.linesMode === sec.id ? ' is-active' : ''}`;
        btn.textContent = sec.label;
        btn.addEventListener('click', () => {
          state.linesMode = sec.id;
          renderStageControls();
        });
        stageControls.appendChild(btn);
      });
    }
  }

  function setScene(sceneId) {
    state.scene = sceneId;
    const meta = sceneMeta[sceneId];
    stageStatusText.textContent = meta.status;
    telLabel1.textContent = meta.tel1;
    telLabel2.textContent = meta.tel2;
    telLabel3.textContent = meta.tel3;

    document.querySelectorAll('.concept-tab').forEach((tab) => {
      const active = tab.dataset.scene === sceneId;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    renderStageControls();
  }

  // =========================================================================
  // Blueprint Background Grid (Subtle Architectural Drafting Frame)
  // =========================================================================
  function drawBlueprintGrid() {
    const w = state.width;
    const h = state.height;
    const step = w < 430 ? 32 : 44;

    ctx.save();
    ctx.strokeStyle = 'rgba(18, 22, 25, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // Subtle corner engineering registration marks
    ctx.strokeStyle = 'rgba(18, 22, 25, 0.22)';
    const m = 14;
    const s = 8;
    const corners = [
      [m, m, 1, 1],
      [w - m, m, -1, 1],
      [m, h - m, 1, -1],
      [w - m, h - m, -1, -1],
    ];
    ctx.beginPath();
    corners.forEach(([cx, cy, dx, dy]) => {
      ctx.moveTo(cx, cy + dy * s);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * s, cy);
    });
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // SCENE 1: Interactive Geogrid Mesh Under Load
  // =========================================================================
  function drawSceneMesh(dt) {
    const w = state.width;
    const h = state.height;
    const cols = state.meshCols;
    const rows = state.meshRows;
    const nodes = state.meshNodes;
    if (!nodes.length) return;

    // Determine load epicenter (pointer or smooth autonomous rolling axle wave)
    let loadX, loadY, loadStrength;
    if (state.pointer.active) {
      loadX = state.pointer.x * w;
      loadY = state.pointer.y * h;
      loadStrength = state.pointer.down ? 1.45 : 1.05;
    } else if (state.meshAuto && !reducedMotion) {
      const t = state.time * 0.65;
      loadX = w * (0.5 + 0.27 * Math.sin(t));
      loadY = h * (0.52 + 0.2 * Math.sin(t * 2));
      loadStrength = 0.95 + 0.15 * Math.sin(t * 3);
    } else {
      loadX = w * 0.5;
      loadY = h * 0.52;
      loadStrength = 0.45;
    }

    const radius = Math.min(w, h) * 0.36;
    let maxStress = 0;

    // Spring-damper node physics
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.bx - loadX;
      const dy = n.by - loadY;
      const dist = Math.hypot(dx, dy);

      let targetX = n.bx;
      let targetY = n.by;
      let targetStress = 0;

      if (dist < radius) {
        const norm = 1 - dist / radius;
        const smooth = norm * norm * (3 - 2 * norm);
        // Geogrid pulls slightly inward & down vertically under wheel load, showing tensile lock
        const pull = smooth * 22 * loadStrength;
        const angle = Math.atan2(dy, dx);
        targetX = n.bx + Math.cos(angle) * pull * 0.52;
        targetY = n.by + Math.sin(angle) * pull * 0.52 + smooth * 14 * loadStrength;
        targetStress = clamp(smooth * loadStrength, 0, 1);
      }

      const stiffness = 0.16;
      const damping = 0.72;
      n.vx = (n.vx + (targetX - n.x) * stiffness) * damping;
      n.vy = (n.vy + (targetY - n.y) * stiffness) * damping;
      n.x += n.vx;
      n.y += n.vy;
      n.stress = lerp(n.stress, targetStress, 0.16);
      if (n.stress > maxStress) maxStress = n.stress;
    }

    // Draw subtle geotextile diagonal sub-weave
    ctx.save();
    ctx.strokeStyle = 'rgba(18, 22, 25, 0.08)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const n0 = nodes[r * cols + c];
        const n3 = nodes[(r + 1) * cols + (c + 1)];
        ctx.moveTo(n0.x, n0.y);
        ctx.lineTo(n3.x, n3.y);
      }
    }
    ctx.stroke();
    ctx.restore();

    // Draw primary biaxial geogrid ribs (horizontal & vertical)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const n = nodes[r * cols + c];

        // Right neighbor
        if (c < cols - 1) {
          const nr = nodes[r * cols + (c + 1)];
          drawGeogridRib(n, nr);
        }
        // Bottom neighbor
        if (r < rows - 1) {
          const nb = nodes[(r + 1) * cols + c];
          drawGeogridRib(n, nb);
        }
      }
    }

    // Draw reinforced junction nodes
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const s = n.stress;
      const size = 3.2 + s * 2.6;
      let fill = '#121619';
      if (s > 0.55) {
        fill = mixColor(COL_COBALT, COL_STRESS, (s - 0.55) / 0.45);
      } else if (s > 0.08) {
        fill = mixColor(COL_BASALT, COL_COBALT, s / 0.55);
      }
      ctx.fillStyle = fill;
      ctx.fillRect(n.x - size / 2, n.y - size / 2, size, size);
    }

    // Draw engineering load reticle & concentric distribution rings
    if (loadStrength > 0.5) {
      ctx.save();
      const pulse = reducedMotion ? 0.5 : (state.time * 0.9) % 1;

      // Expanding tension distribution ring
      ctx.strokeStyle = `rgba(20, 70, 160, ${0.32 * (1 - pulse)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(loadX, loadY, 18 + pulse * (radius * 0.65), 0, Math.PI * 2);
      ctx.stroke();

      // Core load footprint
      ctx.strokeStyle = 'rgba(200, 90, 23, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(loadX, loadY, 14, 0, Math.PI * 2);
      ctx.stroke();

      // Crosshair
      ctx.beginPath();
      ctx.moveTo(loadX - 20, loadY);
      ctx.lineTo(loadX - 8, loadY);
      ctx.moveTo(loadX + 8, loadY);
      ctx.lineTo(loadX + 20, loadY);
      ctx.moveTo(loadX, loadY - 20);
      ctx.lineTo(loadX, loadY - 8);
      ctx.moveTo(loadX, loadY + 8);
      ctx.lineTo(loadX, loadY + 20);
      ctx.stroke();
      ctx.restore();
    }

    // Update live telemetry
    const loadKn = Math.round(48 + maxStress * 112);
    const elong = (0.4 + maxStress * 1.9).toFixed(1);
    telVal1.textContent = `${loadKn} кН/м²`;
    telVal1.className = `telemetry-item__value ${maxStress > 0.72 ? 'is-stress' : 'is-accent'}`;
    telVal2.textContent = `${elong} %`;
    telVal3.textContent = 'ПП СД-40';
  }

  function drawGeogridRib(a, b) {
    const avgStress = (a.stress + b.stress) * 0.5;
    let color = 'rgba(18, 22, 25, 0.42)';
    if (avgStress > 0.58) {
      color = mixColor(COL_COBALT, COL_STRESS, clamp((avgStress - 0.58) / 0.42, 0, 1));
    } else if (avgStress > 0.06) {
      color = mixColor(COL_SLATE, COL_COBALT, clamp(avgStress / 0.58, 0, 1));
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.15 + avgStress * 1.65;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // =========================================================================
  // SCENE 2: Interactive Axonometric Layer Cutaway
  // =========================================================================
  const layerSpecs = [
    {
      name: 'Асфальтобетон',
      role: 'Распределение колёсной нагрузки',
      spec: 'h = 120 мм',
      fillTop: '#2b3136',
      fillLeft: '#1e2327',
      fillRight: '#373e44',
      thickness: 18,
      type: 'asphalt',
    },
    {
      name: 'Щебёночное основание',
      role: 'Несущий дренирующий слой',
      spec: 'Фракция 20–40 мм',
      fillTop: '#d3d7d5',
      fillLeft: '#b9bfbc',
      fillRight: '#c6ccc9',
      thickness: 26,
      type: 'gravel',
    },
    {
      name: 'Георешётка СД-40',
      role: 'Армирование и фиксация щебня',
      spec: '40 кН/м · ПП',
      fillTop: 'rgba(20, 70, 160, 0.16)',
      fillLeft: '#1446a0',
      fillRight: '#1f57bd',
      thickness: 6,
      type: 'geogrid',
    },
    {
      name: 'Геотекстиль 300',
      role: 'Разделение слоёв и фильтрация',
      spec: '300 г/м² · Нетканый',
      fillTop: '#f7f8f7',
      fillLeft: '#dce1df',
      fillRight: '#e8ecea',
      thickness: 5,
      type: 'geotextile',
    },
    {
      name: 'Слабый грунт',
      role: 'Естественное основание',
      spec: 'Суглинок влажный',
      fillTop: '#9da5a0',
      fillLeft: '#7f8883',
      fillRight: '#8d9691',
      thickness: 32,
      type: 'soil',
    },
  ];

  // Store computed layer Y-bounds for hit testing
  let layerHitRects = [];

  function drawIsoSlab(cx, cy, rx, ry, h, spec, isSelected, isDimmed) {
    ctx.save();
    ctx.globalAlpha = isDimmed ? 0.36 : 1;

    // Top diamond vertices: top, right, bottom, left
    const tX = cx, tY = cy - ry;
    const rX = cx + rx, rY = cy;
    const bX = cx, bY = cy + ry;
    const lX = cx - rx, lY = cy;

    // Left vertical face
    ctx.beginPath();
    ctx.moveTo(lX, lY);
    ctx.lineTo(bX, bY);
    ctx.lineTo(bX, bY + h);
    ctx.lineTo(lX, lY + h);
    ctx.closePath();
    ctx.fillStyle = spec.fillLeft;
    ctx.fill();

    // Right vertical face
    ctx.beginPath();
    ctx.moveTo(bX, bY);
    ctx.lineTo(rX, rY);
    ctx.lineTo(rX, rY + h);
    ctx.lineTo(bX, bY + h);
    ctx.closePath();
    ctx.fillStyle = spec.fillRight;
    ctx.fill();

    // Top face
    ctx.beginPath();
    ctx.moveTo(tX, tY);
    ctx.lineTo(rX, rY);
    ctx.lineTo(bX, bY);
    ctx.lineTo(lX, lY);
    ctx.closePath();
    ctx.fillStyle = spec.fillTop;
    ctx.fill();

    // Specialized material pattern on top face
    if (spec.type === 'geogrid') {
      ctx.strokeStyle = isSelected ? '#1446a0' : 'rgba(20, 70, 160, 0.72)';
      ctx.lineWidth = isSelected ? 1.5 : 1.1;
      const divisions = 8;
      ctx.beginPath();
      for (let i = 1; i < divisions; i++) {
        const f = i / divisions;
        // Parallel to top-right
        ctx.moveTo(lerp(tX, lX, f), lerp(tY, lY, f));
        ctx.lineTo(lerp(rX, bX, f), lerp(rY, bY, f));
        // Parallel to top-left
        ctx.moveTo(lerp(tX, rX, f), lerp(tY, rY, f));
        ctx.lineTo(lerp(lX, bX, f), lerp(lY, bY, f));
      }
      ctx.stroke();

      // Animated lateral load-spreading pulse on geogrid
      if (!reducedMotion) {
        const p = (state.time * 0.7) % 1;
        ctx.strokeStyle = `rgba(200, 90, 23, ${0.75 * (1 - p)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.12 + p * rx * 0.62, ry * 0.12 + p * ry * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (spec.type === 'geotextile') {
      // Subtle animated drainage/filtration lines
      ctx.strokeStyle = 'rgba(20, 70, 160, 0.38)';
      ctx.lineWidth = 1;
      const offset = reducedMotion ? 0 : (state.time * 22) % 16;
      ctx.setLineDash([5, 11]);
      ctx.lineDashOffset = -offset;
      ctx.beginPath();
      for (let i = 1; i <= 5; i++) {
        const f = i / 6;
        ctx.moveTo(lerp(tX, lX, f), lerp(tY, lY, f));
        ctx.lineTo(lerp(rX, bX, f), lerp(rY, bY, f));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (spec.type === 'gravel') {
      // Procedural aggregate mineral speckles
      ctx.fillStyle = 'rgba(18, 22, 25, 0.22)';
      for (let i = 0; i < 28; i++) {
        const u = ((i * 37) % 100) / 100;
        const v = ((i * 61 + 17) % 100) / 100;
        const px = tX + (rX - tX) * u + (lX - tX) * v;
        const py = tY + (rY - tY) * u + (lY - tY) * v;
        ctx.fillRect(px, py, 2.2, 1.8);
      }
    } else if (spec.type === 'soil') {
      // Subtle strata lines on right face
      ctx.strokeStyle = 'rgba(18, 22, 25, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bX, bY + h * 0.45);
      ctx.lineTo(rX, rY + h * 0.45);
      ctx.moveTo(bX, bY + h * 0.78);
      ctx.lineTo(rX, rY + h * 0.78);
      ctx.stroke();
    }

    // Crisp outline
    ctx.strokeStyle = isSelected ? '#1446a0' : 'rgba(18, 22, 25, 0.35)';
    ctx.lineWidth = isSelected ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(tX, tY);
    ctx.lineTo(rX, rY);
    ctx.lineTo(bX, bY);
    ctx.lineTo(lX, lY);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }

  function drawSceneLayers() {
    const w = state.width;
    const h = state.height;
    const isNarrow = w < 430;

    state.layersExplodeVal = lerp(state.layersExplodeVal, state.layersExploded ? 1 : 0, 0.12);
    const ex = state.layersExplodeVal;

    const rx = isNarrow ? Math.min(w * 0.36, 128) : Math.min(w * 0.24, h * 0.38, 160);
    const ry = rx * 0.4;
    const cx = isNarrow ? w * 0.5 : w * 0.42;
    const baseTopY = isNarrow ? h * 0.24 : h * 0.22;

    const gap = (isNarrow ? 24 : Math.min(30, h * 0.072)) * ex;
    let currentY = baseTopY;
    const positions = [];

    for (let i = 0; i < layerSpecs.length; i++) {
      const spec = layerSpecs[i];
      const breathe = reducedMotion ? 0 : Math.sin(state.time * 1.4 + i * 0.7) * 1.5 * ex;
      positions.push(currentY + breathe);
      currentY += spec.thickness + gap;
    }

    // Center vertically
    const totalH = positions[positions.length - 1] + layerSpecs[layerSpecs.length - 1].thickness - positions[0];
    const shiftY = (h - totalH) * 0.5 - positions[0] + (isNarrow ? 12 : 14);

    layerHitRects = [];

    // Draw from bottom to top (painter's algorithm)
    for (let i = layerSpecs.length - 1; i >= 0; i--) {
      const spec = layerSpecs[i];
      const y = positions[i] + shiftY;
      const isSelected = state.activeLayer === i;
      const isHovered = state.hoverLayer === i;
      const isDimmed = state.activeLayer !== -1 && !isSelected && !isHovered;

      const lift = isSelected ? -4 * ex : isHovered ? -2 * ex : 0;
      drawIsoSlab(cx, y + lift, rx, ry, spec.thickness, spec, isSelected || isHovered, isDimmed);

      layerHitRects[i] = {
        top: y + lift - ry * 0.65,
        bottom: y + lift + spec.thickness + ry * 0.45,
        left: cx - rx,
        right: cx + rx,
        anchorX: cx + rx,
        anchorY: y + lift + spec.thickness * 0.4,
      };
    }

    // Draw downward load arrows above top asphalt slab
    const topY = positions[0] + shiftY - ry - 14;
    const arrowBob = reducedMotion ? 0 : Math.sin(state.time * 2.6) * 4;
    ctx.save();
    ctx.strokeStyle = '#c85a17';
    ctx.fillStyle = '#c85a17';
    ctx.lineWidth = 1.5;
    [-28, 0, 28].forEach((dx) => {
      const ax = cx + dx;
      const ay1 = topY - 22 + arrowBob;
      const ay2 = topY + arrowBob;
      ctx.beginPath();
      ctx.moveTo(ax, ay1);
      ctx.lineTo(ax, ay2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ax - 3.5, ay2 - 5);
      ctx.lineTo(ax, ay2);
      ctx.lineTo(ax + 3.5, ay2 - 5);
      ctx.fill();
    });
    ctx.restore();

    // Draw engineering callout lines on desktop width (with anti-collision spacing)
    if (!isNarrow) {
      const labelX = cx + rx + 36;
      const minGap = 24;
      const labelYs = layerSpecs.map((_, i) => layerHitRects[i].anchorY);

      // Push overlapping labels apart cleanly when layers are assembled
      for (let i = 1; i < labelYs.length; i++) {
        if (labelYs[i] - labelYs[i - 1] < minGap) {
          labelYs[i] = labelYs[i - 1] + minGap;
        }
      }
      // Recenter label column gently around the average anchorY
      const avgAnchor = layerSpecs.reduce((acc, _, i) => acc + layerHitRects[i].anchorY, 0) / layerSpecs.length;
      const avgLabel = labelYs.reduce((acc, y) => acc + y, 0) / labelYs.length;
      const corr = avgAnchor - avgLabel;

      for (let i = 0; i < layerSpecs.length; i++) {
        const spec = layerSpecs[i];
        const r = layerHitRects[i];
        const isSelected = state.activeLayer === i;
        const ly = labelYs[i] + corr;
        const elbowX = r.anchorX + 18;

        ctx.save();
        ctx.strokeStyle = isSelected ? '#1446a0' : 'rgba(18, 22, 25, 0.25)';
        ctx.lineWidth = isSelected ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(r.anchorX + 6, r.anchorY);
        ctx.lineTo(elbowX, ly);
        ctx.lineTo(labelX - 8, ly);
        ctx.stroke();

        ctx.fillStyle = isSelected ? '#1446a0' : '#4e5861';
        ctx.beginPath();
        ctx.arc(r.anchorX + 6, r.anchorY, isSelected ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = `${isSelected ? '600' : '500'} 12px "Golos Text", sans-serif`;
        ctx.fillStyle = isSelected ? '#121619' : '#657078';
        ctx.fillText(spec.name, labelX, ly + 4);
        ctx.restore();
      }
    }

    // Update telemetry for selected layer
    const active = layerSpecs[state.activeLayer] || layerSpecs[2];
    telVal1.textContent = active.name;
    telVal1.className = 'telemetry-item__value is-accent';
    telVal2.textContent = active.role;
    telVal3.textContent = active.spec;
  }

  // =========================================================================
  // SCENE 3: Topography -> Engineering Structure Line Transformation
  // =========================================================================
  const lineSectors = {
    road: {
      label: 'Автодороги',
      stability: '+42 % к ресурсу',
      solution: 'СД-40 + Геотекстиль',
    },
    hydro: {
      label: 'Гидротехника',
      stability: '100 % герметичность',
      solution: 'Геомембрана HDPE 2.0',
    },
    industrial: {
      label: 'Промплощадки',
      stability: 'До 200 кН/м',
      solution: 'Объёмная георешётка',
    },
  };

  let lineHeights = [];

  function drawSceneLines() {
    const w = state.width;
    const h = state.height;
    const isNarrow = w < 430;
    const numLines = isNarrow ? 15 : 22;
    const pointsPerLine = isNarrow ? 34 : 52;

    const padX = isNarrow ? 20 : 40;
    const padTop = isNarrow ? 98 : 96;
    const padBottom = 34;
    const usableW = w - padX * 2;
    const usableH = h - padTop - padBottom;

    if (lineHeights.length !== numLines * pointsPerLine) {
      lineHeights = new Array(numLines * pointsPerLine).fill(0);
    }

    const t = reducedMotion ? 0 : state.time;
    const ptrX = state.pointer.active ? state.pointer.x : 0.5 + 0.25 * Math.sin(t * 0.55);
    const ptrY = state.pointer.active ? state.pointer.y : 0.5;

    // Vertical structural tie-lines in stabilized zone (for road & industrial)
    ctx.save();
    for (let li = 0; li < numLines; li++) {
      const v = li / (numLines - 1);
      const baseY = padTop + v * usableH;

      ctx.beginPath();
      for (let pi = 0; pi < pointsPerLine; pi++) {
        const u = pi / (pointsPerLine - 1);
        const x = padX + u * usableW;

        // Raw organic terrain displacement on the left, transitioning into engineered geometry on the right
        const terrain =
          Math.sin(u * 8.5 + v * 3.2 + t * 0.7) * 14 +
          Math.cos(u * 15 - v * 5 + t * 0.45) * 6;

        let targetOffset = 0;

        if (state.linesMode === 'road') {
          // Left 35% organic terrain -> Right 65% flat tensioned roadbed grid
          const blend = clamp((u - 0.18) / 0.35, 0, 1);
          const smooth = blend * blend * (3 - 2 * blend);
          const pointerDist = Math.hypot(u - ptrX, v - ptrY);
          const cursorWave = pointerDist < 0.22 ? Math.sin((1 - pointerDist / 0.22) * Math.PI) * 12 * (1 - smooth * 0.78) : 0;
          targetOffset = terrain * (1 - smooth * 0.92) + cursorWave;
        } else if (state.linesMode === 'hydro') {
          // Engineered impermeable trapezoidal basin with laminar flow above
          const distFromCenter = Math.abs(u - 0.5);
          const basinDepth = distFromCenter < 0.26 ? 34 : distFromCenter < 0.4 ? (1 - (distFromCenter - 0.26) / 0.14) * 34 : 0;
          const isWaterLayer = v < 0.52;
          const ripple = isWaterLayer ? Math.sin(u * 14 - t * 2.1 + v * 4) * 3.5 : 0;
          targetOffset = isWaterLayer ? ripple : basinDepth * (0.45 + v * 0.55) - 14;
        } else {
          // Industrial cellular truss: crisp triangulated saw-tooth structural lattice
          const blend = clamp((u - 0.15) / 0.25, 0, 1);
          const smooth = blend * blend * (3 - 2 * blend);
          const cellWave = ((pi + li) % 2 === 0 ? 1 : -1) * 5.5;
          targetOffset = lerp(terrain, cellWave, smooth);
        }

        const idx = li * pointsPerLine + pi;
        lineHeights[idx] = lerp(lineHeights[idx], targetOffset, 0.11);
        const y = baseY + lineHeights[idx];

        if (pi === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      // Highlight key engineering membrane / reinforced horizon lines in Blueprint Cobalt
      const isHeroLine =
        (state.linesMode === 'hydro' && (li === Math.floor(numLines * 0.52) || li === Math.floor(numLines * 0.52) + 1)) ||
        (state.linesMode === 'road' && li % 4 === 0) ||
        (state.linesMode === 'industrial' && li % 3 === 0);

      ctx.strokeStyle = isHeroLine ? '#1446a0' : 'rgba(18, 22, 25, 0.34)';
      ctx.lineWidth = isHeroLine ? 1.8 : 1;
      ctx.stroke();
    }

    // Draw vertical reinforcement struts for Road & Industrial modes
    if (state.linesMode === 'road' || state.linesMode === 'industrial') {
      ctx.strokeStyle = 'rgba(20, 70, 160, 0.24)';
      ctx.lineWidth = 1;
      const startPi = Math.floor(pointsPerLine * 0.36);
      const stride = isNarrow ? 4 : 5;
      ctx.beginPath();
      for (let pi = startPi; pi < pointsPerLine; pi += stride) {
        const u = pi / (pointsPerLine - 1);
        const x = padX + u * usableW;
        for (let li = 0; li < numLines; li++) {
          const v = li / (numLines - 1);
          const y = padTop + v * usableH + lineHeights[li * pointsPerLine + pi];
          if (li === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    // Subtle zone divider label ("Грунт" -> "Армированная зона")
    if (state.linesMode === 'road' && !isNarrow) {
      const divX = padX + usableW * 0.35;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(200, 90, 23, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(divX, padTop - 10);
      ctx.lineTo(divX, h - padBottom + 10);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#4e5861';
      ctx.fillText('НЕСТАБИЛЬНЫЙ ГРУНТ', padX, h - 12);
      ctx.fillStyle = '#1446a0';
      ctx.fillText('АРМИРОВАННАЯ СТРУКТУРА', divX + 10, h - 12);
    }

    ctx.restore();

    const info = lineSectors[state.linesMode];
    telVal1.textContent = info.label;
    telVal1.className = 'telemetry-item__value is-accent';
    telVal2.textContent = info.stability;
    telVal3.textContent = info.solution;
  }

  // =========================================================================
  // Main Animation Loop
  // =========================================================================
  let lastTs = performance.now();

  function tick(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    state.time += dt;

    ctx.clearRect(0, 0, state.width, state.height);
    drawBlueprintGrid();

    if (state.scene === 'mesh') {
      drawSceneMesh(dt);
    } else if (state.scene === 'layers') {
      drawSceneLayers();
    } else if (state.scene === 'lines') {
      drawSceneLines();
    }

    requestAnimationFrame(tick);
  }

  // =========================================================================
  // Pointer & Touch Interactions on Stage
  // =========================================================================
  function updatePointer(clientX, clientY) {
    const rect = stageWrap.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    state.pointer.x = clamp(px / rect.width, 0, 1);
    state.pointer.y = clamp(py / rect.height, 0, 1);

    if (state.scene === 'layers') {
      let hit = -1;
      for (let i = 0; i < layerHitRects.length; i++) {
        const r = layerHitRects[i];
        if (r && px >= r.left - 12 && px <= r.right + 120 && py >= r.top && py <= r.bottom) {
          hit = i;
          break;
        }
      }
      state.hoverLayer = hit;
      stageWrap.style.cursor = hit !== -1 ? 'pointer' : 'default';
    } else {
      stageWrap.style.cursor = 'crosshair';
    }
  }

  stageWrap.addEventListener('pointermove', (e) => {
    state.pointer.active = true;
    updatePointer(e.clientX, e.clientY);
  });

  stageWrap.addEventListener('pointerdown', (e) => {
    state.pointer.active = true;
    state.pointer.down = true;
    updatePointer(e.clientX, e.clientY);

    if (state.scene === 'layers' && state.hoverLayer !== -1) {
      state.activeLayer = state.hoverLayer;
      state.layersExploded = true;
      renderStageControls();
    }
  });

  window.addEventListener('pointerup', () => {
    state.pointer.down = false;
  });

  stageWrap.addEventListener('pointerleave', () => {
    state.pointer.active = false;
    state.pointer.down = false;
    state.hoverLayer = -1;
  });

  // =========================================================================
  // UI Event Bindings (Tabs, Viewport Switch, Catalog Cards, Modal)
  // =========================================================================
  document.querySelectorAll('.concept-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      setScene(tab.dataset.scene);
    });
  });

  document.querySelectorAll('.viewport-switch__btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isMobile = btn.dataset.viewport === 'mobile';
      state.isMobilePreview = isMobile;
      viewportShell.classList.toggle('is-mobile', isMobile);

      document.querySelectorAll('.viewport-switch__btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });

      // Re-measure canvas after CSS width transition settles
      setTimeout(resizeCanvas, 380);
    });
  });

  hideDemoBarBtn.addEventListener('click', () => {
    demoBar.classList.add('is-hidden');
    restoreDemoBarBtn.classList.add('is-visible');
  });

  restoreDemoBarBtn.addEventListener('click', () => {
    demoBar.classList.remove('is-hidden');
    restoreDemoBarBtn.classList.remove('is-visible');
  });

  // Modal logic
  const modal = document.getElementById('requestModal');
  const modalTitle = document.getElementById('modalTitle');
  const modalLead = document.getElementById('modalLead');
  const modalSuccess = document.getElementById('modalSuccess');
  const requestForm = document.getElementById('requestForm');
  const closeModalBtn = document.getElementById('closeModal');

  const modalCopy = {
    calc: {
      title: 'Подбор материала и расчёт',
      lead: 'Укажите тип объекта — инженер проверит нагрузки и подготовит спецификацию в течение рабочего дня.',
    },
    engineer: {
      title: 'Консультация инженера',
      lead: 'Поможем выбрать георешётку, геотекстиль или геомембрану под геологию вашего участка.',
    },
    tender: {
      title: 'Приглашение в тендер',
      lead: 'Пришлите контакты или ссылку на закупку — тендерный отдел подготовит коммерческое предложение.',
    },
  };

  function openModal(type) {
    const copy = modalCopy[type] || modalCopy.calc;
    modalTitle.textContent = copy.title;
    modalLead.textContent = copy.lead;
    modalSuccess.classList.remove('is-visible');
    requestForm.reset();
    modal.classList.add('is-open');
  }

  function closeModal() {
    modal.classList.remove('is-open');
  }

  document.querySelectorAll('[data-open-modal]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      openModal(el.dataset.openModal);
    });
  });

  closeModalBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
  });

  requestForm.addEventListener('submit', (e) => {
    e.preventDefault();
    modalSuccess.classList.add('is-visible');
  });

  // =========================================================================
  // Boot
  // =========================================================================
  setScene('mesh');
  resizeCanvas();
  requestAnimationFrame(tick);
})();
