# 佘弘杰 Shawn (NikoShawn) · Robotics & Knowledge Graph Lab

Personal interactive robotics website deployed on GitHub Pages (`https://nikoshawn.github.io/`).

## Highlights / 站点特性

- **3D 7-DOF Robotic Arm + 5-Finger Dexterous Hand Lab** (`Three.js` + `RoomEnvironment` PBR + Iterative Damped CCD Inverse Kinematics)
  - Real-time pointer tracking, press-and-hold 5-finger grasping, 360° orbit inspection, autonomous Pick-and-Place cube demo, and a collapsible 7-joint + 5-finger HUD control drawer.
- **Live Browser Robotics Algorithm Workbench** (Retina Canvas + IntersectionObserver auto-pause)
  - Multi-UAV Cooperative Coverage & Artificial Potential Field Obstacle Avoidance
  - Interactive `A*` vs. `Dijkstra` Grid Motion Planner + Trajectory Shortcut Smoothing
  - 2D Mobile Robot Kalman Filter State Estimation with Live 2σ Covariance Ellipse & GPS Blackout Test
- **Bilingual (`中文 / EN`)** personal research showcase, resume timeline, and contact hub.

## Development / 本地开发与构建

The source code lives in `app/`. Running `npm run build` compiles the Vite production bundle and copies static assets (`index.html`, `404.html`, `assets/`, `favicon.svg`) into the repository root so GitHub Pages serves directly from `main`.

```bash
cd app
npm install
npm run dev      # Local dev server
npm run build    # Build production static site to repository root
```
