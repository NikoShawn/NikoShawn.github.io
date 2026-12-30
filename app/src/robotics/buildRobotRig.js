import * as THREE from 'three';

export const JOINT_LIMITS = [
  { name: 'J1', axis: 'y', min: -Math.PI, max: Math.PI, home: 1.85 },
  { name: 'J2', axis: 'z', min: -1.6, max: 1.6, home: 0.42 },
  { name: 'J3', axis: 'y', min: -3.0, max: 3.0, home: 0.0 },
  { name: 'J4', axis: 'z', min: -0.4, max: 2.45, home: 1.48 },
  { name: 'J5', axis: 'y', min: -3.0, max: 3.0, home: 0.0 },
  { name: 'J6', axis: 'z', min: -1.95, max: 1.95, home: 0.92 },
  { name: 'J7', axis: 'y', min: -Math.PI, max: Math.PI, home: 0.0 },
];

export const HAND_GESTURES = {
  open: [0.02, 0.02, 0.02, 0.03, 0.04],
  grip: [0.82, 0.88, 0.9, 0.92, 0.92],
  pinch: [0.42, 0.44, 0.12, 0.08, 0.06],
  point: [0.7, 0.02, 0.9, 0.92, 0.92],
  victory: [0.72, 0.02, 0.02, 0.92, 0.92],
};

function makeMaterials() {
  return {
    shell: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.16,
      roughness: 0.26,
    }),
    housing: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.28,
    }),
    darkCarbon: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.55,
      roughness: 0.4,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xc89554,
      metalness: 0.85,
      roughness: 0.24,
    }),
    signal: new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      metalness: 0.22,
      roughness: 0.18,
    }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.2,
      roughness: 0.22,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.14,
      roughness: 0.78,
    }),
  };
}

function addBoltRing(parent, radius, y, count, mat) {
  const geo = new THREE.CylinderGeometry(0.009, 0.009, 0.012, 8);
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const bolt = new THREE.Mesh(geo, mat);
    bolt.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
    parent.add(bolt);
  }
}

function createJointDrum(radius, width, mats, withLed = true) {
  const group = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 32), mats.housing);
  drum.rotation.x = Math.PI / 2;
  drum.castShadow = true;
  drum.receiveShadow = true;
  group.add(drum);

  const capGeo = new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.014, 24);
  const cap = new THREE.Mesh(capGeo, mats.copper);
  cap.rotation.x = Math.PI / 2;
  group.add(cap);

  const centerHub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.36, radius * 0.36, width + 0.022, 20),
    mats.darkCarbon,
  );
  centerHub.rotation.x = Math.PI / 2;
  group.add(centerHub);

  if (withLed) {
    const ringGeo = new THREE.TorusGeometry(radius * 0.84, 0.005, 10, 32);
    const frontRing = new THREE.Mesh(ringGeo, mats.signal);
    frontRing.position.z = width / 2 + 0.003;
    const backRing = new THREE.Mesh(ringGeo, mats.signal);
    backRing.position.z = -width / 2 - 0.003;
    group.add(frontRing, backRing);
  }
  return group;
}

function createFinger(cfg, mats) {
  const { name, basePos, baseRotY = 0, baseRotZ = 0, lengths, radius } = cfg;
  const root = new THREE.Group();
  root.name = name;
  root.position.copy(basePos);
  root.rotation.y = baseRotY;
  root.rotation.z = baseRotZ;

  const pivots = [];
  let parent = root;

  lengths.forEach((len, idx) => {
    const pivot = new THREE.Group();
    if (idx > 0) {
      pivot.position.y = lengths[idx - 1];
    }
    const knuckle = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * (1 - idx * 0.08), radius * (1 - idx * 0.08), radius * 2.05, 14),
      mats.housing,
    );
    knuckle.rotation.z = Math.PI / 2;
    pivot.add(knuckle);

    const rTop = radius * (0.94 - idx * 0.1);
    const rBot = radius * (1.0 - idx * 0.08);
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, len, 14),
      idx === lengths.length - 1 ? mats.darkCarbon : mats.shell,
    );
    seg.position.y = len / 2;
    seg.castShadow = true;
    pivot.add(seg);

    if (idx === lengths.length - 1) {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(rTop * 1.08, 14, 12), mats.rubber);
      tip.position.y = len;
      pivot.add(tip);

      // Inner friction tactile pad facing +Z of finger local frame (inward toward grasped object)
      const tactile = new THREE.Mesh(new THREE.BoxGeometry(rTop * 1.25, len * 0.55, 0.005), mats.signal);
      tactile.position.set(0, len * 0.65, rTop * 0.88);
      pivot.add(tactile);
    }

    parent.add(pivot);
    pivots.push(pivot);
    parent = pivot;
  });

  return { root, pivots };
}

export function buildRobotRig() {
  const mats = makeMaterials();
  const root = new THREE.Group();
  root.name = 'Cobot7DOF';

  // Compact CNC Stepped Cobot Mounting Flange flush on the optical workbench
  const pedestal = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.188, 0.024, 48), mats.darkCarbon);
  plinth.position.y = 0.012;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  pedestal.add(plinth);

  const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.165, 0.022, 48), mats.housing);
  upperPlinth.position.y = 0.035;
  upperPlinth.castShadow = true;
  upperPlinth.receiveShadow = true;
  pedestal.add(upperPlinth);

  const topCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.152, 0.02, 48), mats.darkCarbon);
  topCollar.position.y = 0.055;
  topCollar.castShadow = true;
  pedestal.add(topCollar);

  const baseLed = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.0045, 10, 56), mats.signal);
  baseLed.rotation.x = Math.PI / 2;
  baseLed.position.y = 0.025;
  pedestal.add(baseLed);

  addBoltRing(pedestal, 0.168, 0.026, 12, mats.copper);
  root.add(pedestal);

  // J1: Base Yaw (Y) mounted flush on workbench flange
  const j1 = new THREE.Group();
  j1.name = 'J1';
  j1.position.set(0, 0.065, 0);
  pedestal.add(j1);

  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.19, 0.22, 32), mats.shell);
  turret.position.y = 0.11;
  turret.castShadow = true;
  j1.add(turret);

  const turretCollar = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.008, 10, 36), mats.signal);
  turretCollar.rotation.x = Math.PI / 2;
  turretCollar.position.y = 0.02;
  j1.add(turretCollar);

  // J2: Shoulder Pitch (Z)
  const j2 = new THREE.Group();
  j2.name = 'J2';
  j2.position.set(0, 0.24, 0);
  j1.add(j2);
  j2.add(createJointDrum(0.135, 0.24, mats, true));

  const shoulderBracket = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.15), mats.shell);
  shoulderBracket.position.y = 0.15;
  shoulderBracket.castShadow = true;
  j2.add(shoulderBracket);

  // J3: Upper-Arm Roll (Y)
  const j3 = new THREE.Group();
  j3.name = 'J3';
  j3.position.set(0, 0.28, 0);
  j2.add(j3);

  const upperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.108, 0.42, 28), mats.shell);
  upperTube.position.y = 0.21;
  upperTube.castShadow = true;
  j3.add(upperTube);

  const upperStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.055, 28), mats.housing);
  upperStripe.position.y = 0.04;
  j3.add(upperStripe);

  const upperAccent = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.34, 0.024), mats.darkCarbon);
  upperAccent.position.set(0.095, 0.21, 0);
  j3.add(upperAccent);

  // J4: Elbow Pitch (Z)
  const j4 = new THREE.Group();
  j4.name = 'J4';
  j4.position.set(0, 0.44, 0);
  j3.add(j4);
  j4.add(createJointDrum(0.112, 0.2, mats, true));

  const elbowLink = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.092, 0.2, 24), mats.shell);
  elbowLink.position.y = 0.12;
  elbowLink.castShadow = true;
  j4.add(elbowLink);

  // J5: Forearm Roll (Y)
  const j5 = new THREE.Group();
  j5.name = 'J5';
  j5.position.set(0, 0.24, 0);
  j4.add(j5);

  const forearmTube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.36, 26), mats.shell);
  forearmTube.position.y = 0.18;
  forearmTube.castShadow = true;
  j5.add(forearmTube);

  const forearmCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.045, 26), mats.housing);
  forearmCollar.position.y = 0.03;
  j5.add(forearmCollar);

  const cableRail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.28, 0.02), mats.copper);
  cableRail.position.set(-0.078, 0.18, 0);
  j5.add(cableRail);

  // J6: Wrist Pitch (Z)
  const j6 = new THREE.Group();
  j6.name = 'J6';
  j6.position.set(0, 0.38, 0);
  j5.add(j6);
  j6.add(createJointDrum(0.082, 0.155, mats, true));

  const wristNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.11, 22), mats.housing);
  wristNeck.position.y = 0.08;
  wristNeck.castShadow = true;
  j6.add(wristNeck);

  // J7: Flange Roll (Y)
  const j7 = new THREE.Group();
  j7.name = 'J7';
  j7.position.set(0, 0.145, 0);
  j6.add(j7);

  const ftSensor = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.042, 26), mats.copper);
  ftSensor.position.y = 0.021;
  j7.add(ftSensor);

  const wristStatusRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.006, 10, 32), mats.signal);
  wristStatusRing.rotation.x = Math.PI / 2;
  wristStatusRing.position.y = 0.044;
  j7.add(wristStatusRing);

  // 5-Finger Opposable Dexterous Hand (calibrated jaw opposition for realistic grasping)
  const handGroup = new THREE.Group();
  handGroup.name = 'DexterousHand';
  handGroup.position.set(0, 0.05, 0);
  j7.add(handGroup);

  // Main palm chassis shifted slightly toward -Z to create clean opposition pocket centered at z=+0.023
  const palmBase = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.142, 0.062), mats.housing);
  palmBase.position.set(0, 0.075, -0.012);
  palmBase.castShadow = true;
  handGroup.add(palmBase);

  const palmBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.12, 0.016), mats.shell);
  palmBackPlate.position.set(0, 0.077, -0.046);
  handGroup.add(palmBackPlate);

  // Glowing inner palm tactile sensor
  const palmTactile = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.082, 0.006), mats.signal);
  palmTactile.position.set(0, 0.08, 0.021);
  handGroup.add(palmTactile);

  // Sculpted thumb opposition bridge extending to front jaw side (z = +0.088)
  const thumbBridge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.086), mats.housing);
  thumbBridge.position.set(-0.01, 0.114, 0.046);
  thumbBridge.castShadow = true;
  handGroup.add(thumbBridge);

  const thumbCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.024, 16), mats.copper);
  thumbCollar.position.set(-0.01, 0.136, 0.086);
  handGroup.add(thumbCollar);

  // Opposing thumb at z=+0.088 rotated PI around Y so +rotation.x curls directly inward (-Z) opposing the 4 fingers!
  // 4 fingers at z=-0.042 curl directly inward (+Z) toward the thumb!
  const fingerConfigs = [
    {
      name: 'Thumb',
      basePos: new THREE.Vector3(-0.01, 0.146, 0.088),
      baseRotY: Math.PI,
      baseRotZ: 0,
      lengths: [0.056, 0.046, 0.038],
      radius: 0.014,
    },
    {
      name: 'Index',
      basePos: new THREE.Vector3(-0.051, 0.148, -0.042),
      baseRotZ: 0.04,
      lengths: [0.062, 0.046, 0.036],
      radius: 0.0128,
    },
    {
      name: 'Middle',
      basePos: new THREE.Vector3(-0.017, 0.15, -0.042),
      baseRotZ: 0.01,
      lengths: [0.064, 0.048, 0.036],
      radius: 0.013,
    },
    {
      name: 'Ring',
      basePos: new THREE.Vector3(0.018, 0.148, -0.042),
      baseRotZ: -0.02,
      lengths: [0.062, 0.046, 0.035],
      radius: 0.0124,
    },
    {
      name: 'Pinky',
      basePos: new THREE.Vector3(0.051, 0.144, -0.042),
      baseRotZ: -0.05,
      lengths: [0.054, 0.042, 0.033],
      radius: 0.0114,
    },
  ];

  const fingers = fingerConfigs.map((cfg) => {
    const f = createFinger(cfg, mats);
    handGroup.add(f.root);
    return f;
  });

  // Exact 3D Grasp Pocket Center between Opposing Thumb & 4-Finger Pads
  // At curl=0.02 -> ~150mm open jaw clearance; at curl=0.23 -> ~68-72mm surface contact!
  const eeAnchor = new THREE.Object3D();
  eeAnchor.name = 'EEAnchor';
  eeAnchor.position.set(0, 0.255, 0.023);
  handGroup.add(eeAnchor);

  const joints = [j1, j2, j3, j4, j5, j6, j7];

  function applyJointAngles(angles) {
    for (let i = 0; i < joints.length; i += 1) {
      const lim = JOINT_LIMITS[i];
      const clamped = THREE.MathUtils.clamp(angles[i], lim.min, lim.max);
      if (lim.axis === 'y') {
        joints[i].rotation.y = clamped;
      } else {
        joints[i].rotation.z = clamped;
      }
    }
  }

  function applyFingerCurls(curls) {
    let sum = 0;
    for (let i = 0; i < fingers.length; i += 1) {
      const c = THREE.MathUtils.clamp(curls[i] ?? 0, 0, 1);
      sum += c;
      const { pivots } = fingers[i];
      // Negative base angle at c=0 splays jaw wide open (~155mm) for clean collision-free overhead approach!
      pivots[0].rotation.x = -0.22 + c * 0.92;
      pivots[1].rotation.x = 0.04 + c * 0.88;
      pivots[2].rotation.x = 0.04 + c * 0.72;
    }
    const avg = sum / fingers.length;
    mats.signal.emissiveIntensity = 0.75 + avg * 1.15;
  }

  applyJointAngles(JOINT_LIMITS.map((j) => j.home));
  applyFingerCurls(HAND_GESTURES.open);

  return {
    root,
    joints,
    fingers,
    handGroup,
    eeAnchor,
    materials: mats,
    applyJointAngles,
    applyFingerCurls,
  };
}
