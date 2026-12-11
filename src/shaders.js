/**
 * Scalarverse — GLSL programs.
 * Star Points use an additive glow sprite with per-star twinkle;
 * the nebula is a camera-anchored backdrop sphere whose spectral field
 * is driven by the same cluster model that places the stars.
 */

export const starVertex = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;
uniform float uTime;
uniform float uScale;
uniform float uTwinkle;
varying vec3 vColor;
varying float vGlow;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 1.0 - uTwinkle * 0.22 * (0.5 + 0.5 * sin(uTime * 1.9 + aPhase * 6.2831853));
  vColor = aColor;
  vGlow = tw;
  // Capped at 120px: uncapped 1/d growth let close-up sprites swallow the
  // whole frame (fill-rate collapse — the "stuck" feel) and merge neighbouring
  // points into one blob that could not be picked apart. The cap only binds
  // closer than ~0.35 world units; every normal framing is untouched.
  gl_PointSize = min(120.0, max(1.0, aSize * uScale * tw / max(0.001, -mv.z)));
  gl_Position = projectionMatrix * mv;
}`;

export const starFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vGlow;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = length(q) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 10.0);
  float halo = exp(-r * 3.4) * 0.32;
  float a = (core + halo) * vGlow;
  gl_FragColor = vec4(vColor * (0.6 + core), a);
}`;

export const nebulaVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const nebulaFragment = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime;
uniform vec4 uClusters[8];
float hash13(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(11.3, 7.1, 5.7);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 dir = normalize(vDir);
  float base = fbm(dir * 3.1 + vec3(0.0, uTime * 0.008, 0.0));
  float ridged = fbm(dir * 6.7 + vec3(4.7, -uTime * 0.005, 2.1));
  float field = base * 0.72 + ridged * 0.38;
  float glow = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 cp = uClusters[i].xyz * 2.1;
    float dd = distance(dir * 2.2, cp);
    glow += uClusters[i].w * exp(-dd * dd * 1.9);
  }
  vec3 deep = vec3(0.012, 0.020, 0.055);
  vec3 mid  = vec3(0.045, 0.085, 0.190);
  vec3 warm = vec3(0.230, 0.110, 0.240);
  vec3 teal = vec3(0.055, 0.170, 0.220);
  vec3 col = deep;
  col = mix(col, mid, smoothstep(0.25, 0.95, field));
  col = mix(col, teal, smoothstep(0.45, 1.05, field * ridged * 1.6) * 0.55);
  col = mix(col, warm, clamp(glow * 1.7, 0.0, 0.85));
  col += vec3(0.020, 0.030, 0.060) * pow(field, 3.0);
  gl_FragColor = vec4(col, 1.0);
}`;
