/**
 * A small library of reusable, original GLSL helper chunks. Pure strings (no
 * GPU dependency) so they can be registered and resolved/tested anywhere.
 * Register with `registry.registerMany(defaultChunks)`.
 */

export const defaultChunks: Record<string, string> = {
  // Common constants.
  "aether/constants": /* glsl */ `
const float PI = 3.141592653589793;
const float TAU = 6.283185307179586;
`,

  // 2D rotation matrix.
  "aether/rotate2d": /* glsl */ `
mat2 rotate2d(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}
`,

  // HSV -> RGB (depends on nothing).
  "aether/hsv2rgb": /* glsl */ `
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
`,

  // Cheap hash-based value noise; depends on `aether/constants` to show nesting.
  "aether/valuenoise": /* glsl */ `
#include <aether/constants>
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`,
};
