/**
 * Three.js adapter: syncs a pure CameraRig onto a PerspectiveCamera.
 *
 * Imports `three`, so it only type-checks/runs after `npm install` (excluded
 * from the offline check via the `**/*.three.ts` glob). All "feel" lives in the
 * renderer-free CameraRig; this file is a thin, boring copy each frame.
 */

import { PerspectiveCamera } from "three";
import type { CameraRig } from "./CameraRig.js";

export class ThreeCameraController {
  readonly camera: PerspectiveCamera;

  constructor(
    private readonly rig: CameraRig,
    aspect = 1,
    near = 0.1,
    far = 100,
  ) {
    this.camera = new PerspectiveCamera(rig.fov, aspect, near, far);
    this.sync();
  }

  /** Update aspect ratio on resize and refresh the projection matrix. */
  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Copy the rig's current pose onto the camera. Call once per frame. */
  sync(): void {
    const p = this.rig.position;
    const t = this.rig.target;
    this.camera.position.set(p.x, p.y, p.z);
    this.camera.lookAt(t.x, t.y, t.z);
    if (this.camera.fov !== this.rig.fov) {
      this.camera.fov = this.rig.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
