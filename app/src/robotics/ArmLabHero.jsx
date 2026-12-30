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

const OBJECT_SPECS = [
  {
    id: 'cube',
    colorHex: 0x0284c7,
    emissiveHex: 0x0369a1,
    homePos: new THREE.Vector3(0.74, 0.055, 0.36),
    halfH: 0.055,
    grip: [0.84, 0.9, 0.92, 0.93, 0.93],
  },
  {
    id: 'prism',
    colorHex: 0xd97706,
    emissiveHex: 0xb45309,
    homePos: new THREE.Vector3(0.6, 0.06, 0.66),
    halfH: 0.06,
    grip: [0.86, 0.92, 0.94, 0.94, 0.94],
  },
  {
    id: 'core',
    colorHex: 0x059669,
    emissiveHex: 0x047857,
    homePos: new THREE.Vector3(0.3, 0.06, 0.84),
    halfH: 0.06,
    grip: [0.82, 0.88, 0.9, 0.9, 0.9],
  },
];

const DROP_ZONES = {
  zoneA: new THREE.Vector3(-0.12, 0, 0.78),
  zoneB: new THREE.Vector3(-0.38, 0, 0.56),
  custom: new THREE.Vector3(-0.24, 0, 0.68),
};

const PHASE_DURATIONS = {
  approach: 0.82,
  grasp: 0.92,
  transport: 1.32,
  release: 0.92,
  retract: 0.72,
};

function smoothstep(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

export default function ArmLabHero() {
  const { lang } = useLang();
  const copy = PROFILE_DATA.hero;
  const graspCopy = copy.grasp;

  const canvasHostRef = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mode, setMode] = useState('track');
  const [isGripping, setIsGripping] = useState(false);
  const [selectedObjId, setSelectedObjId] = useState('cube');
  const [dropZone, setDropZone] = useState('zoneA');
  const [hasCustomZone, setHasCustomZone] = useState(false);
  const [graspPhase, setGraspPhase] = useState('idle');
  const [jointAnglesUI, setJointAnglesUI] = useState(HOME_ANGLES);
  const [fingerCurlsUI, setFingerCurlsUI] = useState(HAND_GESTURES.open);
  const [telemetry, setTelemetry] = useState({
    x: 0.42,
    y: 1.18,
    z: 0.58,
    errMm: 1.2,
    gripPct: 6,
  });

  // Mutable simulation state shared with Three.js loop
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
    resetCameraRequested: false,
    dropZone: 'zoneA',
    customZonePos: DROP_ZONES.custom.clone(),
    hasCustomZone: false,
    activeTask: null,
    autoStepIdx: 0,
    autoCooldown: 0.3,
    hoveredObjId: null,
    dispatchGrasp: null,
    resetWorkcell: null,
  });

  const handleChangeMode = useCallback((nextMode) => {
    setMode(nextMode);
    stateRef.current.mode = nextMode;
    if (nextMode === 'home') {
      stateRef.current.activeTask = null;
      setGraspPhase('idle');
      stateRef.current.targetAngles = HOME_ANGLES.slice();
      stateRef.current.targetFingers = HAND_GESTURES.open.slice();
    } else if (nextMode === 'demo') {
      stateRef.current.autoCooldown = 0.15;
    } else if (nextMode === 'track') {
      stateRef.current.activeTask = null;
      setGraspPhase('idle');
      stateRef.current.targetFingers = HAND_GESTURES.open.slice();
    } else if (nextMode === 'grasp') {
      stateRef.current.targetFingers = HAND_GESTURES.open.slice();
      if (!stateRef.current.activeTask) {
        setGraspPhase('idle');
      }
    }
  }, []);

  const handleSelectZone = useCallback((zoneKey) => {
    stateRef.current.dropZone = zoneKey;
    setDropZone(zoneKey);
  }, []);

  const handlePickObject = useCallback((objId) => {
    setSelectedObjId(objId);
    if (stateRef.current.mode !== 'grasp') {
      setMode('grasp');
      stateRef.current.mode = 'grasp';
    }
    if (stateRef.current.dispatchGrasp) {
      stateRef.current.dispatchGrasp(objId, stateRef.current.dropZone);
    }
  }, []);

  const handleResetWorkcell = useCallback(() => {
    if (stateRef.current.resetWorkcell) {
      stateRef.current.resetWorkcell();
    }
    setGraspPhase('idle');
  }, []);

  const handleJointChange = useCallback((idx, rad) => {
    stateRef.current.mode = 'manual';
    stateRef.current.activeTask = null;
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
    const defaultCamPos = new THREE.Vector3(1.72, 2.32, 3.72);
    const defaultCamTarget = new THREE.Vector3(-0.16, 0.36, 0.28);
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

    // Build 7-DOF Arm + 5-Finger Dexterous Hand
    const rig = buildRobotRig();
    scene.add(rig.root);

    // Workcell group locked to robot base coordinates (eliminates resize offset drift)
    const workcellGroup = new THREE.Group();
    scene.add(workcellGroup);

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
    workcellGroup.add(floorPlane);

    const polarGrid = new THREE.PolarGridHelper(3.4, 12, 6, 72, 0x0284c7, 0x94a3b8);
    polarGrid.position.y = 0.003;
    polarGrid.material.opacity = 0.28;
    polarGrid.material.transparent = true;
    workcellGroup.add(polarGrid);

    const updateRigOffset = (w) => {
      const offsetX = w > 900 ? 0.48 : 0;
      rig.root.position.set(offsetX, 0, 0);
      workcellGroup.position.set(offsetX, 0, 0);
    };
    updateRigOffset(width);

    // Helper for double precision landing rings
    function createZoneRing(colorHex, pos, radius = 0.125) {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.86, radius, 36),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
      );
      outer.rotation.x = -Math.PI / 2;
      const inner = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.42, radius * 0.5, 32),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
      );
      inner.rotation.x = -Math.PI / 2;
      g.add(outer, inner);
      g.position.set(pos.x, 0.006, pos.z);
      workcellGroup.add(g);
      return g;
    }

    // Target drop zone rings (Zone A, Zone B, Custom Spot)
    const zoneRings = {
      zoneA: createZoneRing(0x0284c7, DROP_ZONES.zoneA, 0.135),
      zoneB: createZoneRing(0xd97706, DROP_ZONES.zoneB, 0.135),
      custom: createZoneRing(0x059669, DROP_ZONES.custom, 0.135),
    };
    zoneRings.custom.visible = false;

    // 3 Selectable 3D Workpieces + Supply Pads
    const workpieces = {};
    const clickableMeshes = [];

    OBJECT_SPECS.forEach((spec) => {
      // Subtle supply pad ring
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(0.085, 0.1, 28),
        new THREE.MeshBasicMaterial({ color: spec.colorHex, transparent: true, opacity: 0.36, side: THREE.DoubleSide }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(spec.homePos.x, 0.005, spec.homePos.z);
      workcellGroup.add(pad);

      let geo;
      if (spec.id === 'cube') {
        geo = new THREE.BoxGeometry(0.105, 0.105, 0.105);
      } else if (spec.id === 'prism') {
        geo = new THREE.CylinderGeometry(0.054, 0.054, 0.115, 6);
      } else {
        geo = new THREE.DodecahedronGeometry(0.062, 0);
      }

      const mat = new THREE.MeshStandardMaterial({
        color: spec.colorHex,
        emissive: spec.emissiveHex,
        emissiveIntensity: 0.25,
        metalness: 0.32,
        roughness: 0.22,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.copy(spec.homePos);
      mesh.userData.workpieceId = spec.id;
      workcellGroup.add(mesh);
      clickableMeshes.push(mesh);

      workpieces[spec.id] = {
        ...spec,
        mesh,
        mat,
        restPos: spec.homePos.clone(),
        attached: false,
      };
    });

    // Hover highlight ring for interactive 3D object selection
    const hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.105, 0.128, 36),
      new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    workcellGroup.add(hoverRing);

    // 3D MoveIt-style Planned Trajectory Preview Line (dashed arc)
    const trajGeo = new THREE.BufferGeometry();
    const trajPts = new Float32Array(42 * 3);
    trajGeo.setAttribute('position', new THREE.BufferAttribute(trajPts, 3));
    const trajMat = new THREE.LineDashedMaterial({
      color: 0x0284c7,
      dashSize: 0.045,
      gapSize: 0.03,
      transparent: true,
      opacity: 0.78,
    });
    const trajLine = new THREE.Line(trajGeo, trajMat);
    trajLine.visible = false;
    workcellGroup.add(trajLine);

    function updateTrajectoryPreview(src, dst) {
      const pts = [];
      const pickHoverY = Math.max(0.62, src.y + 0.42);
      const dropHoverY = Math.max(0.62, dst.y + 0.42);
      const p0 = new THREE.Vector3(src.x, src.y + 0.11, src.z);
      const p1 = new THREE.Vector3(src.x, pickHoverY, src.z);
      const p2 = new THREE.Vector3(
        (src.x + dst.x) * 0.5,
        Math.max(pickHoverY, dropHoverY) + 0.24,
        (src.z + dst.z) * 0.5,
      );
      const p3 = new THREE.Vector3(dst.x, dropHoverY, dst.z);
      const p4 = new THREE.Vector3(dst.x, dst.y + 0.11, dst.z);

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);
      const sampled = curve.getPoints(41);
      const attr = trajGeo.getAttribute('position');
      for (let i = 0; i < sampled.length; i += 1) {
        attr.setXYZ(i, sampled[i].x, sampled[i].y, sampled[i].z);
        pts.push(sampled[i]);
      }
      attr.needsUpdate = true;
      trajLine.computeLineDistances();
      trajLine.visible = true;
    }

    // Ambient subtle studio particles
    const pCount = 70;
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

    // Helper: safely detach any held workpiece so nothing ever floats mid-air
    function settleAnyAttachedObject(snapToDest = true) {
      const task = stateRef.current.activeTask;
      Object.values(workpieces).forEach((wp) => {
        if (wp.attached) {
          workcellGroup.attach(wp.mesh);
          wp.attached = false;
          const targetRest = snapToDest && task && task.objId === wp.id ? task.dstPos : wp.restPos;
          wp.restPos.copy(targetRest);
          wp.mesh.position.copy(targetRest);
          wp.mesh.rotation.set(0, 0, 0);
        }
      });
    }

    function computeStackY(targetXZ, excludeId, halfH) {
      let count = 0;
      Object.values(workpieces).forEach((wp) => {
        if (wp.id === excludeId || wp.attached) return;
        const d = Math.hypot(wp.restPos.x - targetXZ.x, wp.restPos.z - targetXZ.z);
        if (d < 0.09) count += 1;
      });
      return halfH + count * 0.106;
    }

    function settleStackAbove(pickedPos, pickedId) {
      // If any other workpiece was stacked directly above the picked one, drop it cleanly
      const above = Object.values(workpieces)
        .filter((wp) => wp.id !== pickedId && !wp.attached)
        .filter((wp) => Math.hypot(wp.restPos.x - pickedPos.x, wp.restPos.z - pickedPos.z) < 0.09 && wp.restPos.y > pickedPos.y + 0.04)
        .sort((a, b) => a.restPos.y - b.restPos.y);
      above.forEach((wp) => {
        wp.restPos.y = Math.max(wp.halfH, wp.restPos.y - 0.106);
        wp.mesh.position.copy(wp.restPos);
      });
    }

    function dispatchGrasp(objId, zoneKey, explicitDstPos = null) {
      const wp = workpieces[objId];
      if (!wp) return;

      settleAnyAttachedObject(true);

      const srcPos = wp.restPos.clone();
      let dstXZ;
      if (explicitDstPos) {
        dstXZ = explicitDstPos.clone();
      } else if (zoneKey === 'custom') {
        dstXZ = stateRef.current.customZonePos.clone();
      } else {
        dstXZ = (DROP_ZONES[zoneKey] || DROP_ZONES.zoneA).clone();
      }

      // If object is already sitting right on that target zone, return it cleanly to its home supply pad!
      const alreadyAtDst = Math.hypot(srcPos.x - dstXZ.x, srcPos.z - dstXZ.z) < 0.09;
      if (alreadyAtDst && !explicitDstPos) {
        dstXZ = wp.homePos.clone();
      }

      const dstY = computeStackY(dstXZ, objId, wp.halfH);
      const dstPos = new THREE.Vector3(dstXZ.x, dstY, dstXZ.z);

      stateRef.current.activeTask = {
        objId,
        srcPos,
        dstPos,
        phase: 'approach',
        t: 0,
        attachedInTask: false,
        settledAbove: false,
      };
      setSelectedObjId(objId);
      setGraspPhase('approach');
      updateTrajectoryPreview(srcPos, dstPos);
    }

    function resetWorkcell() {
      stateRef.current.activeTask = null;
      trajLine.visible = false;
      Object.values(workpieces).forEach((wp) => {
        if (wp.attached) {
          workcellGroup.attach(wp.mesh);
          wp.attached = false;
        }
        wp.restPos.copy(wp.homePos);
        wp.mesh.position.copy(wp.homePos);
        wp.mesh.rotation.set(0, 0, 0);
      });
      stateRef.current.targetFingers = HAND_GESTURES.open.slice();
    }

    stateRef.current.dispatchGrasp = dispatchGrasp;
    stateRef.current.resetWorkcell = resetWorkcell;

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

    // Raycasting for direct 3D object picking & custom floor drop targeting
    const raycaster = new THREE.Raycaster();
    const rayNDC = new THREE.Vector2();
    let downClient = { x: 0, y: 0 };
    let holdTimer = null;

    const getCanvasNDC = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        nx: THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
        ny: THREE.MathUtils.clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1),
      };
    };

    const onPointerMove = (e) => {
      const { nx, ny } = getCanvasNDC(e);
      stateRef.current.pointerNDC.set(nx, ny);

      // Hover highlight check on 3D workpieces
      rayNDC.set(nx, ny);
      raycaster.setFromCamera(rayNDC, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.workpieceId;
        stateRef.current.hoveredObjId = hitId;
        renderer.domElement.style.cursor = 'pointer';
      } else {
        stateRef.current.hoveredObjId = null;
        renderer.domElement.style.cursor = stateRef.current.mode === 'grasp' ? 'crosshair' : 'grab';
      }
    };

    const onPointerDown = (e) => {
      if (e.button !== 0) return;
      downClient = { x: e.clientX, y: e.clientY };
      clearTimeout(holdTimer);
      if (stateRef.current.mode === 'track') {
        holdTimer = window.setTimeout(() => {
          stateRef.current.holdingGrip = true;
          setIsGripping(true);
        }, 170);
      }
    };

    const onPointerUp = (e) => {
      clearTimeout(holdTimer);
      if (stateRef.current.holdingGrip) {
        stateRef.current.holdingGrip = false;
        setIsGripping(false);
      }
      if (e.button !== 0) return;
      const moveDist = Math.hypot(e.clientX - downClient.x, e.clientY - downClient.y);
      if (moveDist > 6) return; // User orbited the camera

      const { nx, ny } = getCanvasNDC(e);
      rayNDC.set(nx, ny);
      raycaster.setFromCamera(rayNDC, camera);

      // 1. Check direct click on any 3D workpiece (works in ANY mode!)
      const objHits = raycaster.intersectObjects(clickableMeshes, false);
      if (objHits.length > 0) {
        const hitId = objHits[0].object.userData.workpieceId;
        if (stateRef.current.mode !== 'grasp') {
          stateRef.current.mode = 'grasp';
          setMode('grasp');
        }
        dispatchGrasp(hitId, stateRef.current.dropZone);
        return;
      }

      // 2. In 'grasp' mode, clicking reachable table floor sets a Custom Drop Spot
      if (stateRef.current.mode === 'grasp') {
        const floorHits = raycaster.intersectObject(floorPlane, false);
        if (floorHits.length > 0) {
          const localPt = workcellGroup.worldToLocal(floorHits[0].point.clone());
          const r = Math.hypot(localPt.x, localPt.z);
          if (r >= 0.4 && r <= 0.98 && localPt.z >= -0.1) {
            stateRef.current.customZonePos.set(localPt.x, 0, localPt.z);
            stateRef.current.dropZone = 'custom';
            stateRef.current.hasCustomZone = true;
            zoneRings.custom.position.set(localPt.x, 0.006, localPt.z);
            zoneRings.custom.visible = true;
            setHasCustomZone(true);
            setDropZone('custom');
          }
        }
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

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      updateRigOffset(rect.width);
    });
    ro.observe(host);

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
    const tempA = new THREE.Vector3();
    const tempB = new THREE.Vector3();
    let uiTimer = 0;
    let rafId = 0;

    // Auto-sort sequence for 'demo' mode
    const autoSequence = [
      { objId: 'cube', zone: 'zoneA' },
      { objId: 'prism', zone: 'zoneB' },
      { objId: 'core', zone: 'zoneA' },
      { objId: 'core', zone: 'home' },
      { objId: 'prism', zone: 'home' },
      { objId: 'cube', zone: 'home' },
    ];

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

      // Update hover highlight ring on 3D workpieces
      if (st.hoveredObjId && workpieces[st.hoveredObjId] && !workpieces[st.hoveredObjId].attached) {
        const hwp = workpieces[st.hoveredObjId];
        hoverRing.visible = true;
        hoverRing.position.set(hwp.restPos.x, 0.009, hwp.restPos.z);
        hoverRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.06);
      } else {
        hoverRing.visible = false;
      }

      // Pulse active drop zone ring when in grasp/demo mode
      Object.entries(zoneRings).forEach(([k, ring]) => {
        if (!ring.visible) return;
        const isActiveZone = (st.mode === 'grasp' || st.mode === 'demo') && st.dropZone === k;
        const s = isActiveZone ? 1.06 + Math.sin(elapsed * 4.5) * 0.05 : 1.0;
        ring.scale.setScalar(s);
      });

      let solveErr = 0.001;

      if (st.mode === 'track') {
        trajLine.visible = false;
        settleAnyAttachedObject(false);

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
      } else if (st.mode === 'grasp' || st.mode === 'demo') {
        // In demo mode, queue next sorting step automatically when idle
        if (st.mode === 'demo' && !st.activeTask) {
          st.autoCooldown -= dt;
          if (st.autoCooldown <= 0) {
            const step = autoSequence[st.autoStepIdx % autoSequence.length];
            st.autoStepIdx += 1;
            if (step.zone === 'home') {
              dispatchGrasp(step.objId, 'zoneA', workpieces[step.objId].homePos);
            } else {
              st.dropZone = step.zone;
              setDropZone(step.zone);
              dispatchGrasp(step.objId, step.zone);
            }
          }
        }

        const task = st.activeTask;
        if (task) {
          const wp = workpieces[task.objId];
          const src = task.srcPos;
          const dst = task.dstPos;
          const pickEE = tempA.set(baseX + src.x, src.y + 0.135, src.z);
          const pickHover = new THREE.Vector3(baseX + src.x, Math.max(0.64, src.y + 0.44), src.z);
          const dropEE = tempB.set(baseX + dst.x, dst.y + 0.135, dst.z);
          const dropHover = new THREE.Vector3(baseX + dst.x, Math.max(0.64, dst.y + 0.44), dst.z);

          task.t += dt;
          const dur = PHASE_DURATIONS[task.phase] || 0.85;
          const u = smoothstep(task.t / dur);

          if (task.phase === 'approach') {
            desiredTarget.lerpVectors(st.pointerTarget, pickHover, Math.min(1, u * 0.45 + 0.12));
            st.targetFingers = HAND_GESTURES.open.slice();
            if (task.t >= dur) {
              task.phase = 'grasp';
              task.t = 0;
              setGraspPhase('grasp');
            }
          } else if (task.phase === 'grasp') {
            if (task.t < dur * 0.55) {
              const dU = smoothstep(task.t / (dur * 0.55));
              desiredTarget.lerpVectors(pickHover, pickEE, dU);
              st.targetFingers = HAND_GESTURES.open.slice();
            } else {
              desiredTarget.copy(pickEE);
              st.targetFingers = wp.grip.slice();
              if (!task.attachedInTask && task.t >= dur * 0.78) {
                rig.graspMount.attach(wp.mesh);
                wp.mesh.position.set(0, 0, 0);
                wp.attached = true;
                task.attachedInTask = true;
                if (!task.settledAbove) {
                  settleStackAbove(src, wp.id);
                  task.settledAbove = true;
                }
              }
            }
            if (task.t >= dur) {
              task.phase = 'transport';
              task.t = 0;
              setGraspPhase('transport');
            }
          } else if (task.phase === 'transport') {
            // Smooth parabolic transport arc from pickEE up & over to dropHover
            desiredTarget.lerpVectors(pickEE, dropHover, u);
            desiredTarget.y += Math.sin(u * Math.PI) * 0.42;
            st.targetFingers = wp.grip.slice();
            if (task.t >= dur) {
              task.phase = 'release';
              task.t = 0;
              setGraspPhase('release');
            }
          } else if (task.phase === 'release') {
            if (task.t < dur * 0.55) {
              const dU = smoothstep(task.t / (dur * 0.55));
              desiredTarget.lerpVectors(dropHover, dropEE, dU);
              st.targetFingers = wp.grip.slice();
            } else {
              desiredTarget.copy(dropEE);
              st.targetFingers = HAND_GESTURES.open.slice();
              if (wp.attached && task.t >= dur * 0.72) {
                workcellGroup.attach(wp.mesh);
                wp.attached = false;
                wp.restPos.copy(dst);
                wp.mesh.position.copy(dst);
                wp.mesh.rotation.set(0, 0, 0);
              }
            }
            if (task.t >= dur) {
              task.phase = 'retract';
              task.t = 0;
              setGraspPhase('retract');
            }
          } else if (task.phase === 'retract') {
            const readyPos = new THREE.Vector3(baseX + 0.14, 0.96, 0.68);
            desiredTarget.lerpVectors(dropEE, readyPos, u);
            st.targetFingers = HAND_GESTURES.open.slice();
            if (task.t >= dur) {
              st.activeTask = null;
              st.autoCooldown = 0.55;
              trajLine.visible = false;
              setGraspPhase('idle');
            }
          }

          st.pointerTarget.lerp(desiredTarget, 1 - Math.exp(-12 * dt));
          const solved = solveArmIK(rig, st.currentAngles, st.pointerTarget, {
            iterations: 12,
            damping: 0.62,
            j7Target: 0,
          });
          st.targetAngles = solved.angles;
          solveErr = solved.error;

          reticle.visible = true;
          reticle.position.copy(st.pointerTarget);
          reticle.lookAt(camera.position);
          outerRing.rotation.z = elapsed * 2.1;
        } else {
          // Attentive idle hover above the workcell ready for the user's next selection
          trajLine.visible = false;
          desiredTarget.set(
            baseX + 0.16 + Math.sin(elapsed * 1.1) * 0.05,
            0.96 + Math.cos(elapsed * 1.4) * 0.03,
            0.66,
          );
          st.pointerTarget.lerp(desiredTarget, 1 - Math.exp(-6 * dt));
          const solved = solveArmIK(rig, st.currentAngles, st.pointerTarget, {
            iterations: 10,
            damping: 0.55,
            j7Target: 0,
          });
          st.targetAngles = solved.angles;
          solveErr = solved.error;
          reticle.visible = false;
        }
      } else if (st.mode === 'wave') {
        reticle.visible = false;
        trajLine.visible = false;
        settleAnyAttachedObject(false);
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
        trajLine.visible = false;
        settleAnyAttachedObject(false);
      }

      const desiredFingers =
        st.holdingGrip && st.mode !== 'demo' && !st.activeTask
          ? HAND_GESTURES.grip
          : st.targetFingers;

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
        if (st.holdingGrip || st.mode === 'demo' || st.mode === 'wave' || st.activeTask) {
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
      trajGeo.dispose();
      trajMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  const showGraspDock = mode === 'grasp' || mode === 'demo';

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

        <div className="hero-bottom-stack">
          {showGraspDock && (
            <div className="grasp-dock" role="region" aria-label={graspCopy.pickLabel[lang]}>
              <div className="grasp-dock-group">
                <span className="grasp-dock-label">{graspCopy.pickLabel[lang]}</span>
                {OBJECT_SPECS.map((spec) => {
                  const objMeta = graspCopy.objects[spec.id];
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      className={`grasp-obj-btn ${selectedObjId === spec.id && graspPhase !== 'idle' ? 'active' : ''}`}
                      onClick={() => handlePickObject(spec.id)}
                    >
                      <span className="grasp-dot" style={{ background: objMeta.color }} />
                      <span>{objMeta[lang]}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grasp-dock-group">
                <span className="grasp-dock-label">{graspCopy.placeLabel[lang]}</span>
                {['zoneA', 'zoneB', ...(hasCustomZone ? ['custom'] : [])].map((zKey) => (
                  <button
                    key={zKey}
                    type="button"
                    className={`sim-btn ${dropZone === zKey ? 'active' : ''}`}
                    onClick={() => handleSelectZone(zKey)}
                  >
                    {graspCopy.zones[zKey][lang]}
                  </button>
                ))}
                <button type="button" className="sim-btn" onClick={handleResetWorkcell}>
                  ↺ {graspCopy.resetBtn[lang]}
                </button>
              </div>

              <div className="grasp-phase-pill">
                <span>●</span>
                <span>{(graspCopy.phases[graspPhase] || graspCopy.phases.idle)[lang]}</span>
              </div>
            </div>
          )}

          <div className="hero-bottom-bar">
            <div className="hero-mode-switcher" role="tablist" aria-label="Robot Interaction Mode">
              {[
                { key: 'track', icon: '◎' },
                { key: 'grasp', icon: '◆' },
                { key: 'demo', icon: '↻' },
                { key: 'wave', icon: '✦' },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.key}
                  className={`hero-mode-pill ${mode === m.key ? 'active' : ''}`}
                  onClick={() => handleChangeMode(m.key)}
                >
                  <span>{m.icon}</span>
                  <span>{copy.modes[m.key][lang]}</span>
                </button>
              ))}
            </div>

            <div className="hero-guide-pill">
              <span className="hero-guide-dot" />
              <span>{mode === 'grasp' ? graspCopy.hint[lang] : copy.guide[lang]}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
