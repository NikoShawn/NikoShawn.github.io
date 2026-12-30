import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useLang } from '../context/LangContext';

const GRID_W = 34;
const GRID_H = 18;
const START = { x: 2, y: 9 };
const GOAL = { x: GRID_W - 3, y: 9 };

function buildPresetWalls() {
  const walls = new Uint8Array(GRID_W * GRID_H);
  // Stylized maze corridors
  for (let y = 2; y <= 14; y += 1) {
    if (y !== 6 && y !== 12) walls[y * GRID_W + 9] = 1;
  }
  for (let y = 3; y <= 15; y += 1) {
    if (y !== 9) walls[y * GRID_W + 17] = 1;
  }
  for (let y = 1; y <= 13; y += 1) {
    if (y !== 5 && y !== 11) walls[y * GRID_W + 24] = 1;
  }
  for (let x = 11; x <= 15; x += 1) {
    walls[5 * GRID_W + x] = 1;
    walls[13 * GRID_W + x] = 1;
  }
  walls[START.y * GRID_W + START.x] = 0;
  walls[GOAL.y * GRID_W + GOAL.x] = 0;
  return walls;
}

function lineFree(walls, a, b) {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 3;
  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 0 : i / steps;
    const x = Math.round(a.x + (b.x - a.x) * t);
    const y = Math.round(a.y + (b.y - a.y) * t);
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H || walls[y * GRID_W + x]) {
      return false;
    }
  }
  return true;
}

function smoothPath(walls, raw) {
  if (raw.length <= 2) return raw;
  const out = [raw[0]];
  let cur = 0;
  while (cur < raw.length - 1) {
    let far = raw.length - 1;
    while (far > cur + 1 && !lineFree(walls, raw[cur], raw[far])) {
      far -= 1;
    }
    out.push(raw[far]);
    cur = far;
  }
  return out;
}

function runGridSearch(walls, algorithm) {
  const t0 = performance.now();
  const total = GRID_W * GRID_H;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const sIdx = START.y * GRID_W + START.x;
  const gIdx = GOAL.y * GRID_W + GOAL.x;
  gScore[sIdx] = 0;

  const heuristic = (x, y) => {
    if (algorithm === 'dijkstra') return 0;
    const dx = Math.abs(x - GOAL.x);
    const dy = Math.abs(y - GOAL.y);
    // Octile distance
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };

  fScore[sIdx] = heuristic(START.x, START.y);
  const open = [sIdx];
  inOpen[sIdx] = 1;
  const visitedOrder = [];

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  let found = false;
  while (open.length > 0) {
    let bestI = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i += 1) {
      if (fScore[open[i]] < bestF) {
        bestF = fScore[open[i]];
        bestI = i;
      }
    }
    const curr = open.splice(bestI, 1)[0];
    inOpen[curr] = 0;
    if (closed[curr]) continue;
    closed[curr] = 1;
    visitedOrder.push(curr);

    if (curr === gIdx) {
      found = true;
      break;
    }

    const cx = curr % GRID_W;
    const cy = Math.floor(curr / GRID_W);

    for (let d = 0; d < dirs.length; d += 1) {
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
      const nIdx = ny * GRID_W + nx;
      if (walls[nIdx] || closed[nIdx]) continue;
      // Prevent diagonal corner cutting
      if (dirs[d][0] !== 0 && dirs[d][1] !== 0) {
        if (walls[cy * GRID_W + nx] || walls[ny * GRID_W + cx]) continue;
      }
      const tentativeG = gScore[curr] + dirs[d][2];
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = curr;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + heuristic(nx, ny);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  const rawPath = [];
  if (found) {
    let cur = gIdx;
    while (cur !== -1) {
      rawPath.push({ x: cur % GRID_W, y: Math.floor(cur / GRID_W) });
      cur = cameFrom[cur];
    }
    rawPath.reverse();
  }

  const smoothed = smoothPath(walls, rawPath);
  const elapsedMs = performance.now() - t0;

  let pathCost = 0;
  for (let i = 1; i < smoothed.length; i += 1) {
    pathCost += Math.hypot(smoothed[i].x - smoothed[i - 1].x, smoothed[i].y - smoothed[i - 1].y);
  }

  return {
    visitedOrder,
    rawPath,
    smoothed,
    found,
    pathCost,
    elapsedMs,
  };
}

export default function PlannerSim() {
  const { lang } = useLang();
  const canvasRef = useRef(null);
  const [algo, setAlgo] = useState('astar');
  const [stats, setStats] = useState({ visited: 0, cost: 0, ms: 0, found: true });

  const stateRef = useRef({
    walls: buildPresetWalls(),
    result: null,
    revealCount: 0,
    painting: false,
    paintVal: 1,
    algo: 'astar',
  });

  const solveAndAnimate = useCallback((nextAlgo) => {
    const useAlgo = nextAlgo || stateRef.current.algo;
    stateRef.current.algo = useAlgo;
    const res = runGridSearch(stateRef.current.walls, useAlgo);
    stateRef.current.result = res;
    stateRef.current.revealCount = 0;
    setStats({
      visited: res.visitedOrder.length,
      cost: Number(res.pathCost.toFixed(1)),
      ms: Number(res.elapsedMs.toFixed(2)),
      found: res.found,
    });
  }, []);

  useEffect(() => {
    solveAndAnimate(algo);
  }, [algo, solveAndAnimate]);

  const handleRandomWalls = useCallback(() => {
    const w = new Uint8Array(GRID_W * GRID_H);
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        if ((x === START.x && y === START.y) || (x === GOAL.x && y === GOAL.y)) continue;
        if (Math.random() < 0.27) w[y * GRID_W + x] = 1;
      }
    }
    stateRef.current.walls = w;
    solveAndAnimate();
  }, [solveAndAnimate]);

  const handleClearWalls = useCallback(() => {
    stateRef.current.walls = new Uint8Array(GRID_W * GRID_H);
    solveAndAnimate();
  }, [solveAndAnimate]);

  const paintCell = useCallback(
    (e, isStart) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const gx = Math.floor(((e.clientX - rect.left) / rect.width) * GRID_W);
      const gy = Math.floor(((e.clientY - rect.top) / rect.height) * GRID_H);
      if (gx < 0 || gx >= GRID_W || gy < 0 || gy >= GRID_H) return;
      if ((gx === START.x && gy === START.y) || (gx === GOAL.x && gy === GOAL.y)) return;

      const idx = gy * GRID_W + gx;
      if (isStart) {
        stateRef.current.painting = true;
        stateRef.current.paintVal = stateRef.current.walls[idx] ? 0 : 1;
      }
      if (!stateRef.current.painting) return;
      if (stateRef.current.walls[idx] !== stateRef.current.paintVal) {
        stateRef.current.walls[idx] = stateRef.current.paintVal;
        const res = runGridSearch(stateRef.current.walls, stateRef.current.algo);
        stateRef.current.result = res;
        stateRef.current.revealCount = res.visitedOrder.length;
        setStats({
          visited: res.visitedOrder.length,
          cost: Number(res.pathCost.toFixed(1)),
          ms: Number(res.elapsedMs.toFixed(2)),
          found: res.found,
        });
      }
    },
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let width = 560;
    let height = 310;

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      width = Math.max(260, Math.floor(rect.width));
      height = Math.max(200, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement);

    let visible = true;
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    const stopPaint = () => {
      stateRef.current.painting = false;
    };
    window.addEventListener('pointerup', stopPaint);

    let rafId = 0;
    const draw = () => {
      rafId = requestAnimationFrame(draw);
      if (!visible) return;

      const { walls, result } = stateRef.current;
      const cw = width / GRID_W;
      const ch = height / GRID_H;

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      // Wavefront reveal animation
      if (result && stateRef.current.revealCount < result.visitedOrder.length) {
        stateRef.current.revealCount = Math.min(
          result.visitedOrder.length,
          stateRef.current.revealCount + 6,
        );
      }

      // Draw visited cells
      if (result) {
        const count = stateRef.current.revealCount;
        for (let i = 0; i < count; i += 1) {
          const idx = result.visitedOrder[i];
          const gx = idx % GRID_W;
          const gy = Math.floor(idx / GRID_W);
          const ratio = i / Math.max(1, result.visitedOrder.length);
          ctx.fillStyle =
            stateRef.current.algo === 'astar'
              ? `rgba(2, 132, 199, ${0.09 + ratio * 0.18})`
              : `rgba(217, 119, 6, ${0.08 + ratio * 0.16})`;
          ctx.fillRect(gx * cw + 0.5, gy * ch + 0.5, cw - 1, ch - 1);
        }
      }

      // Grid lines & walls
      for (let y = 0; y < GRID_H; y += 1) {
        for (let x = 0; x < GRID_W; x += 1) {
          if (walls[y * GRID_W + x]) {
            ctx.fillStyle = '#334155';
            ctx.fillRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
          } else {
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
            ctx.lineWidth = 0.6;
            ctx.strokeRect(x * cw, y * ch, cw, ch);
          }
        }
      }

      // Draw raw grid path & smoothed trajectory once frontier finishes
      if (result && result.found && stateRef.current.revealCount >= result.visitedOrder.length) {
        // Raw discrete path (amber dashed)
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        result.rawPath.forEach((p, idx) => {
          const px = (p.x + 0.5) * cw;
          const py = (p.y + 0.5) * ch;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        // Shortcut-smoothed optimal path (bold cobalt blue)
        ctx.save();
        ctx.strokeStyle = '#0284c7';
        ctx.shadowColor = 'rgba(2, 132, 199, 0.35)';
        ctx.shadowBlur = 8;
        ctx.lineWidth = 3;
        ctx.beginPath();
        result.smoothed.forEach((p, idx) => {
          const px = (p.x + 0.5) * cw;
          const py = (p.y + 0.5) * ch;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Start & Goal markers
      const drawNode = (pt, color, label) => {
        const px = (pt.x + 0.5) * cw;
        const py = (pt.y + 0.5) * ch;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, Math.min(cw, ch) * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px, py + 0.5);
        ctx.textAlign = 'start';
      };
      drawNode(START, '#0284c7', 'S');
      drawNode(GOAL, '#d97706', 'G');
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointerup', stopPaint);
    };
  }, []);

  return (
    <article className="sim-card hud-frame">
      <div className="sim-card-head">
        <div>
          <div className="sim-code">SIM-02 // A* VS DIJKSTRA + TRAJECTORY SMOOTHING</div>
          <h3 className="sim-title">
            {lang === 'zh' ? '实时路径规划与轨迹平滑沙盒' : 'A* & Dijkstra Motion Planning'}
          </h3>
          <p className="sim-desc">
            {lang === 'zh'
              ? '对比启发式 A* 与 Dijkstra 搜索波前扩展效率，并对离散栅格路径执行视线剪枝平滑。'
              : 'Compare Octile-heuristic A* vs Dijkstra wavefront expansion with line-of-sight trajectory smoothing.'}
          </p>
        </div>
        <div className="sim-metrics">
          <div className="sim-metric">
            <span>{lang === 'zh' ? '扩展节点' : 'VISITED'}</span>
            <span>{stats.visited}</span>
          </div>
          <div className="sim-metric emerald">
            <span>{lang === 'zh' ? '路径代价' : 'COST'}</span>
            <span>{stats.found ? stats.cost : 'N/A'}</span>
          </div>
          <div className="sim-metric amber">
            <span>{lang === 'zh' ? '耗时' : 'TIME'}</span>
            <span>{stats.ms} ms</span>
          </div>
        </div>
      </div>

      <div className="sim-canvas-box">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => paintCell(e, true)}
          onPointerMove={(e) => paintCell(e, false)}
        />
        <div className="sim-canvas-hint">
          {lang === 'zh'
            ? '按住拖动绘制 / 擦除障碍墙 · 琥珀虚线为栅格路径，蓝线为平滑轨迹'
            : 'Drag to draw / erase walls · Dashed: grid path, Blue: smoothed path'}
        </div>
      </div>

      <div className="sim-toolbar">
        <div className="sim-btn-row">
          <button
            type="button"
            className={`sim-btn ${algo === 'astar' ? 'active' : ''}`}
            onClick={() => setAlgo('astar')}
          >
            A* (Octile)
          </button>
          <button
            type="button"
            className={`sim-btn ${algo === 'dijkstra' ? 'active' : ''}`}
            onClick={() => setAlgo('dijkstra')}
          >
            Dijkstra
          </button>
        </div>
        <div className="sim-btn-row">
          <button type="button" className="sim-btn" onClick={() => solveAndAnimate()}>
            {lang === 'zh' ? '重放搜索' : 'Replay'}
          </button>
          <button type="button" className="sim-btn" onClick={handleRandomWalls}>
            {lang === 'zh' ? '随机障碍' : 'Random'}
          </button>
          <button type="button" className="sim-btn" onClick={handleClearWalls}>
            {lang === 'zh' ? '清空' : 'Clear'}
          </button>
        </div>
      </div>
    </article>
  );
}
