import { describe, expect, it } from "bun:test";
import { CameraRig } from "../CameraRig.js";

describe("CameraRig", () => {
  it("starts settled at its base framing", () => {
    const rig = new CameraRig({ position: [0, 0, 5], target: [0, 0, 0], fov: 50 });
    expect(rig.position.toArray()).toEqual([0, 0, 5]);
    expect(rig.target.toArray()).toEqual([0, 0, 0]);
    expect(rig.fov).toBe(50);
  });

  it("applies pointer parallax toward the pointer direction", () => {
    const rig = new CameraRig({ position: [0, 0, 5], parallaxStrength: 1, damping: 50 });
    // Hold pointer to the right/up and integrate a while.
    for (let i = 0; i < 120; i++) rig.update(1 / 60, 1, 1, 0);
    expect(rig.position.x).toBeGreaterThan(0.5);
    expect(rig.position.y).toBeGreaterThan(0.5);
  });

  it("disables parallax and breathing when motion is off (reduced motion)", () => {
    const rig = new CameraRig({
      position: [0, 0, 5],
      fov: 50,
      parallaxStrength: 1,
      fovBreathAmplitude: 5,
      enableMotion: false,
    });
    for (let i = 0; i < 120; i++) rig.update(1 / 60, 1, 1, i / 60);
    expect(rig.position.x).toBeCloseTo(0, 6);
    expect(rig.position.y).toBeCloseTo(0, 6);
    expect(rig.fov).toBe(50); // no breathing
  });

  it("FOV breathing stays within the configured amplitude", () => {
    const amp = 2;
    const rig = new CameraRig({ fov: 50, fovBreathAmplitude: amp, fovBreathSpeed: 3 });
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 2000; i++) {
      rig.update(1 / 60, 0, 0, i / 60);
      min = Math.min(min, rig.fov);
      max = Math.max(max, rig.fov);
    }
    expect(max).toBeLessThanOrEqual(50 + amp + 1e-6);
    expect(min).toBeGreaterThanOrEqual(50 - amp - 1e-6);
    expect(max).toBeGreaterThan(50); // it actually moves
  });

  it("dolly changes distance to the target along the view axis", () => {
    const rig = new CameraRig({ position: [0, 0, 5], target: [0, 0, 0], damping: 100 });
    rig.dolly(-2); // move 2 units closer
    for (let i = 0; i < 240; i++) rig.update(1 / 60, 0, 0, 0);
    expect(rig.position.z).toBeCloseTo(3, 1);
  });

  it("re-frames toward a new base via setBase", () => {
    const rig = new CameraRig({ position: [0, 0, 5], damping: 50 });
    rig.setBase([10, 0, 5], [0, 0, 0]);
    for (let i = 0; i < 240; i++) rig.update(1 / 60, 0, 0, 0);
    expect(rig.position.x).toBeCloseTo(10, 1);
  });
});
