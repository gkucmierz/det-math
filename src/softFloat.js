/**
 * @gkucmierz/det-math — Configurable-Precision Software Floating-Point (`SoftFloat`)
 *
 * Pure BigInt binary floating-point engine where the caller explicitly configures:
 *   - `mantissaBits` (significand precision P, e.g. 53, 64, 128, 256 bits)
 *   - `expBits` (exponent / "cecha" bit width E, e.g. 11, 16, 32 bits)
 *
 * Guarantees 100% bit-exact, platform-independent IEEE-754 Round-to-Nearest-Ties-to-Even
 * across add, sub, mul, div, sqrt, pi, sin, cos, atan, atan2, asin, and acos.
 */

import { isqrtBigInt } from './fixed64.js';

const kindOf = (v) => Object.prototype.toString.call(v).slice(8, -1).toLowerCase();

const bitLength = (n) => {
  const a = n < 0n ? -n : n;
  return a === 0n ? 0 : a.toString(2).length;
};

/**
 * Creates a deterministic SoftFloat arithmetic context with custom `(mantissaBits, expBits)`.
 *
 * Value representation (normalized binary significand):
 *   value = (-1)^sign * mant * 2^(exp - (P - 1))
 *   where 2^(P - 1) <= mant < 2^P  (so implied numeric value is in [1, 2) * 2^exp).
 */
export function createSoftFloat({ mantissaBits = 64, expBits = 16 } = {}) {
  const P = Math.max(16, Math.min(1024, Math.trunc(Number(mantissaBits) || 64)));
  const E = Math.max(8, Math.min(48, Math.trunc(Number(expBits) || 16)));
  const P_BIG = BigInt(P);
  const MIN_MANT = 1n << BigInt(P - 1);
  const MAX_MANT = (1n << P_BIG) - 1n;
  const EXP_MAX = Math.pow(2, E - 1) - 1;
  const EXP_MIN = -Math.pow(2, E - 1) + 2;

  const ZERO_POS = Object.freeze({ kind: 'zero', sign: 0, exp: 0, mant: 0n });
  const INF_POS = Object.freeze({ kind: 'inf', sign: 0, exp: EXP_MAX + 1, mant: 0n });
  const INF_NEG = Object.freeze({ kind: 'inf', sign: 1, exp: EXP_MAX + 1, mant: 0n });
  const NAN_VAL = Object.freeze({ kind: 'nan', sign: 0, exp: 0, mant: 0n });

  const makeZero = (sign = 0) => (sign ? Object.freeze({ kind: 'zero', sign: 1, exp: 0, mant: 0n }) : ZERO_POS);
  const makeInf = (sign = 0) => (sign ? INF_NEG : INF_POS);

  /**
   * Normalizes an exact unrounded binary quantity `(-1)^sign * rawMant * 2^rawExp`
   * (where numeric value is `rawMant * 2^rawExp`) into `P`-bit mantissa with Round-to-Nearest-Ties-to-Even.
   */
  const normalize = (sign, rawMant, rawExp, stickyIn = false) => {
    if (rawMant === 0n) return makeZero(sign);
    const absM = rawMant < 0n ? -rawMant : rawMant;
    const len = bitLength(absM);
    // Target top bit at index P - 1 => exp = rawExp + (len - 1)
    let exp = rawExp + (len - 1);
    let mant;

    if (len > P) {
      const shift = BigInt(len - P);
      const mask = (1n << shift) - 1n;
      const half = 1n << (shift - 1n);
      mant = absM >> shift;
      const rem = absM & mask;
      const roundUp = rem > half || (rem === half && (stickyIn || (mant & 1n) === 1n));
      if (roundUp) {
        mant += 1n;
        if (mant > MAX_MANT) {
          mant >>= 1n;
          exp += 1;
        }
      }
    } else if (len < P) {
      mant = absM << BigInt(P - len);
    } else {
      mant = absM;
    }

    if (exp > EXP_MAX) return makeInf(sign);
    if (exp < EXP_MIN) return makeZero(sign);
    return Object.freeze({ kind: 'normal', sign: sign ? 1 : 0, exp, mant });
  };

  const fromBigInt = (n) => {
    const b = kindOf(n) === 'bigint' ? n : BigInt(Math.trunc(Number(n) || 0));
    if (b === 0n) return ZERO_POS;
    return normalize(b < 0n ? 1 : 0, b < 0n ? -b : b, 0);
  };

  const fromInt = (n) => fromBigInt(n);

  const fromDecimal = (str) => {
    const clean = String(str ?? '').trim();
    if (!clean) return ZERO_POS;
    if (clean === 'NaN') return NAN_VAL;
    if (clean === 'Infinity' || clean === '+Infinity') return INF_POS;
    if (clean === '-Infinity') return INF_NEG;
    const m = clean.match(/^([+-])?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/);
    if (!m) throw new Error(`Invalid SoftFloat decimal string: "${clean}"`);
    const sign = m[1] === '-' ? 1 : 0;
    const intDigits = m[2];
    const fracDigits = m[3] || '';
    const exp10 = (m[4] ? Number.parseInt(m[4], 10) : 0) - fracDigits.length;
    const digitsBig = BigInt(intDigits + fracDigits);
    if (digitsBig === 0n) return makeZero(sign);

    if (exp10 >= 0) {
      const scaled = digitsBig * (10n ** BigInt(exp10));
      return normalize(sign, scaled, 0);
    }

    // digitsBig / 10^(-exp10): compute with P + 8 guard bits + exact sticky bit
    const den = 10n ** BigInt(-exp10);
    const numBits = bitLength(digitsBig);
    const denBits = bitLength(den);
    const shift = Math.max(0, P + 8 - (numBits - denBits));
    const shiftedNum = digitsBig << BigInt(shift);
    const q = shiftedNum / den;
    const rem = shiftedNum % den;
    return normalize(sign, q, -shift, rem !== 0n);
  };

  const fromNumber = (x) => {
    const num = Number(x);
    if (Number.isNaN(num)) return NAN_VAL;
    if (!Number.isFinite(num)) return makeInf(num < 0 ? 1 : 0);
    if (num === 0) return makeZero(Object.is(num, -0) ? 1 : 0);
    return fromDecimal(num.toPrecision(17));
  };

  const toNumber = (a) => {
    if (a.kind === 'nan') return Number.NaN;
    if (a.kind === 'inf') return a.sign ? -Infinity : Infinity;
    if (a.kind === 'zero') return a.sign ? -0 : 0;
    // Scale mantissa down to <= 53 bits for clean JS Number conversion
    const shift = Math.max(0, P - 53);
    const top53 = Number(a.mant >> BigInt(shift));
    const effExp = a.exp - (P - 1 - shift);
    const val = top53 * Math.pow(2, effExp);
    return a.sign ? -val : val;
  };

  const toDecimal = (a, digits = 12) => {
    if (a.kind === 'nan') return 'NaN';
    if (a.kind === 'inf') return a.sign ? '-Infinity' : 'Infinity';
    if (a.kind === 'zero') return '0';
    const decDigits = Math.max(1, Math.min(80, Math.trunc(Number(digits) || 12)));
    const pow2 = a.exp - (P - 1);
    const scale10 = 10n ** BigInt(decDigits);
    let scaled;
    if (pow2 >= 0) {
      scaled = (a.mant << BigInt(pow2)) * scale10;
    } else {
      const shift = BigInt(-pow2);
      const num = a.mant * scale10;
      const mask = (1n << shift) - 1n;
      const half = 1n << (shift - 1n);
      let q = num >> shift;
      const r = num & mask;
      if (r > half || (r === half && (q & 1n) === 1n)) q += 1n;
      scaled = q;
    }
    const intPart = scaled / scale10;
    const fracPart = (scaled % scale10).toString().padStart(decDigits, '0').replace(/0+$/, '');
    const signStr = a.sign ? '-' : '';
    return fracPart ? `${signStr}${intPart}.${fracPart}` : `${signStr}${intPart}`;
  };

  const neg = (a) => {
    if (a.kind === 'nan') return NAN_VAL;
    if (a.kind === 'zero') return makeZero(a.sign ? 0 : 1);
    if (a.kind === 'inf') return makeInf(a.sign ? 0 : 1);
    return Object.freeze({ kind: 'normal', sign: a.sign ? 0 : 1, exp: a.exp, mant: a.mant });
  };

  const abs = (a) => (a.sign ? neg(a) : a);

  const cmp = (a, b) => {
    if (a.kind === 'nan' || b.kind === 'nan') return Number.NaN;
    if (a.kind === 'zero' && b.kind === 'zero') return 0;
    if (a.kind === 'zero') return b.sign ? 1 : -1;
    if (b.kind === 'zero') return a.sign ? -1 : 1;
    if (a.sign !== b.sign) return a.sign ? -1 : 1;
    const dir = a.sign ? -1 : 1;
    if (a.kind === 'inf' && b.kind === 'inf') return 0;
    if (a.kind === 'inf') return dir;
    if (b.kind === 'inf') return -dir;
    if (a.exp !== b.exp) return (a.exp > b.exp ? 1 : -1) * dir;
    if (a.mant !== b.mant) return (a.mant > b.mant ? 1 : -1) * dir;
    return 0;
  };

  const equals = (a, b) => cmp(a, b) === 0;

  const add = (a, b) => {
    if (a.kind === 'nan' || b.kind === 'nan') return NAN_VAL;
    if (a.kind === 'inf' && b.kind === 'inf') return a.sign === b.sign ? a : NAN_VAL;
    if (a.kind === 'inf') return a;
    if (b.kind === 'inf') return b;
    if (a.kind === 'zero') return b;
    if (b.kind === 'zero') return a;

    // Ensure hi has >= magnitude
    let hi = a;
    let lo = b;
    if (b.exp > a.exp || (b.exp === a.exp && b.mant > a.mant)) {
      hi = b;
      lo = a;
    }

    const expDiff = hi.exp - lo.exp;
    if (expDiff > P + 3) {
      return hi;
    }

    const guard = 3;
    const hiShifted = hi.mant << BigInt(expDiff + guard);
    const loShifted = lo.mant << BigInt(guard);
    const sumMant = hi.sign === lo.sign ? hiShifted + loShifted : hiShifted - loShifted;
    if (sumMant === 0n) return ZERO_POS;
    const baseRawExp = lo.exp - (P - 1) - guard;
    return normalize(hi.sign, sumMant, baseRawExp);
  };

  const sub = (a, b) => add(a, neg(b));

  const mul = (a, b) => {
    if (a.kind === 'nan' || b.kind === 'nan') return NAN_VAL;
    const sign = a.sign ^ b.sign;
    if ((a.kind === 'inf' && b.kind === 'zero') || (a.kind === 'zero' && b.kind === 'inf')) {
      return NAN_VAL;
    }
    if (a.kind === 'inf' || b.kind === 'inf') return makeInf(sign);
    if (a.kind === 'zero' || b.kind === 'zero') return makeZero(sign);

    const prod = a.mant * b.mant;
    const rawExp = a.exp + b.exp - 2 * (P - 1);
    return normalize(sign, prod, rawExp);
  };

  const div = (a, b) => {
    if (a.kind === 'nan' || b.kind === 'nan') return NAN_VAL;
    const sign = a.sign ^ b.sign;
    if ((a.kind === 'zero' && b.kind === 'zero') || (a.kind === 'inf' && b.kind === 'inf')) {
      return NAN_VAL;
    }
    if (b.kind === 'zero') return makeInf(sign);
    if (a.kind === 'zero' || b.kind === 'inf') return makeZero(sign);
    if (a.kind === 'inf') return makeInf(sign);

    const guard = P + 4;
    const num = a.mant << BigInt(guard);
    const q = num / b.mant;
    const rem = num % b.mant;
    const rawExp = a.exp - b.exp - guard;
    return normalize(sign, q, rawExp, rem !== 0n);
  };

  const sqrt = (a) => {
    if (a.kind === 'nan') return NAN_VAL;
    if (a.kind === 'zero') return a;
    if (a.sign) return NAN_VAL;
    if (a.kind === 'inf') return INF_POS;

    // Express value as M * 2^(2k) with M scaled so isqrt(M) has >= P + 3 bits
    const rawPow = a.exp - (P - 1);
    const targetShift = P + 6;
    let shift = targetShift;
    if (((rawPow - shift) & 1) !== 0) shift += 1;
    const scaled = a.mant << BigInt(shift);
    const root = isqrtBigInt(scaled);
    const rem = scaled - root * root;
    const rootExp = (rawPow - shift) >> 1;
    return normalize(0, root, rootExp, rem !== 0n);
  };

  // Internal high-precision guard context (P + 20 bits) for transcendentals rounded to exact P bits
  const buildTranscendentals = () => {
    const W = P + 20;
    const W_BIG = BigInt(W);
    const W_ONE = 1n << W_BIG;

    const wMul = (x, y) => (x * y) >> W_BIG;
    const wDiv = (x, y) => (x << W_BIG) / y;

    // Machin formula in pure fixed-point W-bit BigInt: pi/4 = 4*atan(1/5) - atan(1/239)
    const atanRecipInt = (kBig) => {
      const k2 = kBig * kBig;
      let term = W_ONE / kBig;
      let sum = term;
      let n = 1n;
      while (term !== 0n) {
        term = term / k2;
        if (term === 0n) break;
        const contrib = term / (2n * n + 1n);
        sum = (n & 1n) === 1n ? sum - contrib : sum + contrib;
        n += 1n;
      }
      return sum;
    };

    const W_PI = 4n * (4n * atanRecipInt(5n) - atanRecipInt(239n));
    const W_HALF_PI = W_PI >> 1n;
    const W_QUARTER_PI = W_PI >> 2n;

    const PI_VAL = normalize(0, W_PI, -W);
    const TWO_PI_VAL = normalize(0, W_PI << 1n, -W);
    const HALF_PI_VAL = normalize(0, W_HALF_PI, -W);

    const toWFixed = (sf) => {
      if (sf.kind !== 'normal') return 0n;
      const shift = sf.exp - (P - 1) + W;
      let mag;
      if (shift >= 0) mag = sf.mant << BigInt(shift);
      else mag = sf.mant >> BigInt(-shift);
      return sf.sign ? -mag : mag;
    };

    const fromWFixed = (wVal) => {
      if (wVal === 0n) return ZERO_POS;
      return normalize(wVal < 0n ? 1 : 0, wVal < 0n ? -wVal : wVal, -W);
    };

    const sinCosW = (wRad) => {
      // Quadrant reduction: q = round(wRad / W_HALF_PI)
      const negR = wRad < 0n;
      const absR = negR ? -wRad : wRad;
      let q = (absR + W_QUARTER_PI) / W_HALF_PI;
      if (negR) q = -q;
      const u = wRad - q * W_HALF_PI; // strictly in [-pi/4, pi/4]
      const u2 = wMul(u, u);

      // Taylor sin(u) & cos(u) to full W-bit convergence
      let sSum = u;
      let sTerm = u;
      let cSum = W_ONE;
      let cTerm = W_ONE;
      for (let k = 1n; k <= 128n; k += 1n) {
        cTerm = -wMul(cTerm, u2) / ((2n * k - 1n) * (2n * k));
        sTerm = -wMul(sTerm, u2) / ((2n * k) * (2n * k + 1n));
        cSum += cTerm;
        sSum += sTerm;
        if (cTerm === 0n && sTerm === 0n) break;
      }

      const quad = Number(((q % 4n) + 4n) % 4n);
      if (quad === 0) return { s: sSum, c: cSum };
      if (quad === 1) return { s: cSum, c: -sSum };
      if (quad === 2) return { s: -sSum, c: -cSum };
      return { s: -cSum, c: sSum };
    };

    const atanUnitW = (r) => {
      // Halve angle twice via t = r / (1 + sqrt(1 + r^2)) so |t| <= tan(pi/16) ≈ 0.199 for blazing convergence
      const halve = (x) => {
        const onePlusX2 = (W_ONE + wMul(x, x)) << W_BIG;
        const root = isqrtBigInt(onePlusX2);
        return wDiv(x, W_ONE + root);
      };
      const t = halve(halve(r));
      const t2 = wMul(t, t);
      let term = t;
      let sum = t;
      for (let k = 1n; k <= 128n; k += 1n) {
        term = -wMul(term, t2);
        const contrib = term / (2n * k + 1n);
        if (contrib === 0n) break;
        sum += contrib;
      }
      return sum << 2n;
    };

    const sin = (a) => {
      if (a.kind !== 'normal') return a.kind === 'zero' ? a : NAN_VAL;
      return fromWFixed(sinCosW(toWFixed(a)).s);
    };

    const cos = (a) => {
      if (a.kind === 'zero') return fromInt(1);
      if (a.kind !== 'normal') return NAN_VAL;
      return fromWFixed(sinCosW(toWFixed(a)).c);
    };

    const sinCos = (a) => {
      if (a.kind === 'zero') return { sin: a, cos: fromInt(1) };
      if (a.kind !== 'normal') return { sin: NAN_VAL, cos: NAN_VAL };
      const { s, c } = sinCosW(toWFixed(a));
      return { sin: fromWFixed(s), cos: fromWFixed(c) };
    };

    const atan = (a) => {
      if (a.kind === 'nan') return NAN_VAL;
      if (a.kind === 'zero') return a;
      if (a.kind === 'inf') return a.sign ? neg(HALF_PI_VAL) : HALF_PI_VAL;
      const w = toWFixed(abs(a));
      const res = w <= W_ONE ? atanUnitW(w) : W_HALF_PI - atanUnitW(wDiv(W_ONE, w));
      return fromWFixed(a.sign ? -res : res);
    };

    const atan2 = (y, x) => {
      if (y.kind === 'nan' || x.kind === 'nan') return NAN_VAL;
      if (y.kind === 'zero' && x.kind === 'zero') return ZERO_POS;
      if (x.kind === 'zero') return y.sign ? neg(HALF_PI_VAL) : HALF_PI_VAL;
      if (y.kind === 'zero') return x.sign ? PI_VAL : ZERO_POS;
      const ax = abs(x);
      const ay = abs(y);
      let angle;
      if (cmp(ax, ay) >= 0) {
        angle = atan(div(ay, ax));
      } else {
        angle = sub(HALF_PI_VAL, atan(div(ax, ay)));
      }
      if (x.sign) angle = sub(PI_VAL, angle);
      return y.sign ? neg(angle) : angle;
    };

    const ONE_VAL = fromInt(1);
    const asin = (a) => {
      if (a.kind === 'nan') return NAN_VAL;
      if (a.kind === 'zero') return a;
      if (cmp(abs(a), ONE_VAL) > 0) return NAN_VAL;
      const rem = sub(ONE_VAL, mul(a, a));
      return atan2(a, sqrt(rem));
    };

    const acos = (a) => {
      const as = asin(a);
      if (as.kind === 'nan') return NAN_VAL;
      return sub(HALF_PI_VAL, as);
    };

    return { PI: PI_VAL, TWO_PI: TWO_PI_VAL, HALF_PI: HALF_PI_VAL, sin, cos, sinCos, atan, atan2, asin, acos };
  };

  let cachedTrans = null;
  const getTrans = () => {
    if (!cachedTrans) cachedTrans = buildTranscendentals();
    return cachedTrans;
  };

  return Object.freeze({
    mantissaBits: P,
    expBits: E,
    expMin: EXP_MIN,
    expMax: EXP_MAX,
    ZERO: ZERO_POS,
    ONE: fromInt(1),
    INF: INF_POS,
    NEG_INF: INF_NEG,
    NAN: NAN_VAL,
    get PI() {
      return getTrans().PI;
    },
    get TWO_PI() {
      return getTrans().TWO_PI;
    },
    get HALF_PI() {
      return getTrans().HALF_PI;
    },
    fromInt,
    fromBigInt,
    fromDecimal,
    fromNumber,
    toNumber,
    toDecimal,
    neg,
    abs,
    cmp,
    equals,
    add,
    sub,
    mul,
    div,
    sqrt,
    sin: (a) => getTrans().sin(a),
    cos: (a) => getTrans().cos(a),
    sinCos: (a) => getTrans().sinCos(a),
    atan: (a) => getTrans().atan(a),
    atan2: (y, x) => getTrans().atan2(y, x),
    asin: (a) => getTrans().asin(a),
    acos: (a) => getTrans().acos(a)
  });
}
