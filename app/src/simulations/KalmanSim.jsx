import React, { useEffect, useRef, useState } from 'react';
import { useLang } from '../context/LangContext';

// Box-Muller Gaussian sample
function randn() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// 4x4 matrix multiply helper
function mul4(A, B) {
  const out = new Float64Array(16);
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      let s = 0;
      for (let k = 0; k < 4; k += 1) s += A[r * 4 + k] * B[k * 4 + c];
      out[r * 4 + c] = s;
    }
  }
  return out;
}

function transpose4(A) {
  const out = new Float64Array(16);
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) out[c * 4 + r] = A[r * 4 + c];
  }
  return out;
}

export default function KalmanSim() {
  const { lang } = useLang();
  const canvasRef = useRef(null);
  const [noiseR, setNoiseR] = useState(26);
  const [noiseQ, setNoiseQ] = useState(14);
  const [blackout, setBlackout] = useState(false);
  const [stats, setStats] = useState({ rawErr: 0, kfErr: 0, reduction: 0 });

  const cfgRef = useRef({ noiseR: 26, noiseQ: 14, blackout: false });
  useEffect(() => {
    cfgRef.current = { noiseR, noiseQ, blackout };
  }, [noiseR, noiseQ, blackout]);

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

    // 4-state KF: x = [px, py, vx, vy]
    const xHat = new Float64Array([width * 0.5, height * 0.5, 0, 0]);
    let P = new Float64Array([
      400, 0, 0, 0,
      0, 400, 0, 0,
      0, 0, 120, 0,
      0, 0, 0, 120,
    ]);

    const truthTrail = [];
    const kfTrail = [];
    const measHistory = [];
    const rawErrors = [];
    const kfErrors = [];

    let t = 0;
    let last = performance.now();
    let measAccum = 0;
    let hudAccum = 0;
    let rafId = 0;

    const pointer = { active: false, x: width * 0.5, y: height * 0.5 };
    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.active = true;
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
    };
    const onLeave = () => {
      pointer.active = false;
    };
    canvas.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerleave', onLeave);

    let trueX = width * 0.5;
    let trueY = height * 0.5;

    const loop = (now) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!visible) return;

      t += dt;
      const { noiseR: rStd, noiseQ: qScale, blackout: isBlackout } = cfgRef.current;

      // Ground-truth maneuvering robot (smooth Lissajous or chases cursor)
      const targetX = pointer.active
        ? pointer.x
        : width * 0.5 + Math.sin(t * 0.78) * (width * 0.34);
      const targetY = pointer.active
        ? pointer.y
        : height * 0.5 + Math.sin(t * 1.56) * (height * 0.28);

      const alpha = 1 - Math.exp(-3.4 * dt);
      trueX += (targetX - trueX) * alpha;
      trueY += (targetY - trueY) * alpha;

      // 1) KF Predict step: F * x, F * P * F^T + Q
      const F = new Float64Array([
        1, 0, dt, 0,
        0, 1, 0, dt,
        0, 0, 0.992, 0,
        0, 0, 0, 0.992,
      ]);
      const nx0 = xHat[0] + xHat[2] * dt;
      const nx1 = xHat[1] + xHat[3] * dt;
      xHat[0] = nx0;
      xHat[1] = nx1;
      xHat[2] *= 0.992;
      xHat[3] *= 0.992;

      const FP = mul4(F, P);
      P = mul4(FP, transpose4(F));
      const qVal = qScale * qScale * dt * 2.2;
      P[0] += qVal * 0.25 * dt * dt;
      P[5] += qVal * 0.25 * dt * dt;
      P[10] += qVal * 1.8;
      P[15] += qVal * 1.8;

      // 2) Noisy sensor measurement update (~18 Hz) unless GPS blackout is active
      measAccum += dt;
      if (measAccum >= 0.055) {
        measAccum = 0;
        const zx = trueX + randn() * rStd;
        const zy = trueY + randn() * rStd;

        if (!isBlackout) {
          measHistory.push({ x: zx, y: zy, age: 0 });
          if (measHistory.length > 42) measHistory.shift();

          const Rvar = Math.max(4, rStd * rStd);
          // Innovation S = H P H^T + R (top-left 2x2 block of P + R*I)
          const s00 = P[0] + Rvar;
          const s01 = P[1];
          const s10 = P[4];
          const s11 = P[5] + Rvar;
          const det = s00 * s11 - s01 * s10;
          if (Math.abs(det) > 1e-6) {
            const inv00 = s11 / det;
            const inv01 = -s01 / det;
            const inv10 = -s10 / det;
            const inv11 = s00 / det;

            // K = P H^T S^-1 (4x2 matrix stored as 8 entries)
            const K = new Float64Array(8);
            for (let r = 0; r < 4; r += 1) {
              const p0 = P[r * 4 + 0];
              const p1 = P[r * 4 + 1];
              K[r * 2 + 0] = p0 * inv00 + p1 * inv10;
              K[r * 2 + 1] = p0 * inv01 + p1 * inv11;
            }

            const y0 = zx - xHat[0];
            const y1 = zy - xHat[1];
            for (let r = 0; r < 4; r += 1) {
              xHat[r] += K[r * 2 + 0] * y0 + K[r * 2 + 1] * y1;
            }

            // P = (I - K H) P
            const IKH = new Float64Array([
              1 - K[0], -K[1], 0, 0,
              -K[2], 1 - K[3], 0, 0,
              -K[4], -K[5], 1, 0,
              -K[6], -K[7], 0, 1,
            ]);
            P = mul4(IKH, P);
          }

          const rawErr = Math.hypot(zx - trueX, zy - trueY);
          const kfErr = Math.hypot(xHat[0] - trueX, xHat[1] - trueY);
          rawErrors.push(rawErr);
          kfErrors.push(kfErr);
          if (rawErrors.length > 50) rawErrors.shift();
          if (kfErrors.length > 50) kfErrors.shift();
        }
      }

      truthTrail.push({ x: trueX, y: trueY });
      kfTrail.push({ x: xHat[0], y: xHat[1] });
      if (truthTrail.length > 130) truthTrail.shift();
      if (kfTrail.length > 130) kfTrail.shift();
      measHistory.forEach((m) => {
        m.age += dt;
      });

      // Render light blueprint canvas
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      // Precision grid
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < width; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      // Ground truth trajectory (crisp dashed slate)
      if (truthTrail.length > 1) {
        ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        truthTrail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Noisy sensor measurements (amber dots)
      measHistory.forEach((m) => {
        const fade = Math.max(0.12, 1 - m.age / 2.2);
        ctx.fillStyle = `rgba(217, 119, 6, ${fade * 0.8})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      });

      // KF estimated trajectory (bold cobalt blue)
      if (kfTrail.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#0284c7';
        ctx.shadowColor = 'rgba(2, 132, 199, 0.3)';
        ctx.shadowBlur = 6;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        kfTrail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.restore();
      }

      // 2-sigma Position Covariance Ellipse via exact 2x2 eigendecomposition
      const a = P[0];
      const b = 0.5 * (P[1] + P[4]);
      const d = P[5];
      const trace = a + d;
      const diff = a - d;
      const disc = Math.sqrt(Math.max(0, diff * diff + 4 * b * b));
      const lam1 = Math.max(1, 0.5 * (trace + disc));
      const lam2 = Math.max(1, 0.5 * (trace - disc));
      const angle = 0.5 * Math.atan2(2 * b, diff);
      const rx = Math.min(130, 2 * Math.sqrt(lam1));
      const ry = Math.min(130, 2 * Math.sqrt(lam2));

      ctx.save();
      ctx.translate(xHat[0], xHat[1]);
      ctx.rotate(angle);
      ctx.fillStyle = isBlackout ? 'rgba(225, 29, 72, 0.14)' : 'rgba(2, 132, 199, 0.14)';
      ctx.strokeStyle = isBlackout ? '#e11d48' : '#0284c7';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // True robot pose dot vs KF estimate dot
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(trueX, trueY, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(xHat[0], xHat[1], 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Blackout alert banner inside canvas
      if (isBlackout) {
        ctx.fillStyle = '#e11d48';
        ctx.font = 'bold 11px "IBM Plex Mono", monospace';
        ctx.fillText('! GPS SIGNAL LOST — PURE DEAD-RECKONING PREDICTION', 12, 22);
      }

      hudAccum += dt;
      if (hudAccum > 0.2 && rawErrors.length > 0) {
        hudAccum = 0;
        const avgRaw = rawErrors.reduce((s, v) => s + v, 0) / rawErrors.length;
        const avgKf = kfErrors.reduce((s, v) => s + v, 0) / kfErrors.length;
        const red = avgRaw > 1 ? Math.max(0, Math.round((1 - avgKf / avgRaw) * 100)) : 0;
        setStats({
          rawErr: Number(avgRaw.toFixed(1)),
          kfErr: Number(avgKf.toFixed(1)),
          reduction: red,
        });
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <article className="sim-card hud-frame">
      <div className="sim-card-head">
        <div>
          <div className="sim-code">SIM-03 // 4-STATE KALMAN FILTER &amp; 2σ COVARIANCE</div>
          <h3 className="sim-title">
            {lang === 'zh' ? '卡尔曼滤波状态估计与协方差椭圆' : '2D Kalman Filter State Estimation'}
          </h3>
          <p className="sim-desc">
            {lang === 'zh'
              ? '实时融合噪声 GPS 观测与运动模型，绘制 2σ 不确定性椭圆；支持一键模拟传感器丢包。'
              : 'Fuses noisy sensor observations with kinematic prediction, rendering the live 2σ covariance ellipse and GPS blackout behavior.'}
          </p>
        </div>
        <div className="sim-metrics">
          <div className="sim-metric amber">
            <span>{lang === 'zh' ? '观测误差' : 'RAW RMSE'}</span>
            <span>{stats.rawErr} px</span>
          </div>
          <div className="sim-metric">
            <span>{lang === 'zh' ? 'KF 误差' : 'KF RMSE'}</span>
            <span>{stats.kfErr} px</span>
          </div>
          <div className="sim-metric emerald">
            <span>{lang === 'zh' ? '降噪增益' : 'REDUCTION'}</span>
            <span>-{stats.reduction}%</span>
          </div>
        </div>
      </div>

      <div className="sim-canvas-box">
        <canvas ref={canvasRef} />
        <div className="sim-canvas-hint">
          {lang === 'zh'
            ? '悬停画布引导机器人运动 · 灰虚线: 真值 · 琥珀点: 噪声观测 · 蓝圈: 2σ 协方差'
            : 'Hover canvas to steer robot · Dashed: Truth · Amber: Noisy GPS · Blue: KF + 2σ Ellipse'}
        </div>
      </div>

      <div className="sim-toolbar">
        <div className="sim-controls-group">
          <label className="sim-inline-slider">
            <span>{lang === 'zh' ? `观测噪声 R (${noiseR})` : `Noise R (${noiseR})`}</span>
            <input
              type="range"
              className="hud-range"
              min={6}
              max={60}
              value={noiseR}
              onChange={(e) => setNoiseR(Number(e.target.value))}
            />
          </label>
          <label className="sim-inline-slider">
            <span>{lang === 'zh' ? `过程噪声 Q (${noiseQ})` : `Noise Q (${noiseQ})`}</span>
            <input
              type="range"
              className="hud-range"
              min={4}
              max={40}
              value={noiseQ}
              onChange={(e) => setNoiseQ(Number(e.target.value))}
            />
          </label>
        </div>
        <div className="sim-btn-row">
          <button
            type="button"
            className={`sim-btn ${blackout ? 'danger-active' : ''}`}
            onClick={() => setBlackout((b) => !b)}
          >
            {blackout
              ? lang === 'zh'
                ? '恢复传感器信号'
                : 'Restore GPS'
              : lang === 'zh'
                ? '模拟传感器丢包'
                : 'Simulate GPS Blackout'}
          </button>
        </div>
      </div>
    </article>
  );
}
