import * as THREE from 'three';

export const JOINT_LIMITS = [
  { name: 'J1', axis: 'y', min: -Math.PI, max: Math.PI, home: 0.18 },
  { name: 'J2', axis: 'z', min: -1.45, max: 1.45, home: -0.36 },
  { name: 'J3', axis: 'y', min: -2.6, max: 2.6, home: 0.08 },
  { name: 'J4', axis: 'z', min: -0.25, max: 2.25, home: 1.05 },
  { name: 'J5', axis: 'y', min: -2.6, max: 2.6, home: -0.12 },
  { name: 'J6', axis: 'z', min: -1.55, max: 1.55, home: 0.58 },
  { name: 'J7', axis: 'y', min: -Math.PI, max: Math.PI, home: 0.0 },
];

export const HAND_GESTURES = {
  open: [0.06, 0.06, 0.06, 0.08, 0.1],
  grip: [0.85, 0.92, 0.94, 0.95, 0.95],
  pinch: [0.76, 0.78, 0.18, 0.14, 0.12],
  point: [0.72, 0.05, 0.92, 0.94, 0.94],
  victory: [0.78, 0.06, 0.06, 0.94, 0.94],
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
      new THREE.CylinderGeometry(radius * (1 - idx * 0.1), radius * (1 - idx * 0.1), radius * 2.1, 14),
      mats.housing,
    );
    knuckle.rotation.z = Math.PI / 2;
    pivot.add(knuckle);

    const rTop = radius * (0.94 - idx * 0.12);
    const rBot = radius * (1.0 - idx * 0.1);
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, len, 14),
      idx === lengths.length - 1 ? mats.darkCarbon : mats.shell,
    );
    seg.position.y = len / 2;
    seg.castShadow = true;
    pivot.add(seg);

    if (idx === lengths.length - 1) {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(rTop * 1.05, 14, 12), mats.rubber);
      tip.position.y = len;
      pivot.add(tip);

      const tactile = new THREE.Mesh(new THREE.BoxGeometry(rTop * 1.1, len * 0.45, 0.004), mats.signal);
      tactile.position.set(0, len * 0.68, rTop * 0.85);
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

  // Precision Lab Pedestal
  const pedestal = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 40), mats.darkCarbon);
  plinth.position.y = 0.06;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  pedestal.add(plinth);

  const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.14, 36), mats.housing);
  upperPlinth.position.y = 0.19;
  upperPlinth.castShadow = true;
  upperPlinth.receiveShadow = true;
  pedestal.add(upperPlinth);

  const baseLed = new THREE.Mesh(new THREE.TorusGeometry(0.435, 0.007, 12, 64), mats.signal);
  baseLed.rotation.x = Math.PI / 2;
  baseLed.position.y = 0.122;
  pedestal.add(baseLed);

  addBoltRing(pedestal, 0.34, 0.125, 12, mats.copper);
  root.add(pedestal);

  // J1: Base Yaw (Y)
  const j1 = new THREE.Group();
  j1.name = 'J1';
  j1.position.set(0, 0.26, 0);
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

  // 5-Finger Dexterous Hand (XHAND-inspired)
  const handGroup = new THREE.Group();
  handGroup.name = 'DexterousHand';
  handGroup.position.set(0, 0.05, 0);
  j7.add(handGroup);

  const palmBase = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.145, 0.052), mats.housing);
  palmBase.position.y = 0.076;
  palmBase.castShadow = true;
  handGroup.add(palmBase);

  const palmBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.122, 0.016), mats.shell);
  palmBackPlate.position.set(0, 0.078, -0.028);
  handGroup.add(palmBackPlate);

  const palmTactile = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.082, 0.006), mats.signal);
  palmTactile.position.set(0, 0.08, 0.028);
  handGroup.add(palmTactile);

  const fingerConfigs = [
    {
      name: 'Thumb',
      basePos: new THREE.Vector3(-0.08, 0.055, 0.022),
      baseRotY: 0.72,
      baseRotZ: 0.52,
      lengths: [0.055, 0.048, 0.04],
      radius: 0.0145,
    },
    {
      name: 'Index',
      basePos: new THREE.Vector3(-0.052, 0.148, 0.004),
      baseRotZ: 0.07,
      lengths: [0.064, 0.048, 0.036],
      radius: 0.013,
    },
    {
      name: 'Middle',
      basePos: new THREE.Vector3(-0.017, 0.154, 0.004),
      baseRotZ: 0.01,
      lengths: [0.072, 0.052, 0.038],
      radius: 0.0132,
    },
    {
      name: 'Ring',
      basePos: new THREE.Vector3(0.019, 0.15, 0.004),
      baseRotZ: -0.03,
      lengths: [0.065, 0.048, 0.036],
      radius: 0.0126,
    },
    {
      name: 'Pinky',
      basePos: new THREE.Vector3(0.053, 0.142, 0.004),
      baseRotZ: -0.08,
      lengths: [0.052, 0.04, 0.032],
      radius: 0.0112,
    },
  ];

  const fingers = fingerConfigs.map((cfg) => {
    const f = createFinger(cfg, mats);
    handGroup.add(f.root);
    return f;
  });

  // End-Effector Anchor at grasp center
  const eeAnchor = new THREE.Object3D();
  eeAnchor.name = 'EEAnchor';
  eeAnchor.position.set(0, 0.21, 0.055);
  handGroup.add(eeAnchor);

  // Grasp Mount for Pick & Place cube attachment
  const graspMount = new THREE.Object3D();
  graspMount.name = 'GraspMount';
  graspMount.position.set(0, 0.155, 0.078);
  handGroup.add(graspMount);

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
      if (i === 0) {
        // Thumb opposition & curl
        pivots[0].rotation.x = 0.22 + c * 0.65;
        pivots[0].rotation.z = -0.1 - c * 0.42;
        pivots[1].rotation.x = 0.12 + c * 0.85;
        pivots[2].rotation.x = 0.08 + c * 0.8;
      } else {
        pivots[0].rotation.x = 0.08 + c * 1.12;
        pivots[1].rotation.x = 0.08 + c * 1.24;
        pivots[2].rotation.x = 0.06 + c * 0.96;
      }
    }
    const avg = sum / fingers.length;
    mats.signal.emissiveIntensity = 0.75 + avg * 1.05;
  }

  // Initialize home pose
  applyJointAngles(JOINT_LIMITS.map((j) => j.home));
  applyFingerCurls(HAND_GESTURES.open);

  return {
    root,
    joints,
    fingers,
    eeAnchor,
    graspMount,
    materials: mats,
    applyJointAngles,
    applyFingerCurls,
  };
}
