import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useLang } from '../context/LangContext';

const COLS = 48;
const ROWS = 22;

function createInitialObstacles() {
  return [
    { x: 0.3, y: 0.42, r: 0.085 },
    { x: 0.58, y: 0.62, r: 0.095 },
    { x: 0.74, y: 0.32, r: 0.075 },
  ];
}

function createDrones(count) {
  const arr = [];
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    arr.push({
      x: 0.14 + Math.cos(a) * 0.06,
      y: 0.5 + Math.sin(a) * 0.22,
      vx: 0.04 * Math.cos(a),
      vy: 0.04 * Math.sin(a),
      trail: [],
      rotorPhase: i * 0.9,
    });
  }
  return arr;
}

export default function SwarmSim() {
  const { lang } = useLang();
  const canvasRef = useRef(null);
  const [droneCount, setDroneCount] = useState(5);
  const [sensorRadius, setSensorRadius] = useState(11); // normalized percent of height
  const [metrics, setMetrics] = useState({ coverage: 0, minSep: 0, obstacles: 3 });

  const simRef = useRef({
    drones: createDrones(5),
    obstacles: createInitialObstacles(),
    grid: new Float32Array(COLS * ROWS),
    droneCount: 5,
    sensorNorm: 0.11,
  });

  useEffect(() => {
    simRef.current.droneCount = droneCount;
    simRef.current.drones = createDrones(droneCount);
  }, [droneCount]);

  useEffect(() => {
    simRef.current.sensorNorm = sensorRadius / 100;
  }, [sensorRadius]);

  const handleResetCoverage = useCallback(() => {
    simRef.current.grid.fill(0);
    simRef.current.drones = createDrones(simRef.current.droneCount);
  }, []);

  const handleResetObstacles = useCallback(() => {
    simRef.current.obstacles = createInitialObstacles();
    simRef.current.grid.fill(0);
  }, []);

  const handleCanvasClick = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const obs = simRef.current.obstacles;
    // Remove obstacle if clicked inside one, otherwise add new obstacle (cap 8)
    const hitIdx = obs.findIndex((o) => Math.hypot(o.x - nx, (o.y - ny) * (rect.height / rect.width)) < o.r * 0.85);
    if (hitIdx >= 0) {
      obs.splice(hitIdx, 1);
    } else {
      if (obs.length >= 8) obs.shift();
      obs.push({ x: nx, y: ny, r: 0.075 });
    }
    setMetrics((m) => ({ ...m, obstacles: obs.length }));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    let width = 700;
    let height = 340;
    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(220, Math.floor(rect.height));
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

    let rafId = 0;
    let last = performance.now();
    let hudAccum = 0;

    const step = (now) => {
      rafId = requestAnimationFrame(step);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!visible) return;

      const { drones, obstacles, grid, sensorNorm } = simRef.current;
      const aspect = width / height;
      const cellW = width / COLS;
      const cellH = height / ROWS;

      // Update drones with frontier attraction + APF repulsion
      let minDist = Infinity;
      for (let i = 0; i < drones.length; i += 1) {
        const d = drones[i];
        d.rotorPhase += dt * 18;

        // Sample best uncovered cell biased slightly by drone index for cooperative partitioning
        let bestX = 0.5;
        let bestY = 0.5;
        let bestScore = Infinity;
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const val = grid[r * COLS + c];
            if (val > 0.72) continue;
            const cx = (c + 0.5) / COLS;
            const cy = (r + 0.5) / ROWS;

            // Skip cells inside obstacles
            let blocked = false;
            for (let k = 0; k < obstacles.length; k += 1) {
              const o = obstacles[k];
              if (Math.hypot((cx - o.x) * aspect, cy - o.y) < o.r * aspect * 0.75 + 0.03) {
                blocked = true;
                break;
              }
            }
            if (blocked) continue;

            const dist = Math.hypot((cx - d.x) * aspect, cy - d.y);
            // Soft spatial Voronoi penalty if another drone is closer
            let crowdPenalty = 0;
            for (let j = 0; j < drones.length; j += 1) {
              if (j === i) continue;
              const otherDist = Math.hypot((cx - drones[j].x) * aspect, cy - drones[j].y);
              if (otherDist < dist * 0.9) crowdPenalty += 0.35;
            }
            const score = dist + crowdPenalty + val * 0.5;
            if (score < bestScore) {
              bestScore = score;
              bestX = cx;
              bestY = cy;
            }
          }
        }

        // Attractive force toward frontier target
        let ax = (bestX - d.x) * 1.45;
        let ay = (bestY - d.y) * 1.45;
        const aMag = Math.hypot(ax, ay);
        if (aMag > 0.55) {
          ax = (ax / aMag) * 0.55;
          ay = (ay / aMag) * 0.55;
        }

        // Repulsive Artificial Potential Field from obstacles
        for (let k = 0; k < obstacles.length; k += 1) {
          const o = obstacles[k];
          const dx = (d.x - o.x) * aspect;
          const dy = d.y - o.y;
          const dist = Math.hypot(dx, dy);
          const safeR = o.r * aspect * 0.72 + 0.14;
          if (dist < safeR && dist > 1e-4) {
            const push = ((1 / dist - 1 / safeR) / (dist * dist)) * 0.045;
            ax += (dx / dist) * push / aspect;
            ay += (dy / dist) * push;
          }
        }

        // Inter-UAV collision avoidance repulsion
        for (let j = 0; j < drones.length; j += 1) {
          if (j === i) continue;
          const dx = (d.x - drones[j].x) * aspect;
          const dy = d.y - drones[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < minDist) minDist = dist;
          const sep = 0.22;
          if (dist < sep && dist > 1e-4) {
            const push = ((sep - dist) / sep) * 0.95;
            ax += (dx / dist) * push / aspect;
            ay += (dy / dist) * push;
          }
        }

        // Boundary soft walls
        if (d.x < 0.05) ax += 0.9;
        if (d.x > 0.95) ax -= 0.9;
        if (d.y < 0.08) ay += 0.9;
        if (d.y > 0.92) ay -= 0.9;

        d.vx = d.vx * 0.9 + ax * dt * 2.2;
        d.vy = d.vy * 0.9 + ay * dt * 2.2;
        const speed = Math.hypot(d.vx * aspect, d.vy);
        const maxSpeed = 0.28;
        if (speed > maxSpeed) {
          d.vx = (d.vx / speed) * maxSpeed;
          d.vy = (d.vy / speed) * maxSpeed;
        }
        d.x = Math.max(0.025, Math.min(0.975, d.x + d.vx * dt));
        d.y = Math.max(0.04, Math.min(0.96, d.y + d.vy * dt));

        d.trail.push({ x: d.x * width, y: d.y * height });
        if (d.trail.length > 36) d.trail.shift();

        // Mark covered cells inside UAV FoV
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const cx = (c + 0.5) / COLS;
            const cy = (r + 0.5) / ROWS;
            const dist = Math.hypot((cx - d.x) * aspect, cy - d.y);
            if (dist < sensorNorm) {
              const idx = r * COLS + c;
              grid[idx] = Math.min(1, grid[idx] + dt * 2.6);
            }
          }
        }
      }

      // Draw light blueprint background & coverage heatmap
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      let coveredCount = 0;
      let validCount = 0;
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const v = grid[r * COLS + c];
          const cx = (c + 0.5) / COLS;
          const cy = (r + 0.5) / ROWS;
          let insideObs = false;
          for (let k = 0; k < obstacles.length; k += 1) {
            const o = obstacles[k];
            if (Math.hypot((cx - o.x) * aspect, cy - o.y) < o.r * aspect * 0.68) {
              insideObs = true;
              break;
            }
          }
          if (!insideObs) {
            validCount += 1;
            if (v > 0.5) coveredCount += 1;
          }

          if (v > 0.04) {
            ctx.fillStyle = `rgba(2, 132, 199, ${v * 0.22})`;
            ctx.fillRect(c * cellW + 0.5, r * cellH + 0.5, cellW - 1, cellH - 1);
          }
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.055)';
          ctx.lineWidth = 0.6;
          ctx.strokeRect(c * cellW, r * cellH, cellW, cellH);
        }
      }

      // Draw obstacles with APF potential aura
      obstacles.forEach((o) => {
        const ox = o.x * width;
        const oy = o.y * height;
        const rad = o.r * width * 0.68;

        const grad = ctx.createRadialGradient(ox, oy, rad * 0.7, ox, oy, rad * 1.65);
        grad.addColorStop(0, 'rgba(217, 119, 6, 0.22)');
        grad.addColorStop(1, 'rgba(217, 119, 6, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, rad * 1.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff7ed';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ox, oy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Draw inter-UAV communication links for nearby pairs
      for (let i = 0; i < drones.length; i += 1) {
        for (let j = i + 1; j < drones.length; j += 1) {
          const dist = Math.hypot((drones[i].x - drones[j].x) * aspect, drones[i].y - drones[j].y);
          if (dist < 0.52) {
            ctx.strokeStyle = `rgba(2, 132, 199, ${(1 - dist / 0.52) * 0.34})`;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(drones[i].x * width, drones[i].y * height);
            ctx.lineTo(drones[j].x * width, drones[j].y * height);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      // Draw UAV trails, sensor cones, and quadrotor frames
      const fovPx = sensorNorm * height;
      drones.forEach((d, idx) => {
        const px = d.x * width;
        const py = d.y * height;

        // Motion trail
        if (d.trail.length > 1) {
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(d.trail[0].x, d.trail[0].y);
          for (let t = 1; t < d.trail.length; t += 1) {
            ctx.lineTo(d.trail[t].x, d.trail[t].y);
          }
          ctx.stroke();
        }

        // Sensor FoV circle
        ctx.fillStyle = 'rgba(2, 132, 199, 0.07)';
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, fovPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Quadrotor X-frame + spinning rotors
        const heading = Math.atan2(d.vy, d.vx);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(heading);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-8, -8);
        ctx.lineTo(8, 8);
        ctx.moveTo(-8, 8);
        ctx.lineTo(8, -8);
        ctx.stroke();

        [
          [-8, -8],
          [8, 8],
          [-8, 8],
          [8, -8],
        ].forEach(([rx, ry]) => {
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.9)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(rx, ry, 4.2, d.rotorPhase, d.rotorPhase + Math.PI * 1.3);
          ctx.stroke();
        });

        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(0, 0, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#0f172a';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillText(`U${idx + 1}`, px + 11, py - 8);
      });

      hudAccum += dt;
      if (hudAccum > 0.16) {
        hudAccum = 0;
        const pct = validCount > 0 ? Math.round((coveredCount / validCount) * 100) : 0;
        setMetrics({
          coverage: pct,
          minSep: Number((Number.isFinite(minDist) ? minDist * 10 : 0).toFixed(2)),
          obstacles: obstacles.length,
        });
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <article className="sim-card sim-featured hud-frame">
      <div className="sim-card-head">
        <div>
          <div className="sim-code">SIM-01 // MULTI-UAV SWARM COVERAGE &amp; APF AVOIDANCE</div>
          <h3 className="sim-title">
            {lang === 'zh' ? '蜂群无人机协同覆盖与势场避障' : 'Multi-UAV Cooperative Coverage & Potential Field'}
          </h3>
          <p className="sim-desc">
            {lang === 'zh'
              ? '多机协同分配未覆盖前沿网格，并结合人工势场（APF）实现动态避障与机间防碰撞。'
              : 'Autonomous quadrotors partition uncovered frontier cells while avoiding obstacles and peers via Artificial Potential Fields.'}
          </p>
        </div>
        <div className="sim-metrics">
          <div className="sim-metric emerald">
            <span>{lang === 'zh' ? '区域覆盖率' : 'COVERAGE'}</span>
            <span>{metrics.coverage}%</span>
          </div>
          <div className="sim-metric">
            <span>{lang === 'zh' ? '最小机间距' : 'MIN SEP'}</span>
            <span>{metrics.minSep} m</span>
          </div>
          <div className="sim-metric amber">
            <span>{lang === 'zh' ? '障碍物数' : 'OBSTACLES'}</span>
            <span>{metrics.obstacles}</span>
          </div>
        </div>
      </div>

      <div className="sim-canvas-box">
        <canvas ref={canvasRef} onClick={handleCanvasClick} />
        <div className="sim-canvas-hint">
          {lang === 'zh'
            ? '点击空白处投放新障碍物 · 点击已有障碍物将其移除'
            : 'Click empty space to place obstacle · Click an obstacle to remove'}
        </div>
      </div>

      <div className="sim-toolbar">
        <div className="sim-controls-group">
          <label className="sim-inline-slider">
            <span>{lang === 'zh' ? `无人机数量 (${droneCount})` : `UAVs (${droneCount})`}</span>
            <input
              type="range"
              className="hud-range"
              min={3}
              max={8}
              value={droneCount}
              onChange={(e) => setDroneCount(Number(e.target.value))}
            />
          </label>
          <label className="sim-inline-slider">
            <span>{lang === 'zh' ? `感知半径 (${sensorRadius})` : `Sensor FOV (${sensorRadius})`}</span>
            <input
              type="range"
              className="hud-range"
              min={7}
              max={18}
              value={sensorRadius}
              onChange={(e) => setSensorRadius(Number(e.target.value))}
            />
          </label>
        </div>
        <div className="sim-btn-row">
          <button type="button" className="sim-btn" onClick={handleResetCoverage}>
            {lang === 'zh' ? '重置覆盖图' : 'Reset Coverage'}
          </button>
          <button type="button" className="sim-btn" onClick={handleResetObstacles}>
            {lang === 'zh' ? '重置障碍布局' : 'Reset Map'}
          </button>
        </div>
      </div>
    </article>
  );
}
