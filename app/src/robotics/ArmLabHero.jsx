import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRobotRig, HAND_GESTURES, JOINT_LIMITS } from './buildRobotRig';
import {
  solvePoseIK,
  makeOverheadGraspQuat,
  makeForwardTrackQuat,
  makeWaveTargetPose,
} from './solveIK';
import ArmControlsDrawer from './ArmControlsDrawer';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';

const HOME_ANGLES = JOINT_LIMITS.map((j) => j.home);

// Lateral right-to-left workbench layout: Supply objects on RIGHT, Target Stations on LEFT
// so the arm sweeps across the front studio camera in crisp full side-front silhouette!
const OBJECT_SPECS = [
  {
    id: 'cube',
    colorHex: 0x0284c7,
    emissiveHex: 0x0369a1,
    homePos: new THREE.Vector3(0.56, 0.036, 0.24),
    halfH: 0.036,
    contactCurl: [0.225, 0.225, 0.23, 0.225, 0.21],
  },
  {
    id: 'prism',
    colorHex: 0xd97706,
    emissiveHex: 0xb45309,
    homePos: new THREE.Vector3(0.46, 0.041, 0.46),
    halfH: 0.041,
    contactCurl: [0.24, 0.24, 0.245, 0.24, 0.225],
  },
  {
    id: 'core',
    colorHex: 0x059669,
    emissiveHex: 0x047857,
    homePos: new THREE.Vector3(0.28, 0.038, 0.58),
    halfH: 0.038,
    contactCurl: [0.23, 0.235, 0.238, 0.232, 0.215],
  },
];

const DROP_ZONES = {
  zoneA: new THREE.Vector3(-0.32, 0, 0.5),
  zoneB: new THREE.Vector3(-0.5, 0, 0.3),
  custom: new THREE.Vector3(-0.14, 0, 0.54),
};

const CAMERA_PRESETS = {
  studio: {
    pos: new THREE.Vector3(-0.06, 1.16, 4.68),
    target: new THREE.Vector3(-0.02, 0.50, 0.02),
  },
  closeup: {
    pos: new THREE.Vector3(0.46, 0.64, 2.32),
    target: new THREE.Vector3(0.46, 0.18, 0.34),
  },
  side: {
    pos: new THREE.Vector3(2.52, 1.06, 2.85),
    target: new THREE.Vector3(0.28, 0.38, 0.18),
  },
  top: {
    pos: new THREE.Vector3(0.36, 2.65, 2.75),
    target: new THREE.Vector3(0.15, 0.18, 0.25),
  },
};

const PHASE_DURATIONS = {
  approach: 0.74,
  descend: 0.56,
  grasp: 0.44,
  transport: 1.28,
  release: 0.84,
  retract: 0.52,
};

const STACK_STEP_Y = 0.076;

// Minimum-jerk quintic trajectory polynomial (zero vel & zero acc at endpoints)
function quintic(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return u * u * u * (10 + u * (-15 + 6 * u));
}

export default function ArmLabHero() {
  const { lang } = useLang();
  const copy = PROFILE_DATA.hero;
  const graspCopy = copy.grasp;

  const canvasHostRef = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mode, setMode] = useState('track');
  const [cameraView, setCameraView] = useState('studio');
  const [isGripping, setIsGripping] = useState(false);
  const [selectedObjId, setSelectedObjId] = useState('cube');
  const [dropZone, setDropZone] = useState('zoneA');
  const [hasCustomZone, setHasCustomZone] = useState(false);
  const [graspPhase, setGraspPhase] = useState('idle');
  const [jointAnglesUI, setJointAnglesUI] = useState(HOME_ANGLES);
  const [fingerCurlsUI, setFingerCurlsUI] = useState(HAND_GESTURES.open);
  const [telemetry, setTelemetry] = useState({
    x: 0.36,
    y: 0.82,
    z: 0.56,
    errMm: 0.8,
    gripPct: 2,
  });

  const stateRef = useRef({
    mode: 'track',
    currentAngles: HOME_ANGLES.slice(),
    targetAngles: HOME_ANGLES.slice(),
    currentFingers: HAND_GESTURES.open.slice(),
    targetFingers: HAND_GESTURES.open.slice(),
    pointerNDC: new THREE.Vector2(0.16, 0.05),
    pointerTarget: new THREE.Vector3(0.45, 0.84, 0.62),
    holdingGrip: false,
    isOrbiting: false,
    cameraPresetKey: 'studio',
    cameraTransitioning: false,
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
    } else if (nextMode === 'track' || nextMode === 'wave') {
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
    const next = [val * 0.92, val, val, val, val];
    stateRef.current.targetFingers = next;
    setFingerCurlsUI(next);
  }, []);

  const handleApplyGesture = useCallback((gestureKey) => {
    const preset = HAND_GESTURES[gestureKey] || HAND_GESTURES.open;
    stateRef.current.targetFingers = preset.slice();
    setFingerCurlsUI(preset.slice());
  }, []);

  const handleSelectCameraView = useCallback((viewKey) => {
    setCameraView(viewKey);
    stateRef.current.cameraPresetKey = viewKey;
    stateRef.current.cameraTransitioning = true;
  }, []);

  const handleResetView = useCallback(() => {
    handleSelectCameraView('studio');
    stateRef.current.pointerNDC.set(0.16, 0.05);
    if (stateRef.current.mode === 'manual') {
      handleChangeMode('track');
    }
  }, [handleChangeMode, handleSelectCameraView]);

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
    scene.fog = new THREE.FogExp2(0xf2f6fb, 0.038);

    // 28-deg telephoto-portrait FOV eliminates wide-angle distortion (matching #1's crisp studio look)
    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 45);
    camera.position.copy(CAMERA_PRESETS.studio.pos);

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

    const rig = buildRobotRig();
    scene.add(rig.root);

    const workcellGroup = new THREE.Group();
    scene.add(workcellGroup);

    // Raised Architectural Optical Robotics Workbench Tabletop (y = 0 top plane)
    const tabletopMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.08,
      roughness: 0.62,
    });
    const floorPlane = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.046, 1.02), tabletopMat);
    floorPlane.position.set(0.03, -0.023, 0.24);
    floorPlane.receiveShadow = true;
    floorPlane.castShadow = true;
    workcellGroup.add(floorPlane);

    // Anodized dark-slate front chamfer edge & recessed table apron
    const frontTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.564, 0.015, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.3 }),
    );
    frontTrim.position.set(0.03, -0.008, 0.752);
    workcellGroup.add(frontTrim);

    const tableApron = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.42, 0.88),
      new THREE.MeshStandardMaterial({ color: 0xdbe3ee, metalness: 0.12, roughness: 0.75 }),
    );
    tableApron.position.set(0.03, -0.256, 0.24);
    tableApron.receiveShadow = true;
    workcellGroup.add(tableApron);

    // Crisp CAD optical breadboard grid on tabletop
    const tableGrid = new THREE.GridHelper(1.48, 16, 0x0284c7, 0x94a3b8);
    tableGrid.position.set(0.03, 0.0015, 0.24);
    tableGrid.scale.set(1.0, 1, 0.64);
    tableGrid.material.opacity = 0.26;
    tableGrid.material.transparent = true;
    workcellGroup.add(tableGrid);

    // Subtle studio floor far below workbench
    const studioFloor = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48),
      new THREE.MeshStandardMaterial({ color: 0xe6edf6, metalness: 0.04, roughness: 0.88 }),
    );
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = -0.47;
    studioFloor.receiveShadow = true;
    workcellGroup.add(studioFloor);

    const updateRigOffset = (w) => {
      const offsetX = w > 900 ? 0.52 : 0;
      rig.root.position.set(offsetX, 0, 0);
      workcellGroup.position.set(offsetX, 0, 0);
    };
    updateRigOffset(width);

    function createZoneRing(colorHex, pos, radius = 0.12) {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.85, radius, 36),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
      );
      outer.rotation.x = -Math.PI / 2;
      const inner = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.4, radius * 0.48, 32),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.36, side: THREE.DoubleSide }),
      );
      inner.rotation.x = -Math.PI / 2;
      g.add(outer, inner);
      g.position.set(pos.x, 0.006, pos.z);
      workcellGroup.add(g);
      return g;
    }

    const zoneRings = {
      zoneA: createZoneRing(0x0284c7, DROP_ZONES.zoneA, 0.125),
      zoneB: createZoneRing(0xd97706, DROP_ZONES.zoneB, 0.125),
      custom: createZoneRing(0x059669, DROP_ZONES.custom, 0.125),
    };
    zoneRings.custom.visible = false;

    const workpieces = {};
    const clickableMeshes = [];

    OBJECT_SPECS.forEach((spec) => {
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(0.068, 0.082, 28),
        new THREE.MeshBasicMaterial({ color: spec.colorHex, transparent: true, opacity: 0.4, side: THREE.DoubleSide }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(spec.homePos.x, 0.005, spec.homePos.z);
      workcellGroup.add(pad);

      let geo;
      if (spec.id === 'cube') {
        geo = new THREE.BoxGeometry(0.072, 0.072, 0.072);
      } else if (spec.id === 'prism') {
        geo = new THREE.CylinderGeometry(0.037, 0.037, 0.082, 6);
      } else {
        geo = new THREE.DodecahedronGeometry(0.041, 0);
      }

      const mat = new THREE.MeshStandardMaterial({
        color: spec.colorHex,
        emissive: spec.emissiveHex,
        emissiveIntensity: 0.22,
        metalness: 0.3,
        roughness: 0.24,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.copy(spec.homePos);
      mesh.userData.workpieceId = spec.id;

      // Subtle wireframe edge accent so object orientation stays crisp during grasp & transport
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
      );
      mesh.add(edges);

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

    const hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.086, 0.105, 36),
      new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    workcellGroup.add(hoverRing);

    // 3D MoveIt-style Planned Trajectory Preview Line (dashed)
    const trajGeo = new THREE.BufferGeometry();
    const trajPts = new Float32Array(42 * 3);
    trajGeo.setAttribute('position', new THREE.BufferAttribute(trajPts, 3));
    const trajMat = new THREE.LineDashedMaterial({
      color: 0x0284c7,
      dashSize: 0.04,
      gapSize: 0.025,
      transparent: true,
      opacity: 0.78,
    });
    const trajLine = new THREE.Line(trajGeo, trajMat);
    trajLine.visible = false;
    workcellGroup.add(trajLine);

    function updateTrajectoryPreview(src, dst) {
      const liftY = Math.max(src.y, dst.y) + 0.24;
      const apexY = liftY + 0.18;
      const p0 = new THREE.Vector3(src.x, src.y + 0.04, src.z);
      const p1 = new THREE.Vector3(src.x, liftY, src.z);
      const p2 = new THREE.Vector3((src.x + dst.x) * 0.5, apexY, (src.z + dst.z) * 0.5);
      const p3 = new THREE.Vector3(dst.x, liftY, dst.z);
      const p4 = new THREE.Vector3(dst.x, dst.y + 0.04, dst.z);

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);
      const sampled = curve.getPoints(41);
      const attr = trajGeo.getAttribute('position');
      for (let i = 0; i < sampled.length; i += 1) {
        attr.setXYZ(i, sampled[i].x, sampled[i].y, sampled[i].z);
      }
      attr.needsUpdate = true;
      trajLine.computeLineDistances();
      trajLine.visible = true;
    }

    // Subtle ambient particles
    const pCount = 64;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 3.4;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = 0.25 + Math.random() * 2.1;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x0284c7,
      size: 0.02,
      transparent: true,
      opacity: 0.2,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const reticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.048, 0.06, 32),
      new THREE.MeshBasicMaterial({ color: 0x0284c7, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    const coreDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xd97706 }),
    );
    reticle.add(outerRing, coreDot);
    scene.add(reticle);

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
        if (d < 0.085) count += 1;
      });
      return halfH + count * STACK_STEP_Y;
    }

    function settleStackAbove(pickedPos, pickedId) {
      const above = Object.values(workpieces)
        .filter((wp) => wp.id !== pickedId && !wp.attached)
        .filter(
          (wp) =>
            Math.hypot(wp.restPos.x - pickedPos.x, wp.restPos.z - pickedPos.z) < 0.085 &&
            wp.restPos.y > pickedPos.y + 0.03,
        )
        .sort((a, b) => a.restPos.y - b.restPos.y);
      above.forEach((wp) => {
        wp.restPos.y = Math.max(wp.halfH, wp.restPos.y - STACK_STEP_Y);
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

      const alreadyAtDst = Math.hypot(srcPos.x - dstXZ.x, srcPos.z - dstXZ.z) < 0.085;
      if (alreadyAtDst && !explicitDstPos) {
        dstXZ = wp.homePos.clone();
      }

      const dstY = computeStackY(dstXZ, objId, wp.halfH);
      const dstPos = new THREE.Vector3(dstXZ.x, dstY, dstXZ.z);

      // Capture exact current EE pose in workcell local frame so t=0 has ZERO jump
      rig.root.updateMatrixWorld(true);
      const startEEWorld = rig.eeAnchor.getWorldPosition(new THREE.Vector3());
      const startEELocal = workcellGroup.worldToLocal(startEEWorld.clone());
      const startEEQuat = rig.handGroup.getWorldQuaternion(new THREE.Quaternion());

      const srcQuat = makeOverheadGraspQuat(srcPos.x, srcPos.z);
      const dstQuat = makeOverheadGraspQuat(dstPos.x, dstPos.z);

      stateRef.current.activeTask = {
        objId,
        srcPos,
        dstPos,
        startPos: startEELocal,
        startQuat: startEEQuat,
        srcQuat,
        dstQuat,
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

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(CAMERA_PRESETS.studio.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.rotateSpeed = 0.65;

    controls.addEventListener('start', () => {
      stateRef.current.isOrbiting = true;
      stateRef.current.cameraTransitioning = false;
    });
    controls.addEventListener('end', () => {
      stateRef.current.isOrbiting = false;
    });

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

      rayNDC.set(nx, ny);
      raycaster.setFromCamera(rayNDC, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        stateRef.current.hoveredObjId = hits[0].object.userData.workpieceId;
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
      if (moveDist > 6) return;

      const { nx, ny } = getCanvasNDC(e);
      rayNDC.set(nx, ny);
      raycaster.setFromCamera(rayNDC, camera);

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

      if (stateRef.current.mode === 'grasp') {
        const floorHits = raycaster.intersectObject(floorPlane, false);
        if (floorHits.length > 0 && floorHits[0].point.y > -0.008) {
          const localPt = workcellGroup.worldToLocal(floorHits[0].point.clone());
          const r = Math.hypot(localPt.x, localPt.z);
          if (r >= 0.28 && r <= 0.72 && localPt.z >= 0.05 && localPt.z <= 0.66) {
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
        stateRef.current.cameraPresetKey = 'studio';
        stateRef.current.cameraTransitioning = true;
        setCameraView('studio');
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
    const desiredQuat = new THREE.Quaternion();
    const eeWorld = new THREE.Vector3();
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const pC = new THREE.Vector3();
    let uiTimer = 0;
    let rafId = 0;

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

      if (st.cameraTransitioning) {
        const preset = CAMERA_PRESETS[st.cameraPresetKey] || CAMERA_PRESETS.studio;
        const camAlpha = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(preset.pos, camAlpha);
        controls.target.lerp(preset.target, camAlpha);
        if (
          camera.position.distanceTo(preset.pos) < 0.015 &&
          controls.target.distanceTo(preset.target) < 0.015
        ) {
          st.cameraTransitioning = false;
        }
      }

      controls.update();
      particles.rotation.y += dt * 0.04;

      if (st.hoveredObjId && workpieces[st.hoveredObjId] && !workpieces[st.hoveredObjId].attached) {
        const hwp = workpieces[st.hoveredObjId];
        hoverRing.visible = true;
        hoverRing.position.set(hwp.restPos.x, 0.009, hwp.restPos.z);
        hoverRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.06);
      } else {
        hoverRing.visible = false;
      }

      Object.entries(zoneRings).forEach(([k, ring]) => {
        if (!ring.visible) return;
        const isActiveZone = (st.mode === 'grasp' || st.mode === 'demo') && st.dropZone === k;
        const s = isActiveZone ? 1.06 + Math.sin(elapsed * 4.5) * 0.05 : 1.0;
        ring.scale.setScalar(s);
      });

      let solveErr = 0.001;
      let directIK = false;

      if (st.mode === 'track') {
        trajLine.visible = false;
        settleAnyAttachedObject(false);

        const az = st.pointerNDC.x * 0.9;
        const radius = 0.68 - 0.08 * Math.abs(st.pointerNDC.x);
        const y = THREE.MathUtils.clamp(0.56 + st.pointerNDC.y * 0.34, 0.16, 0.92);
        desiredTarget.set(
          baseX + Math.sin(az) * radius,
          y,
          Math.cos(az) * radius * 0.8,
        );
        st.pointerTarget.lerp(desiredTarget, 1 - Math.exp(-10 * dt));

        const trackQuat = makeForwardTrackQuat(st.pointerNDC.x, st.pointerNDC.y);
        const solved = solvePoseIK(rig, st.currentAngles, st.pointerTarget, trackQuat, {
          iterations: 16,
          rotWeight: 0.45,
          nullGain: 0.14,
          baseX,
        });
        st.targetAngles = solved.angles;
        solveErr = solved.error;

        reticle.visible = true;
        reticle.position.copy(st.pointerTarget);
        reticle.lookAt(camera.position);
        outerRing.rotation.z = elapsed * 1.4;
      } else if (st.mode === 'grasp' || st.mode === 'demo') {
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
          directIK = true;
          const wp = workpieces[task.objId];
          const src = task.srcPos;
          const dst = task.dstPos;
          const pickHover = pA.set(baseX + src.x, src.y + 0.23, src.z);
          const pickContact = pB.set(baseX + src.x, src.y, src.z);
          const dropHover = pC.set(baseX + dst.x, dst.y + 0.23, dst.z);
          const dropContact = new THREE.Vector3(baseX + dst.x, dst.y, dst.z);
          const startWorld = new THREE.Vector3(
            baseX + task.startPos.x,
            task.startPos.y,
            task.startPos.z,
          );

          task.t += dt;
          const dur = PHASE_DURATIONS[task.phase] || 0.7;
          const qU = quintic(task.t / dur);

          if (task.phase === 'approach') {
            desiredTarget.lerpVectors(startWorld, pickHover, qU);
            desiredQuat.slerpQuaternions(task.startQuat, task.srcQuat, qU);
            st.targetFingers = HAND_GESTURES.open.slice();
          } else if (task.phase === 'descend') {
            // Pure vertical straight-down descent so open thumb + 4 fingers cleanly straddle the workpiece
            desiredTarget.lerpVectors(pickHover, pickContact, qU);
            desiredQuat.copy(task.srcQuat);
            st.targetFingers = HAND_GESTURES.open.slice();
          } else if (task.phase === 'grasp') {
            // Hold arm rock-steady at exact contact while fingers close onto opposite object surfaces
            desiredTarget.copy(pickContact);
            desiredQuat.copy(task.srcQuat);
            st.targetFingers = wp.contactCurl.slice();
            if (!task.attachedInTask && task.t >= dur * 0.78) {
              // In-place attach preserves exact world position & orientation -> ZERO teleport/snap!
              rig.handGroup.attach(wp.mesh);
              wp.attached = true;
              task.attachedInTask = true;
              if (!task.settledAbove) {
                settleStackAbove(src, wp.id);
                task.settledAbove = true;
              }
            }
          } else if (task.phase === 'transport') {
            // 3-segment smooth transport: vertical lift -> level overhead arc -> pre-place hover
            const liftH = Math.max(src.y, dst.y) + 0.25;
            if (task.t < dur * 0.24) {
              const u1 = quintic(task.t / (dur * 0.24));
              desiredTarget.set(
                baseX + src.x,
                THREE.MathUtils.lerp(src.y, liftH, u1),
                src.z,
              );
              desiredQuat.copy(task.srcQuat);
            } else {
              const u2 = quintic((task.t - dur * 0.24) / (dur * 0.76));
              const liftStart = new THREE.Vector3(baseX + src.x, liftH, src.z);
              desiredTarget.lerpVectors(liftStart, dropHover, u2);
              desiredTarget.y += Math.sin(u2 * Math.PI) * 0.18;
              desiredQuat.slerpQuaternions(task.srcQuat, task.dstQuat, u2);
            }
            st.targetFingers = wp.contactCurl.slice();
          } else if (task.phase === 'release') {
            const descentFrac = 0.56;
            if (task.t < dur * descentFrac) {
              const u1 = quintic(task.t / (dur * descentFrac));
              desiredTarget.lerpVectors(dropHover, dropContact, u1);
              desiredQuat.copy(task.dstQuat);
              st.targetFingers = wp.contactCurl.slice();
            } else {
              // Hold arm stationary on table contact while fingers open wide before lifting
              desiredTarget.copy(dropContact);
              desiredQuat.copy(task.dstQuat);
              st.targetFingers = HAND_GESTURES.open.slice();
              if (wp.attached && task.t >= dur * 0.72) {
                workcellGroup.attach(wp.mesh);
                wp.attached = false;
                wp.restPos.copy(dst);
                // Keep exact in-place XZ, gently level resting height to table/stack surface
                wp.mesh.position.set(dst.x, dst.y, dst.z);
                wp.mesh.rotation.set(0, 0, 0);
              }
            }
          } else if (task.phase === 'retract') {
            // Pure vertical lift straight up with open jaw so fingers never brush placed object
            desiredTarget.lerpVectors(dropContact, dropHover, qU);
            desiredQuat.copy(task.dstQuat);
            st.targetFingers = HAND_GESTURES.open.slice();
          }

          // Solve 6-DOF DLS Pose IK tightly along continuous minimum-jerk trajectory
          const solved = solvePoseIK(rig, st.currentAngles, desiredTarget, desiredQuat, {
            iterations: 22,
            rotWeight: 0.92,
            nullGain: 0.15,
            maxStep: 0.24,
            baseX,
          });
          st.targetAngles = solved.angles;
          solveErr = solved.error;

          // Contact-gated phase transitions: advance only when duration elapsed AND pose converged!
          const converged = solveErr < 0.006 || task.t > dur + 0.35;
          if (task.t >= dur && converged) {
            if (task.phase === 'approach') {
              task.phase = 'descend';
              task.t = 0;
              setGraspPhase('descend');
            } else if (task.phase === 'descend') {
              task.phase = 'grasp';
              task.t = 0;
              setGraspPhase('grasp');
            } else if (task.phase === 'grasp') {
              task.phase = 'transport';
              task.t = 0;
              setGraspPhase('transport');
            } else if (task.phase === 'transport') {
              task.phase = 'release';
              task.t = 0;
              setGraspPhase('release');
            } else if (task.phase === 'release') {
              task.phase = 'retract';
              task.t = 0;
              setGraspPhase('retract');
            } else if (task.phase === 'retract') {
              st.activeTask = null;
              st.autoCooldown = 0.55;
              trajLine.visible = false;
              setGraspPhase('idle');
            }
          }

          reticle.visible = false;
        } else {
          // Attentive overhead ready hover above the workcell
          trajLine.visible = false;
          desiredTarget.set(
            baseX + 0.06 + Math.sin(elapsed * 1.1) * 0.04,
            0.52 + Math.cos(elapsed * 1.4) * 0.02,
            0.42,
          );
          const readyQuat = makeOverheadGraspQuat();
          st.pointerTarget.lerp(desiredTarget, 1 - Math.exp(-6 * dt));
          const solved = solvePoseIK(rig, st.currentAngles, st.pointerTarget, readyQuat, {
            iterations: 16,
            rotWeight: 0.75,
            nullGain: 0.15,
            baseX,
          });
          st.targetAngles = solved.angles;
          solveErr = solved.error;
          reticle.visible = false;
        }
      } else if (st.mode === 'wave') {
        // Compact 6-DOF Pose-IK Wave: elbow tucked low (y~0.48m), palm facing camera at y~1.0m (maxY <= 1.18m!)
        reticle.visible = false;
        trajLine.visible = false;
        settleAnyAttachedObject(false);

        const wavePose = makeWaveTargetPose(baseX, elapsed);
        const solved = solvePoseIK(rig, st.currentAngles, wavePose.pos, wavePose.quat, {
          iterations: 20,
          rotWeight: 0.92,
          nullGain: 0.16,
          comfortAngles: [2.1, 1.15, 2.85, 1.9, 0.0, 0.3, 0.0],
          baseX,
        });
        st.targetAngles = solved.angles;
        solveErr = solved.error;

        // Friendly open-hand gentle finger ripple
        st.targetFingers = [
          0.04,
          0.03 + Math.max(0, Math.sin(elapsed * 5.2)) * 0.08,
          0.02 + Math.max(0, Math.sin(elapsed * 5.2 + 0.35)) * 0.08,
          0.03 + Math.max(0, Math.sin(elapsed * 5.2 + 0.7)) * 0.08,
          0.04 + Math.max(0, Math.sin(elapsed * 5.2 + 1.05)) * 0.09,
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

      // Tight servo response during active quintic grasp trajectory; silky smoothing elsewhere
      const jointAlpha = directIK ? 1 - Math.exp(-26 * dt) : 1 - Math.exp(-11 * dt);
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
        const holdingObj = Object.values(workpieces).some((wp) => wp.attached);
        const rawAvg = st.currentFingers.reduce((a, b) => a + b, 0) / 5;
        // When clamped onto a 70mm object at calibrated contact curl (~0.23), report realistic contact force %
        const displayGrip = holdingObj
          ? Math.min(96, Math.round((rawAvg / 0.24) * 90))
          : Math.round(rawAvg * 100);
        setTelemetry({
          x: Number((eeWorld.x - baseX).toFixed(2)),
          y: Number(eeWorld.y.toFixed(2)),
          z: Number(eeWorld.z.toFixed(2)),
          errMm: Number((solveErr * 1000).toFixed(1)),
          gripPct: displayGrip,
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
            cameraView={cameraView}
            onSelectCameraView={handleSelectCameraView}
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
