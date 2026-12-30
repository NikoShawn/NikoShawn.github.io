import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRobotRig, HAND_GESTURES, JOINT_LIMITS } from './buildRobotRig';
import { solveArmIK } from './solveIK';
import ArmControlsDrawer from './ArmControlsDrawer';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';

const HOME_ANGLES = JOINT_LIMITS.map((j) => j.home);
const PICK_POS = new THREE.Vector3(0.74, 0.14, 0.56);
const DROP_POS = new THREE.Vector3(-0.28, 0.14, 0.78);

export default function ArmLabHero() {
  const { lang } = useLang();
  const copy = PROFILE_DATA.hero;

  const canvasHostRef = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mode, setMode] = useState('track');
  const [isGripping, setIsGripping] = useState(false);
  const [jointAnglesUI, setJointAnglesUI] = useState(HOME_ANGLES);
  const [fingerCurlsUI, setFingerCurlsUI] = useState(HAND_GESTURES.open);
  const [telemetry, setTelemetry] = useState({
    x: 0.42,
    y: 1.18,
    z: 0.58,
    errMm: 1.2,
    gripPct: 6,
  });

  // Mutable simulation state shared with animation loop
  const stateRef = useRef({
    mode: 'track',
    currentAngles: HOME_ANGLES.slice(),
    targetAngles: HOME_ANGLES.slice(),
    currentFingers: HAND_GESTURES.open.slice(),
    targetFingers: HAND_GESTURES.open.slice(),
    pointerNDC: new THREE.Vector2(0.18, 0.12),
    pointerTarget: new THREE.Vector3(0.55, 1.15, 0.62),
    holdingGrip: false,
    isOrbiting: false,
    demoTime: 0,
    cubeAttached: false,
    resetCameraRequested: false,
  });

  const handleChangeMode = useCallback((nextMode) => {
    setMode(nextMode);
    stateRef.current.mode = nextMode;
    if (nextMode === 'home') {
      stateRef.current.targetAngles = HOME_ANGLES.slice();
      stateRef.current.targetFingers = HAND_GESTURES.open.slice();
    } else if (nextMode === 'demo') {
      stateRef.current.demoTime = 0;
    } else if (nextMode === 'track') {
      stateRef.current.targetFingers = HAND_GESTURES.open.slice();
    }
  }, []);

  const handleJointChange = useCallback((idx, rad) => {
    stateRef.current.mode = 'manual';
    setMode('manual');
    const next = stateRef.current.targetAngles.slice();
    next[idx] = rad;
    stateRef.current.targetAngles = next;
    setJointAnglesUI(next);
  }, []);

  const handleFingerChange = useCallback((idx, val) => {
    const next = stateRef.current.targetFingers.slice();
    next[idx] = val;
    stateRef.current.targetFingers = next;
    setFingerCurlsUI(next);
  }, []);

  const handleMasterGripChange = useCallback((val) => {
    const next = [val * 0.9, val, val, val, val];
    stateRef.current.targetFingers = next;
    setFingerCurlsUI(next);
  }, []);

  const handleApplyGesture = useCallback((gestureKey) => {
    const preset = HAND_GESTURES[gestureKey] || HAND_GESTURES.open;
    stateRef.current.targetFingers = preset.slice();
    setFingerCurlsUI(preset.slice());
  }, []);

  const handleResetView = useCallback(() => {
    stateRef.current.resetCameraRequested = true;
    stateRef.current.pointerNDC.set(0.18, 0.12);
    if (stateRef.current.mode === 'manual') {
      handleChangeMode('track');
    }
  }, [handleChangeMode]);

  const handleGripStart = useCallback(() => {
    stateRef.current.holdingGrip = true;
    setIsGripping(true);
  }, []);

  const handleGripEnd = useCallback(() => {
    stateRef.current.holdingGrip = false;
    setIsGripping(false);
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return undefined;

    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf2f6fb, 0.05);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 40);
    const defaultCamPos = new THREE.Vector3(1.85, 1.85, 3.15);
    const defaultCamTarget = new THREE.Vector3(-0.32, 0.92, 0.05);
    camera.position.copy(defaultCamPos);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    // Studio PBR environment reflections (zero external HDRI fetch)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // Daylight Robotics Showroom Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbe4f0, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.SpotLight(0xffffff, 16, 18, Math.PI / 4, 0.55, 1.1);
    keyLight.position.set(2.8, 4.8, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const cyanRim = new THREE.PointLight(0x38bdf8, 4.0, 12, 1.4);
    cyanRim.position.set(-2.2, 2.2, -1.6);
    scene.add(cyanRim);

    const warmFill = new THREE.PointLight(0xfbbf24, 2.2, 10, 1.5);
    warmFill.position.set(2.1, 1.0, -1.4);
    scene.add(warmFill);

    // Light Architectural Studio Floor & CAD Polar Grid
    const floorGroup = new THREE.Group();
    const floorPlane = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 64),
      new THREE.MeshStandardMaterial({
        color: 0xe8eef5,
        metalness: 0.06,
        roughness: 0.75,
      }),
    );
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.receiveShadow = true;
    floorGroup.add(floorPlane);

    const polarGrid = new THREE.PolarGridHelper(3.4, 12, 6, 72, 0x0284c7, 0x94a3b8);
    polarGrid.position.y = 0.003;
    polarGrid.material.opacity = 0.28;
    polarGrid.material.transparent = true;
    floorGroup.add(polarGrid);

    // Pick & Drop Target Pads on lab table
    const padMatPick = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    const padMatDrop = new THREE.MeshBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    const padGeo = new THREE.RingGeometry(0.11, 0.135, 32);

    const pickPad = new THREE.Mesh(padGeo, padMatPick);
    pickPad.rotation.x = -Math.PI / 2;
    pickPad.position.set(PICK_POS.x, 0.006, PICK_POS.z);
    floorGroup.add(pickPad);

    const dropPad = new THREE.Mesh(padGeo, padMatDrop);
    dropPad.rotation.x = -Math.PI / 2;
    dropPad.position.set(DROP_POS.x, 0.006, DROP_POS.z);
    floorGroup.add(dropPad);

    scene.add(floorGroup);

    // Ambient floating lab telemetry particles
    const pCount = 90;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 3.4;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = 0.25 + Math.random() * 2.4;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x0284c7,
      size: 0.022,
      transparent: true,
      opacity: 0.22,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Build 7-DOF Arm + 5-Finger Dexterous Hand
    const rig = buildRobotRig();
    // Slightly right of center on desktop so hero card sits cleanly on the left
    const updateRigOffset = (w) => {
      rig.root.position.set(w > 900 ? 0.48 : 0, 0, 0);
      floorGroup.position.x = rig.root.position.x;
    };
    updateRigOffset(width);
    scene.add(rig.root);

    // Anodized cobalt interactive cube for Pick & Place demo
    const cubeMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.35,
      metalness: 0.35,
      roughness: 0.22,
    });
    const demoCube = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), cubeMat);
    demoCube.castShadow = true;
    demoCube.position.set(rig.root.position.x + PICK_POS.x, 0.06, PICK_POS.z);
    scene.add(demoCube);

    // Holographic pointer target reticle
    const reticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.068, 32),
      new THREE.MeshBasicMaterial({ color: 0x0284c7, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
    );
    const coreDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xd97706 }),
    );
    reticle.add(outerRing, coreDot);
    scene.add(reticle);

    // OrbitControls — disable wheel zoom so page scroll is never trapped!
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultCamTarget);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.rotateSpeed = 0.65;

    controls.addEventListener('start', () => {
      stateRef.current.isOrbiting = true;
    });
    controls.addEventListener('end', () => {
      stateRef.current.isOrbiting = false;
    });

    // Pointer tracking & hold-to-grip events
    let holdTimer = null;
    const onPointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      stateRef.current.pointerNDC.set(
        THREE.MathUtils.clamp(nx, -1, 1),
        THREE.MathUtils.clamp(ny, -1, 1),
      );
    };

    const onPointerDown = (e) => {
      if (e.button !== 0) return;
      clearTimeout(holdTimer);
      holdTimer = window.setTimeout(() => {
        stateRef.current.holdingGrip = true;
        setIsGripping(true);
      }, 170);
    };

    const onPointerUp = () => {
      clearTimeout(holdTimer);
      if (stateRef.current.holdingGrip) {
        stateRef.current.holdingGrip = false;
        setIsGripping(false);
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        stateRef.current.resetCameraRequested = true;
      } else if (e.code === 'Space' && document.activeElement === document.body) {
        e.preventDefault();
        stateRef.current.holdingGrip = true;
        setIsGripping(true);
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        stateRef.current.holdingGrip = false;
        setIsGripping(false);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // ResizeObserver for crisp layout
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      updateRigOffset(rect.width);
    });
    ro.observe(host);

    // Pause WebGL loop when hero is scrolled out of view
    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(host);

    const clock = new THREE.Clock();
    const desiredTarget = new THREE.Vector3();
    const eeWorld = new THREE.Vector3();
    let uiTimer = 0;
    let rafId = 0;

    function detachCubeToWorld(pos) {
      if (stateRef.current.cubeAttached) {
        scene.attach(demoCube);
        stateRef.current.cubeAttached = false;
      }
      demoCube.position.copy(pos);
      demoCube.rotation.set(0, 0, 0);
    }

    function attachCubeToHand() {
      if (!stateRef.current.cubeAttached) {
        rig.graspMount.attach(demoCube);
        demoCube.position.set(0, 0, 0);
        stateRef.current.cubeAttached = true;
      }
    }

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!isVisible) return;

      const st = stateRef.current;
      const elapsed = clock.elapsedTime;
      const baseX = rig.root.position.x;

      if (st.resetCameraRequested) {
        camera.position.lerp(defaultCamPos, 1 - Math.exp(-8 * dt));
        controls.target.lerp(defaultCamTarget, 1 - Math.exp(-8 * dt));
        if (camera.position.distanceTo(defaultCamPos) < 0.02) {
          st.resetCameraRequested = false;
        }
      }

      controls.update();
      particles.rotation.y += dt * 0.04;

      let solveErr = 0.001;

      if (st.mode === 'track') {
        detachCubeToWorld(new THREE.Vector3(baseX + PICK_POS.x, 0.06, PICK_POS.z));
        // Map normalized pointer into a graceful reachable 3D shell in front of robot
        const az = st.pointerNDC.x * 1.05;
        const radius = 0.92 - 0.14 * Math.abs(st.pointerNDC.x);
        const y = THREE.MathUtils.clamp(1.06 + st.pointerNDC.y * 0.52, 0.44, 1.62);
        desiredTarget.set(
          baseX + Math.sin(az) * radius,
          y,
          Math.cos(az) * radius * 0.85,
        );
        st.pointerTarget.lerp(desiredTarget, 1 - Math.exp(-10 * dt));

        const solved = solveArmIK(rig, st.currentAngles, st.pointerTarget, {
          iterations: 10,
          damping: 0.58,
          j7Target: -st.pointerNDC.x * 0.65,
        });
        st.targetAngles = solved.angles;
        solveErr = solved.error;

        reticle.visible = true;
        reticle.position.copy(st.pointerTarget);
        reticle.lookAt(camera.position);
        outerRing.rotation.z = elapsed * 1.4;
      } else if (st.mode === 'demo') {
        reticle.visible = true;
        st.demoTime = (st.demoTime + dt) % 9.2;
        const t = st.demoTime;
        const pPick = new THREE.Vector3(baseX + PICK_POS.x, 0.2, PICK_POS.z);
        const pPickHigh = new THREE.Vector3(baseX + PICK_POS.x, 0.72, PICK_POS.z);
        const pMid = new THREE.Vector3(baseX, 1.18, 0.72);
        const pDropHigh = new THREE.Vector3(baseX + DROP_POS.x, 0.72, DROP_POS.z);
        const pDrop = new THREE.Vector3(baseX + DROP_POS.x, 0.2, DROP_POS.z);

        if (t < 1.2) {
          detachCubeToWorld(new THREE.Vector3(baseX + PICK_POS.x, 0.06, PICK_POS.z));
          desiredTarget.lerpVectors(pMid, pPickHigh, t / 1.2);
          st.targetFingers = HAND_GESTURES.open.slice();
        } else if (t < 2.1) {
          desiredTarget.lerpVectors(pPickHigh, pPick, (t - 1.2) / 0.9);
          st.targetFingers = HAND_GESTURES.open.slice();
        } else if (t < 2.9) {
          desiredTarget.copy(pPick);
          st.targetFingers = HAND_GESTURES.grip.slice();
          if (t > 2.45) attachCubeToHand();
        } else if (t < 3.9) {
          attachCubeToHand();
          desiredTarget.lerpVectors(pPick, pPickHigh, (t - 2.9) / 1.0);
          st.targetFingers = HAND_GESTURES.grip.slice();
        } else if (t < 5.3) {
          attachCubeToHand();
          const u = (t - 3.9) / 1.4;
          desiredTarget.lerpVectors(pPickHigh, pDropHigh, u);
          desiredTarget.y += Math.sin(u * Math.PI) * 0.45;
          st.targetFingers = HAND_GESTURES.grip.slice();
        } else if (t < 6.2) {
          attachCubeToHand();
          desiredTarget.lerpVectors(pDropHigh, pDrop, (t - 5.3) / 0.9);
          st.targetFingers = HAND_GESTURES.grip.slice();
        } else if (t < 7.0) {
          desiredTarget.copy(pDrop);
          st.targetFingers = HAND_GESTURES.open.slice();
          if (t > 6.45) {
            detachCubeToWorld(new THREE.Vector3(baseX + DROP_POS.x, 0.06, DROP_POS.z));
          }
        } else if (t < 8.1) {
          desiredTarget.lerpVectors(pDrop, pDropHigh, (t - 7.0) / 1.1);
          st.targetFingers = HAND_GESTURES.open.slice();
        } else {
          desiredTarget.lerpVectors(pDropHigh, pMid, (t - 8.1) / 1.1);
          st.targetFingers = HAND_GESTURES.open.slice();
        }

        st.pointerTarget.lerp(desiredTarget, 1 - Math.exp(-9 * dt));
        const solved = solveArmIK(rig, st.currentAngles, st.pointerTarget, {
          iterations: 12,
          damping: 0.62,
          j7Target: 0,
        });
        st.targetAngles = solved.angles;
        solveErr = solved.error;

        reticle.position.copy(st.pointerTarget);
        reticle.lookAt(camera.position);
      } else if (st.mode === 'wave') {
        reticle.visible = false;
        detachCubeToWorld(new THREE.Vector3(baseX + PICK_POS.x, 0.06, PICK_POS.z));
        st.targetAngles = [
          0.12,
          -0.22,
          0.15,
          0.52 + Math.sin(elapsed * 4.5) * 0.22,
          Math.sin(elapsed * 4.5) * 0.48,
          0.25 + Math.cos(elapsed * 4.5) * 0.24,
          Math.sin(elapsed * 4.5) * 0.35,
        ];
        st.targetFingers = [
          0.15,
          0.08 + Math.max(0, Math.sin(elapsed * 6)) * 0.14,
          0.06 + Math.max(0, Math.sin(elapsed * 6 + 0.4)) * 0.14,
          0.08 + Math.max(0, Math.sin(elapsed * 6 + 0.8)) * 0.14,
          0.12 + Math.max(0, Math.sin(elapsed * 6 + 1.2)) * 0.16,
        ];
      } else {
        reticle.visible = false;
        detachCubeToWorld(new THREE.Vector3(baseX + PICK_POS.x, 0.06, PICK_POS.z));
      }

      // Hold-to-grip overrides fingers smoothly outside autonomous demo
      const desiredFingers =
        st.holdingGrip && st.mode !== 'demo' ? HAND_GESTURES.grip : st.targetFingers;

      // Exponential servo smoothing for all 7 joints & 5 fingers
      const jointAlpha = 1 - Math.exp(-12 * dt);
      const fingerAlpha = 1 - Math.exp(-14 * dt);
      for (let i = 0; i < 7; i += 1) {
        st.currentAngles[i] += (st.targetAngles[i] - st.currentAngles[i]) * jointAlpha;
      }
      for (let i = 0; i < 5; i += 1) {
        st.currentFingers[i] += (desiredFingers[i] - st.currentFingers[i]) * fingerAlpha;
      }

      rig.applyJointAngles(st.currentAngles);
      rig.applyFingerCurls(st.currentFingers);
      rig.root.updateMatrixWorld(true);
      rig.eeAnchor.getWorldPosition(eeWorld);

      renderer.render(scene, camera);

      // Throttle React HUD telemetry updates to ~12 Hz for buttery React perf
      uiTimer += dt;
      if (uiTimer > 0.085) {
        uiTimer = 0;
        const avgGrip = Math.round(
          (st.currentFingers.reduce((a, b) => a + b, 0) / 5) * 100,
        );
        setTelemetry({
          x: Number((eeWorld.x - baseX).toFixed(2)),
          y: Number(eeWorld.y.toFixed(2)),
          z: Number(eeWorld.z.toFixed(2)),
          errMm: Number((solveErr * 1000).toFixed(1)),
          gripPct: avgGrip,
        });
        if (st.mode !== 'manual') {
          setJointAnglesUI(st.currentAngles.slice());
        }
        if (st.holdingGrip || st.mode === 'demo' || st.mode === 'wave') {
          setFingerCurlsUI(st.currentFingers.slice());
        }
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(holdTimer);
      ro.disconnect();
      io.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section className="arm-hero" id="arm-lab" aria-label="3D Robotic Arm Laboratory">
      <div className="arm-canvas-wrap" ref={canvasHostRef} />
      <div className="hero-scanline" aria-hidden="true" />

      <div className="hero-overlay">
        <div className="hero-main-row">
          <div className="hero-identity hud-frame">
            <div className="hero-badge">
              <span>◆</span>
              <span>{copy.badge[lang]}</span>
            </div>
            <h1 className="hero-title">{copy.titlePrimary[lang]}</h1>
            <div className="hero-subname">{copy.titleSecondary[lang]}</div>
            <p className="hero-desc">{copy.subtitle[lang]}</p>

            <div className="hero-cta-row">
              <a className="btn-signal" href="#algo-lab">
                <span>▶</span>
                <span>{copy.ctaPrimary[lang]}</span>
              </a>
              <a className="btn-ghost" href="#research">
                <span>{copy.ctaSecondary[lang]}</span>
                <span>↗</span>
              </a>
            </div>

            <div className="telemetry-strip" aria-label="End effector telemetry">
              <div className="telemetry-cell">
                <span className="telemetry-label">EE POS [X,Y,Z]</span>
                <span className="telemetry-val">
                  {telemetry.x}, {telemetry.y}, {telemetry.z}m
                </span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">IK RESIDUAL</span>
                <span className="telemetry-val">{telemetry.errMm} mm</span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">HAND GRIP</span>
                <span className="telemetry-val">{telemetry.gripPct}% · 7+5 DOF</span>
              </div>
            </div>
          </div>

          <ArmControlsDrawer
            open={drawerOpen}
            onToggleOpen={() => setDrawerOpen((v) => !v)}
            mode={mode}
            onChangeMode={handleChangeMode}
            jointAngles={jointAnglesUI}
            onJointChange={handleJointChange}
            fingerCurls={fingerCurlsUI}
            onFingerChange={handleFingerChange}
            onMasterGripChange={handleMasterGripChange}
            onApplyGesture={handleApplyGesture}
            onResetView={handleResetView}
            isGripping={isGripping}
            onGripStart={handleGripStart}
            onGripEnd={handleGripEnd}
          />
        </div>

        <div className="hero-bottom-bar">
          <div className="hero-guide-pill">
            <span className="hero-guide-dot" />
            <span>{copy.guide[lang]}</span>
          </div>
          <div className="hero-mode-tag">
            <span>MODE // {copy.modes[mode][lang]}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
