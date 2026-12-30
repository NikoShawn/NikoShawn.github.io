import * as THREE from 'three';
import { JOINT_LIMITS } from './buildRobotRig';

const _eePos = new THREE.Vector3();
const _eeQuat = new THREE.Quaternion();
const _eeQuatInv = new THREE.Quaternion();
const _qErr = new THREE.Quaternion();
const _jPos = new THREE.Vector3();
const _jQuat = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _rVec = new THREE.Vector3();
const _lin = new THREE.Vector3();
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);

function solve6x6(A, b) {
  const M = [
    [A[0][0], A[0][1], A[0][2], A[0][3], A[0][4], A[0][5], b[0]],
    [A[1][0], A[1][1], A[1][2], A[1][3], A[1][4], A[1][5], b[1]],
    [A[2][0], A[2][1], A[2][2], A[2][3], A[2][4], A[2][5], b[2]],
    [A[3][0], A[3][1], A[3][2], A[3][3], A[3][4], A[3][5], b[3]],
    [A[4][0], A[4][1], A[4][2], A[4][3], A[4][4], A[4][5], b[4]],
    [A[5][0], A[5][1], A[5][2], A[5][3], A[5][4], A[5][5], b[5]],
  ];

  for (let col = 0; col < 6; col += 1) {
    let pivot = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < 6; r += 1) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivot = r;
      }
    }
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = Math.abs(M[col][col]) > 1e-10 ? M[col][col] : 1e-10;
    for (let c = col; c <= 6; c += 1) M[col][c] /= div;
    for (let r = 0; r < 6; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= 6; c += 1) M[r][c] -= factor * M[col][c];
    }
  }
  return [M[0][6], M[1][6], M[2][6], M[3][6], M[4][6], M[5][6]];
}

/**
 * Overhead precision claw orientation:
 * +Y_hand (wrist -> palm -> fingertips) points straight DOWN toward the tabletop object,
 * and +Z_hand (thumb-to-fingers jaw closure axis) lies tangentially so the camera
 * clearly sees the opposing thumb and 4 fingers clamping opposite sides of the workpiece.
 */
export function makeOverheadGraspQuat(localX, localZ) {
  const len = Math.hypot(localX, localZ) || 1;
  const rx = localX / len;
  const rz = localZ / len;
  const yAxis = new THREE.Vector3(rx * 0.14, -0.99, rz * 0.14).normalize();
  const tangent = new THREE.Vector3(-rz, 0, rx);
  const xAxis = new THREE.Vector3().crossVectors(yAxis, tangent).normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis),
  );
}

/**
 * Gentle forward-angled orientation for Pointer IK tracking so the 5-finger hand
 * naturally faces outward/forward as the visitor moves their cursor.
 */
export function makeForwardTrackQuat(nx, ny) {
  const yAxis = new THREE.Vector3(nx * 0.45, -0.58 + ny * 0.35, 0.72).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3().crossVectors(worldUp, yAxis);
  if (xAxis.lengthSq() < 1e-4) xAxis.set(1, 0, 0);
  else xAxis.normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis),
  );
}

/**
 * Upright, camera-facing friendly Wave target pose kept compact (maxY <= 1.18m)
 * so the entire arm and waving hand stay squarely centered inside the viewport.
 */
export function makeWaveTargetPose(baseX, elapsed) {
  const swing = Math.sin(elapsed * 4.4);
  const pos = new THREE.Vector3(
    baseX + 0.3 + swing * 0.15,
    0.96 + Math.cos(elapsed * 8.8) * 0.02,
    0.54,
  );
  // Palm inner face (+Z_hand) points directly toward viewer camera; fingers (+Y_hand) point UP & sway side-to-side
  const zAxis = new THREE.Vector3(0.34, 0.14, 0.93).normalize();
  const yApprox = new THREE.Vector3(swing * 0.36, 0.93, -0.1).normalize();
  const xAxis = new THREE.Vector3().crossVectors(yApprox, zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const quat = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis),
  );
  return { pos, quat };
}

/**
 * 6-DOF Damped Least Squares (DLS) Jacobian Pose IK with 7-DOF Null-Space Posture Control.
 * Simultaneously solves exact 3D EE position + 3D wrist orientation with natural elbow posture.
 */
export function solvePoseIK(rig, currentAngles, targetWorldPos, targetWorldQuat = null, options = {}) {
  const {
    iterations = 18,
    damping = 0.042,
    rotWeight = 0.9,
    nullGain = 0.14,
    maxStep = 0.24,
    comfortAngles = null,
    baseX = 0,
  } = options;

  const q = currentAngles.slice();
  const { joints, eeAnchor, handGroup, root } = rig;
  const lam2 = damping * damping;

  // Build natural elbow-up comfort vector aligned with target azimuth unless caller overrides
  let comfort = comfortAngles;
  if (!comfort) {
    const localX = targetWorldPos.x - baseX;
    const localZ = targetWorldPos.z;
    let j1Pref = Math.atan2(localZ, -localX);
    while (j1Pref - q[0] > Math.PI) j1Pref -= Math.PI * 2;
    while (j1Pref - q[0] < -Math.PI) j1Pref += Math.PI * 2;
    j1Pref = THREE.MathUtils.clamp(j1Pref, -Math.PI, Math.PI);
    comfort = [j1Pref, 0.55, 0.0, 1.55, 0.0, 1.05, 0.0];
  }

  const J = [
    new Float64Array(7),
    new Float64Array(7),
    new Float64Array(7),
    new Float64Array(7),
    new Float64Array(7),
    new Float64Array(7),
  ];
  const JJT = Array.from({ length: 6 }, () => new Float64Array(6));
  const err = new Float64Array(6);
  const dnull = new Float64Array(7);
  const Jdnull = new Float64Array(6);

  for (let it = 0; it < iterations; it += 1) {
    rig.applyJointAngles(q);
    root.updateMatrixWorld(true);
    eeAnchor.getWorldPosition(_eePos);
    handGroup.getWorldQuaternion(_eeQuat);

    err[0] = targetWorldPos.x - _eePos.x;
    err[1] = targetWorldPos.y - _eePos.y;
    err[2] = targetWorldPos.z - _eePos.z;

    let rotErrMag = 0;
    if (targetWorldQuat && rotWeight > 0) {
      _eeQuatInv.copy(_eeQuat).invert();
      _qErr.copy(targetWorldQuat).multiply(_eeQuatInv);
      if (_qErr.w < 0) {
        _qErr.x = -_qErr.x;
        _qErr.y = -_qErr.y;
        _qErr.z = -_qErr.z;
        _qErr.w = -_qErr.w;
      }
      const sinHalf = Math.hypot(_qErr.x, _qErr.y, _qErr.z);
      if (sinHalf > 1e-6) {
        const ang = 2 * Math.atan2(sinHalf, _qErr.w);
        rotErrMag = ang;
        const scale = (ang / sinHalf) * rotWeight;
        err[3] = _qErr.x * scale;
        err[4] = _qErr.y * scale;
        err[5] = _qErr.z * scale;
      } else {
        err[3] = 0;
        err[4] = 0;
        err[5] = 0;
      }
    } else {
      err[3] = 0;
      err[4] = 0;
      err[5] = 0;
    }

    const posErrMag = Math.hypot(err[0], err[1], err[2]);
    if (posErrMag < 0.00025 && rotErrMag < 0.003) {
      break;
    }

    // Build 6x7 geometric Jacobian
    for (let i = 0; i < 7; i += 1) {
      joints[i].getWorldPosition(_jPos);
      joints[i].getWorldQuaternion(_jQuat);
      _axis.copy(JOINT_LIMITS[i].axis === 'y' ? _axisY : _axisZ).applyQuaternion(_jQuat);
      _rVec.copy(_eePos).sub(_jPos);
      _lin.crossVectors(_axis, _rVec);

      J[0][i] = _lin.x;
      J[1][i] = _lin.y;
      J[2][i] = _lin.z;
      J[3][i] = targetWorldQuat && rotWeight > 0 ? _axis.x : 0;
      J[4][i] = targetWorldQuat && rotWeight > 0 ? _axis.y : 0;
      J[5][i] = targetWorldQuat && rotWeight > 0 ? _axis.z : 0;
    }

    // Compute J * J^T + lambda^2 * I_6
    for (let r = 0; r < 6; r += 1) {
      for (let c = r; c < 6; c += 1) {
        let s = r === c ? lam2 : 0;
        for (let k = 0; k < 7; k += 1) s += J[r][k] * J[c][k];
        JJT[r][c] = s;
        JJT[c][r] = s;
      }
    }

    const v = solve6x6(JJT, err);

    // Null-space comfort posture projection: (I - J^+ J) * dnull
    for (let i = 0; i < 7; i += 1) {
      dnull[i] = nullGain * (comfort[i] - q[i]);
    }
    for (let r = 0; r < 6; r += 1) {
      let s = 0;
      for (let k = 0; k < 7; k += 1) s += J[r][k] * dnull[k];
      Jdnull[r] = s;
    }
    const vNull = solve6x6(JJT, Jdnull);

    for (let i = 0; i < 7; i += 1) {
      let dq = dnull[i];
      for (let r = 0; r < 6; r += 1) {
        dq += J[r][i] * (v[r] - vNull[r]);
      }
      dq = THREE.MathUtils.clamp(dq, -maxStep, maxStep);
      q[i] = THREE.MathUtils.clamp(q[i] + dq, JOINT_LIMITS[i].min, JOINT_LIMITS[i].max);
    }
  }

  rig.applyJointAngles(q);
  root.updateMatrixWorld(true);
  eeAnchor.getWorldPosition(_eePos);
  const error = _eePos.distanceTo(targetWorldPos);
  return { angles: q, error, eePos: _eePos.clone() };
}
