/**
 * @gkucmierz/det-math — Zero-Float Rust WASM Bridge (Node.js + Browser)
 *
 * Loads `dist/det_math.wasm` with identical i64 ABI signatures to `src/fixed64.js`,
 * or falls back transparently to the bit-identical pure-JS BigInt SSoT when WASM is unavailable.
 */

import * as fixed64Js from './fixed64.js';

let cachedKernel = null;

async function readDefaultWasmBytes() {
  const wasmUrl = new URL('../dist/det_math.wasm', import.meta.url);
  if (wasmUrl.protocol === 'file:' && Boolean(globalThis.process?.versions?.node)) {
    const fsMod = await import('node:fs/promises');
    return fsMod.readFile(wasmUrl);
  }
  if (globalThis.fetch) {
    const res = await globalThis.fetch(wasmUrl);
    if (!res.ok) throw new Error(`Failed to fetch det_math.wasm (HTTP ${res.status})`);
    return res.arrayBuffer();
  }
  throw new Error('Unable to locate det_math.wasm in this runtime');
}

function wrapWasmExports(ex) {
  return Object.freeze({
    backend: 'wasm',
    FRAC_BITS: fixed64Js.FRAC_BITS,
    ONE: fixed64Js.ONE,
    HALF: fixed64Js.HALF,
    ZERO: fixed64Js.ZERO,
    PI: fixed64Js.PI,
    TWO_PI: fixed64Js.TWO_PI,
    HALF_PI: fixed64Js.HALF_PI,
    QUARTER_PI: fixed64Js.QUARTER_PI,
    fromInt: fixed64Js.fromInt,
    fromFloat: fixed64Js.fromFloat,
    fromDecimal: fixed64Js.fromDecimal,
    toFloat: fixed64Js.toFloat,
    toDecimal: fixed64Js.toDecimal,
    add: (a, b) => ex.f64_add(a, b),
    sub: (a, b) => ex.f64_sub(a, b),
    mul: (a, b) => ex.f64_mul(a, b),
    div: (a, b) => ex.f64_div(a, b),
    sqrt: (x) => ex.f64_sqrt(x),
    sin: (rad) => ex.f64_sin(rad),
    cos: (rad) => ex.f64_cos(rad),
    atan: (x) => ex.f64_atan(x),
    atan2: (y, x) => ex.f64_atan2(y, x),
    asin: (x) => ex.f64_asin(x),
    acos: (x) => ex.f64_acos(x),
    vec3Dot: (a, b) => ex.f64_vec3_dot(a[0], a[1], a[2], b[0], b[1], b[2]),
    vec3Len: (a) => ex.f64_vec3_len(a[0], a[1], a[2]),
    pointToSegmentDistSq: (px, py, pz, ax, ay, az, bx, by, bz) =>
      ex.f64_point_to_segment_dist_sq(px, py, pz, ax, ay, az, bx, by, bz),
    pointToSegmentHit: (px, py, pz, ax, ay, az, bx, by, bz, radius) =>
      ex.f64_point_to_segment_hit(px, py, pz, ax, ay, az, bx, by, bz, radius) !== 0,
    sinCos: (rad) => ({ sin: ex.f64_sin(rad), cos: ex.f64_cos(rad) }),
    vec3Add: fixed64Js.vec3Add,
    vec3Sub: fixed64Js.vec3Sub,
    vec3Scale: fixed64Js.vec3Scale,
    vec3Cross: fixed64Js.vec3Cross,
    vec3LenSq: (a) => ex.f64_vec3_dot(a[0], a[1], a[2], a[0], a[1], a[2]),
    vec3Normalize: fixed64Js.vec3Normalize,
    quatIdentity: fixed64Js.quatIdentity,
    quatMul: fixed64Js.quatMul,
    quatNormalize: fixed64Js.quatNormalize,
    quatFromAxisAngle: fixed64Js.quatFromAxisAngle,
    quatRotateVec3: fixed64Js.quatRotateVec3,
    quatPackSmallestThree: fixed64Js.quatPackSmallestThree,
    quatUnpackSmallestThree: fixed64Js.quatUnpackSmallestThree
  });
}

export async function loadDetMathWasm({ wasmBytes = null, allowJsFallback = true } = {}) {
  if (!wasmBytes && cachedKernel) return cachedKernel;
  try {
    const bytes = wasmBytes || (await readDefaultWasmBytes());
    const { instance } = await WebAssembly.instantiate(bytes, {});
    const wrapped = wrapWasmExports(instance.exports);
    if (!wasmBytes) cachedKernel = wrapped;
    return wrapped;
  } catch (err) {
    if (!allowJsFallback) throw err;
    return Object.freeze({ backend: 'js', ...fixed64Js });
  }
}

export function resetDetMathWasmCache() {
  cachedKernel = null;
}
