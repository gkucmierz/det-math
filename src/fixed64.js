/**
 * @gkucmierz/det-math — Fixed64 (Q32.32) Pure JavaScript BigInt SSoT
 *
 * 100% integer arithmetic (BigInt mimicking exact i64 / i128 semantics).
 * Bit-for-bit identical to the Rust #![no_std] WebAssembly kernel (`crates/det-math-wasm`).
 */

const kindOf = (v) => Object.prototype.toString.call(v).slice(8, -1).toLowerCase();

export const FRAC_BITS = 32n;
export const ONE = 1n << 32n; // 4294967296n
export const HALF = 1n << 31n; // 2147483648n
export const ZERO = 0n;
export const I64_MIN = -(1n << 63n);
export const I64_MAX = (1n << 63n) - 1n;

// Exact Q32.32 mathematical constants: round(constant * 2^32)
export const PI = 13493037705n;
export const TWO_PI = 26986075409n;
export const HALF_PI = 6746518852n;
export const QUARTER_PI = 3373259426n;
export const SIXTH_PI = 2248839617n;
export const DEG_TO_RAD = 74961321n; // round((pi / 180) * 2^32)
export const RAD_TO_DEG = 246083499208n; // round((180 / pi) * 2^32)

// Exact Q32.32 factorial reciprocals for minimax/Taylor sin & cos on [-pi/4, pi/4]
const INV_2 = 2147483648n; // 2^32 / 2!
const INV_6 = 715827883n; // round(2^32 / 3!)
const INV_24 = 178956971n; // round(2^32 / 4!)
const INV_120 = 35791394n; // round(2^32 / 5!)
const INV_720 = 5965232n; // round(2^32 / 6!)
const INV_5040 = 852176n; // round(2^32 / 7!)
const INV_40320 = 106522n; // round(2^32 / 8!)
const INV_362880 = 11836n; // round(2^32 / 9!)
const INV_3628800 = 1184n; // round(2^32 / 10!)
const INV_39916800 = 108n; // round(2^32 / 11!)

// Exact Q32.32 constants for folded atan on |t| <= tan(pi/12) = 2 - sqrt(3) ≈ 0.267949
const TAN_PI_12 = 1150833018n; // round((2 - sqrt(3)) * 2^32)
const TAN_PI_6 = 2479700525n; // round((1 / sqrt(3)) * 2^32)
const ATAN_C3 = 1431655765n; // round(2^32 / 3)
const ATAN_C5 = 858993459n; // round(2^32 / 5)
const ATAN_C7 = 613566757n; // round(2^32 / 7)
const ATAN_C9 = 477218588n; // round(2^32 / 9)
const ATAN_C11 = 390451572n; // round(2^32 / 11)
const ATAN_C13 = 330382100n; // round(2^32 / 13)

export const Q32_CONSTANTS = Object.freeze({
  PI,
  TWO_PI,
  HALF_PI,
  QUARTER_PI,
  SIXTH_PI,
  DEG_TO_RAD,
  RAD_TO_DEG,
  TAN_PI_12,
  TAN_PI_6,
  INV_2,
  INV_6,
  INV_24,
  INV_120,
  INV_720,
  INV_5040,
  INV_40320,
  INV_362880,
  INV_3628800,
  INV_39916800,
  ATAN_C3,
  ATAN_C5,
  ATAN_C7,
  ATAN_C9,
  ATAN_C11,
  ATAN_C13,
});

export const saturateI64 = (x) => {
  if (x > I64_MAX) return I64_MAX;
  if (x < I64_MIN) return I64_MIN;
  return x;
};

/**
 * Exact integer division with IEEE-754 Round-to-Nearest-Ties-to-Even.
 * Matches `div_round_even_i128` in Rust bit-for-bit.
 */
export const divRoundEven = (num, den) => {
  if (den === 0n) return num >= 0n ? I64_MAX : I64_MIN;
  const neg = (num < 0n) !== (den < 0n);
  const a = num < 0n ? -num : num;
  const b = den < 0n ? -den : den;
  let q = a / b;
  const r = a % b;
  const twiceR = r << 1n;
  if (twiceR > b || (twiceR === b && (q & 1n) === 1n)) {
    q += 1n;
  }
  return neg ? -q : q;
};

/**
 * Exact right-shift by `bits` with Round-to-Nearest-Ties-to-Even.
 * Matches `shr_round_even_i128` in Rust bit-for-bit.
 */
export const shrRoundEven = (val, bits) => {
  if (bits <= 0n) return val;
  const neg = val < 0n;
  const a = neg ? -val : val;
  const mask = (1n << bits) - 1n;
  const half = 1n << (bits - 1n);
  let q = a >> bits;
  const rem = a & mask;
  if (rem > half || (rem === half && (q & 1n) === 1n)) {
    q += 1n;
  }
  return neg ? -q : q;
};

/**
 * Exact integer floor square root for non-negative BigInt (Newton-Raphson).
 */
export const isqrtBigInt = (n) => {
  if (n <= 0n) return 0n;
  if (n < 4n) return 1n;
  const bitLen = BigInt(n.toString(2).length);
  let x = 1n << ((bitLen + 1n) >> 1n);
  while (true) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
};

export const fromInt = (n) => {
  const b = kindOf(n) === 'bigint' ? n : BigInt(Math.trunc(Number(n) || 0));
  return saturateI64(b << FRAC_BITS);
};

/**
 * Converts a JS number to Q32.32 ONLY at boundary ingestion (never inside deterministic loops).
 */
export const fromFloat = (x) => {
  const num = Number(x);
  if (!Number.isFinite(num)) return num < 0 ? I64_MIN : I64_MAX;
  return saturateI64(BigInt(Math.round(num * 4294967296)));
};

/**
 * Parses an exact decimal string (e.g. "-123.456789") into Q32.32 using pure integer math (zero float!).
 */
export const fromDecimal = (str) => {
  const clean = String(str ?? '').trim();
  if (!clean) return 0n;
  const match = clean.match(/^([+-])?(\d+)(?:\.(\d+))?$/);
  if (!match) throw new Error(`Invalid decimal string for Fixed64: "${clean}"`);
  const neg = match[1] === '-';
  const intPart = BigInt(match[2]);
  const fracStr = match[3] || '';
  let total = intPart << FRAC_BITS;
  if (fracStr.length > 0) {
    const scale10 = 10n ** BigInt(fracStr.length);
    const fracScaled = divRoundEven(BigInt(fracStr) << FRAC_BITS, scale10);
    total += fracScaled;
  }
  return saturateI64(neg ? -total : total);
};

export const toFloat = (q) => Number(q) / 4294967296;

export const toDecimal = (q, decimals = 6) => {
  const digits = Math.max(0, Math.min(10, Math.trunc(Number(decimals) || 0)));
  const neg = q < 0n;
  const absQ = neg ? -q : q;
  const scale10 = 10n ** BigInt(digits);
  const scaled = shrRoundEven(absQ * scale10, FRAC_BITS);
  const intPart = scaled / scale10;
  if (digits === 0) return `${neg && intPart !== 0n ? '-' : ''}${intPart}`;
  const fracPart = (scaled % scale10).toString().padStart(digits, '0');
  const sign = neg && (intPart !== 0n || scaled !== 0n) ? '-' : '';
  return `${sign}${intPart}.${fracPart}`;
};

export const add = (a, b) => saturateI64(a + b);
export const sub = (a, b) => saturateI64(a - b);
export const neg = (a) => (a === I64_MIN ? I64_MAX : -a);
export const abs = (a) => (a < 0n ? neg(a) : a);
export const min = (a, b) => (a < b ? a : b);
export const max = (a, b) => (a > b ? a : b);
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const mul = (a, b) => saturateI64(shrRoundEven(a * b, FRAC_BITS));

export const div = (a, b) => {
  if (b === 0n) return a >= 0n ? I64_MAX : I64_MIN;
  return saturateI64(divRoundEven(a << FRAC_BITS, b));
};

export const lerp = (a, b, t) => add(a, mul(sub(b, a), t));

/**
 * Exact Q32.32 square root rounded to nearest-even (0.5 ULP) via 128-bit integer Newton isqrt.
 */
export const sqrt = (x) => {
  if (x <= 0n) return 0n;
  const doubled = isqrtBigInt(x << 34n);
  return saturateI64(shrRoundEven(doubled, 1n));
};

const sinPolySmall = (u) => {
  const u2 = mul(u, u);
  // Horner evaluation: u * (1 - u^2/3! + u^4/5! - u^6/7! + u^8/9! - u^10/11!)
  let acc = INV_39916800;
  acc = INV_362880 - mul(acc, u2);
  acc = INV_5040 - mul(acc, u2);
  acc = INV_120 - mul(acc, u2);
  acc = INV_6 - mul(acc, u2);
  acc = ONE - mul(acc, u2);
  return clamp(mul(u, acc), -ONE, ONE);
};

const cosPolySmall = (u) => {
  const u2 = mul(u, u);
  // Horner evaluation: 1 - u^2/2! + u^4/4! - u^6/6! + u^8/8! - u^10/10!
  let acc = INV_3628800;
  acc = INV_40320 - mul(acc, u2);
  acc = INV_720 - mul(acc, u2);
  acc = INV_24 - mul(acc, u2);
  acc = INV_2 - mul(acc, u2);
  return clamp(ONE - mul(acc, u2), -ONE, ONE);
};

/**
 * Deterministic sin & cos for arbitrary Q32.32 radians (exact quadrant reduction into [-pi/4, pi/4]).
 */
export const sinCos = (rad) => {
  const q = divRoundEven(rad, HALF_PI);
  const u = rad - q * HALF_PI;
  const s = sinPolySmall(u);
  const c = cosPolySmall(u);
  const quad = Number(((q % 4n) + 4n) % 4n);
  if (quad === 0) return { sin: s, cos: c };
  if (quad === 1) return { sin: c, cos: -s };
  if (quad === 2) return { sin: -s, cos: -c };
  return { sin: -c, cos: s };
};

export const sin = (rad) => sinCos(rad).sin;
export const cos = (rad) => sinCos(rad).cos;

/**
 * Deterministic atan(r) for 0 <= r <= 1 using exact pi/6 folding into |t| <= 2 - sqrt(3) ≈ 0.268.
 */
const atanUnit = (r) => {
  let t = r;
  let offset = 0n;
  if (r > TAN_PI_12) {
    t = div(r - TAN_PI_6, ONE + mul(r, TAN_PI_6));
    offset = SIXTH_PI;
  }
  const t2 = mul(t, t);
  // Horner: t * (1 - t^2/3 + t^4/5 - t^6/7 + t^8/9 - t^10/11 + t^12/13)
  let acc = ATAN_C13;
  acc = ATAN_C11 - mul(acc, t2);
  acc = ATAN_C9 - mul(acc, t2);
  acc = ATAN_C7 - mul(acc, t2);
  acc = ATAN_C5 - mul(acc, t2);
  acc = ATAN_C3 - mul(acc, t2);
  acc = ONE - mul(acc, t2);
  return offset + mul(t, acc);
};

export const atan = (x) => {
  if (x === 0n) return 0n;
  const negSign = x < 0n;
  const ax = abs(x);
  const res = ax <= ONE ? atanUnit(ax) : HALF_PI - atanUnit(div(ONE, ax));
  return negSign ? -res : res;
};

export const atan2 = (y, x) => {
  if (x === 0n && y === 0n) return 0n;
  const ax = abs(x);
  const ay = abs(y);
  let base;
  if (ax >= ay) {
    base = atanUnit(div(ay, ax));
  } else {
    base = HALF_PI - atanUnit(div(ax, ay));
  }
  if (x < 0n) {
    base = PI - base;
  }
  return y < 0n ? -base : base;
};

export const asin = (x) => {
  const cx = clamp(x, -ONE, ONE);
  const rem = ONE - mul(cx, cx);
  return atan2(cx, sqrt(rem));
};

export const acos = (x) => sub(HALF_PI, asin(x));

// ---------------------------------------------------------------------------
// Deterministic 3D Vector, Quaternion & Authoritative Hit-Test Kernel
// ---------------------------------------------------------------------------

export const vec3Add = (a, b) => [add(a[0], b[0]), add(a[1], b[1]), add(a[2], b[2])];
export const vec3Sub = (a, b) => [sub(a[0], b[0]), sub(a[1], b[1]), sub(a[2], b[2])];
export const vec3Scale = (a, s) => [mul(a[0], s), mul(a[1], s), mul(a[2], s)];

export const vec3Dot = (a, b) => {
  const sum = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return saturateI64(shrRoundEven(sum, FRAC_BITS));
};

export const vec3Cross = (a, b) => [
  saturateI64(shrRoundEven(a[1] * b[2] - a[2] * b[1], FRAC_BITS)),
  saturateI64(shrRoundEven(a[2] * b[0] - a[0] * b[2], FRAC_BITS)),
  saturateI64(shrRoundEven(a[0] * b[1] - a[1] * b[0], FRAC_BITS))
];

export const vec3LenSq = (a) => vec3Dot(a, a);
export const vec3Len = (a) => sqrt(vec3LenSq(a));

export const vec3Normalize = (a) => {
  const len = vec3Len(a);
  if (len <= 0n) return [0n, 0n, 0n];
  return [div(a[0], len), div(a[1], len), div(a[2], len)];
};

export const quatIdentity = () => [0n, 0n, 0n, ONE];

export const quatMul = (a, b) => [
  saturateI64(shrRoundEven(a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], FRAC_BITS)),
  saturateI64(shrRoundEven(a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], FRAC_BITS)),
  saturateI64(shrRoundEven(a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], FRAC_BITS)),
  saturateI64(shrRoundEven(a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2], FRAC_BITS))
];

export const quatNormalize = (q) => {
  const normSq = saturateI64(
    shrRoundEven(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3], FRAC_BITS)
  );
  const len = sqrt(normSq);
  if (len <= 0n) return quatIdentity();
  return [div(q[0], len), div(q[1], len), div(q[2], len), div(q[3], len)];
};

export const quatFromAxisAngle = (axis, angleRad) => {
  const n = vec3Normalize(axis);
  const halfAngle = shrRoundEven(angleRad, 1n);
  const { sin: s, cos: c } = sinCos(halfAngle);
  return quatNormalize([mul(n[0], s), mul(n[1], s), mul(n[2], s), c]);
};

export const quatRotateVec3 = (v, q) => {
  const qv = [q[0], q[1], q[2]];
  const t = vec3Scale(vec3Cross(qv, v), 2n << FRAC_BITS);
  const qwT = vec3Scale(t, q[3]);
  const qvCrossT = vec3Cross(qv, t);
  return vec3Add(vec3Add(v, qwT), qvCrossT);
};

/**
 * Exact Smallest-Three quaternion wire quantization (packs unit Q32.32 quaternion into
 * `{ largestIdx: 0..3, c0, c1, c2 }` where each component is Int16 in [-32767, 32767]).
 */
const INV_SQRT2_Q32 = 3037000500n; // round((1 / sqrt(2)) * 2^32)
const PACK_SCALE = 32767n;

export const quatPackSmallestThree = (q) => {
  const norm = quatNormalize(q);
  let largestIdx = 0;
  let largestAbs = abs(norm[0]);
  for (let i = 1; i < 4; i += 1) {
    const a = abs(norm[i]);
    if (a > largestAbs) {
      largestAbs = a;
      largestIdx = i;
    }
  }
  const signFlip = norm[largestIdx] < 0n ? -1n : 1n;
  const comps = [];
  for (let i = 0; i < 4; i += 1) {
    if (i === largestIdx) continue;
    const scaled = divRoundEven(norm[i] * signFlip * PACK_SCALE, INV_SQRT2_Q32);
    const clamped = clamp(scaled, -PACK_SCALE, PACK_SCALE);
    comps.push(Number(clamped));
  }
  return { largestIdx, c0: comps[0], c1: comps[1], c2: comps[2] };
};

export const quatUnpackSmallestThree = ({ largestIdx, c0, c1, c2 }) => {
  const vals = [c0, c1, c2].map((c) =>
    divRoundEven(BigInt(Math.trunc(Number(c) || 0)) * INV_SQRT2_Q32, PACK_SCALE)
  );
  const sumSq = shrRoundEven(
    vals[0] * vals[0] + vals[1] * vals[1] + vals[2] * vals[2],
    FRAC_BITS
  );
  const missing = sqrt(max(0n, ONE - sumSq));
  const out = [0n, 0n, 0n, 0n];
  let cursor = 0;
  for (let i = 0; i < 4; i += 1) {
    if (i === largestIdx) {
      out[i] = missing;
    } else {
      out[i] = vals[cursor];
      cursor += 1;
    }
  }
  return quatNormalize(out);
};

/**
 * Exact 100% integer swept-segment vs point squared distance in Q32.32 (ZERO float, ZERO sqrt, ZERO trig!).
 * Used for bit-identical authoritative projectile hit validation across client & server.
 */
export const pointToSegmentDistSq = (px, py, pz, ax, ay, az, bx, by, bz) => {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;

  const abLenSq = abx * abx + aby * aby + abz * abz;
  let cx;
  let cy;
  let cz;

  if (abLenSq <= 0n) {
    cx = ax;
    cy = ay;
    cz = az;
  } else {
    const proj = apx * abx + apy * aby + apz * abz;
    if (proj <= 0n) {
      cx = ax;
      cy = ay;
      cz = az;
    } else if (proj >= abLenSq) {
      cx = bx;
      cy = by;
      cz = bz;
    } else {
      let tQ32;
      if (abLenSq > (1n << 92n)) {
        tQ32 = divRoundEven(proj, abLenSq >> FRAC_BITS);
      } else {
        tQ32 = divRoundEven(proj << FRAC_BITS, abLenSq);
      }
      tQ32 = clamp(tQ32, 0n, ONE);
      cx = ax + shrRoundEven(abx * tQ32, FRAC_BITS);
      cy = ay + shrRoundEven(aby * tQ32, FRAC_BITS);
      cz = az + shrRoundEven(abz * tQ32, FRAC_BITS);
    }
  }

  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return saturateI64(shrRoundEven(dx * dx + dy * dy + dz * dz, FRAC_BITS));
};

export const pointToSegmentHit = (px, py, pz, ax, ay, az, bx, by, bz, radius) => {
  if (radius < 0n) return false;
  const distSq = pointToSegmentDistSq(px, py, pz, ax, ay, az, bx, by, bz);
  const radSq = mul(radius, radius);
  return distSq <= radSq;
};
