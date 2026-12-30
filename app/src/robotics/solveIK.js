import * as THREE from 'three';
import { JOINT_LIMITS } from './buildRobotRig';

const _eeWorld = new THREE.Vector3();
const _jointWorldPos = new THREE.Vector3();
const _jointWorldQuat = new THREE.Quaternion();
const _invQuat = new THREE.Quaternion();
const _toEE = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

/**
 * Iterative damped CCD 7-DOF Inverse Kinematics solver.
 * Solves J6 -> J1 cleanly in each joint's local rotation plane with joint limits.
 * Returns the solved 7-element joint angle array and residual EE error (meters).
 */
export function solveArmIK(rig, currentAngles, targetWorldPos, options = {}) {
  const { iterations = 10, damping = 0.56, j7Target = 0 } = options;
  const angles = currentAngles.slice();
  const { joints, eeAnchor, root } = rig;

  rig.applyJointAngles(angles);
  root.updateMatrixWorld(true);

  for (let iter = 0; iter < iterations; iter += 1) {
    for (let i = 5; i >= 0; i -= 1) {
      const joint = joints[i];
      const lim = JOINT_LIMITS[i];

      joint.getWorldPosition(_jointWorldPos);
      joint.getWorldQuaternion(_jointWorldQuat);
      eeAnchor.getWorldPosition(_eeWorld);

      _invQuat.copy(_jointWorldQuat).invert();
      _toEE.copy(_eeWorld).sub(_jointWorldPos).applyQuaternion(_invQuat);
      _toTarget.copy(targetWorldPos).sub(_jointWorldPos).applyQuaternion(_invQuat);

      let delta = 0;
      if (lim.axis === 'y') {
        const lenEE = Math.hypot(_toEE.x, _toEE.z);
        const lenT = Math.hypot(_toTarget.x, _toTarget.z);
        if (lenEE < 1e-4 || lenT < 1e-4) continue;
        const aEE = Math.atan2(_toEE.x, _toEE.z);
        const aT = Math.atan2(_toTarget.x, _toTarget.z);
        delta = Math.atan2(Math.sin(aT - aEE), Math.cos(aT - aEE));
      } else {
        const lenEE = Math.hypot(_toEE.x, _toEE.y);
        const lenT = Math.hypot(_toTarget.x, _toTarget.y);
        if (lenEE < 1e-4 || lenT < 1e-4) continue;
        const aEE = Math.atan2(_toEE.y, _toEE.x);
        const aT = Math.atan2(_toTarget.y, _toTarget.x);
        delta = Math.atan2(Math.sin(aT - aEE), Math.cos(aT - aEE));
      }

      // Limit single-step angle swing for smooth, non-singular motion
      const step = THREE.MathUtils.clamp(delta * damping, -0.32, 0.32);
      angles[i] = THREE.MathUtils.clamp(angles[i] + step, lim.min, lim.max);

      if (lim.axis === 'y') {
        joint.rotation.y = angles[i];
      } else {
        joint.rotation.z = angles[i];
      }
      joint.updateMatrixWorld(true);
    }

    // Gentle wrist-roll stabilization
    angles[6] = THREE.MathUtils.clamp(j7Target, JOINT_LIMITS[6].min, JOINT_LIMITS[6].max);
    joints[6].rotation.y = angles[6];

    eeAnchor.getWorldPosition(_eeWorld);
    if (_eeWorld.distanceTo(targetWorldPos) < 0.004) {
      break;
    }
  }

  eeAnchor.getWorldPosition(_eeWorld);
  const error = _eeWorld.distanceTo(targetWorldPos);
  return { angles, error, eePos: _eeWorld.clone() };
}
