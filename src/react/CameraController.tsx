"use client";

/**
 * CameraController: drives the active R3F camera from the pure CameraRig.
 *
 * R3F owns the single render loop; we just feed it `delta` and the current
 * pointer each frame. All the motion "feel" lives in the renderer-free rig
 * (unit-tested in Module 4), so this component is a thin, declarative bridge.
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { CameraRig } from "@/engine/scene";
import { useMotionEnabled } from "./QualityProvider";

export interface CameraControllerProps {
  position?: [number, number, number];
  target?: [number, number, number];
  fov?: number;
  parallaxStrength?: number;
}

export function CameraController({
  position = [0, 0, 6],
  target = [0, 0, 0],
  fov = 45,
  parallaxStrength = 0.7,
}: CameraControllerProps) {
  const motion = useMotionEnabled();
  const rig = useMemo(
    () => new CameraRig({ position, target, fov, parallaxStrength, enableMotion: motion }),
    // Rebuild only if framing intent changes.
    [position, target, fov, parallaxStrength, motion],
  );

  useFrame((state, delta) => {
    // R3F normalizes pointer to [-1,1] with +Y up — exactly our convention.
    rig.update(delta, state.pointer.x, state.pointer.y, state.clock.elapsedTime);
    const cam = state.camera;
    cam.position.set(rig.position.x, rig.position.y, rig.position.z);
    cam.lookAt(rig.target.x, rig.target.y, rig.target.z);
    if ("fov" in cam && cam.fov !== rig.fov) {
      cam.fov = rig.fov;
      cam.updateProjectionMatrix();
    }
  });

  return null;
}
