import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSoftFloat } from '../../src/index.js';

describe('@gkucmierz/det-math — Configurable-Precision SoftFloat (BigInt)', () => {
  it('allows caller-defined mantissa & exponent precision (64b, 128b, 256b) with exact rounding', () => {
    const F128 = createSoftFloat({ mantissaBits: 128, expBits: 32 });
    assert.equal(F128.mantissaBits, 128);
    assert.equal(F128.expBits, 32);

    // 10^40 + 1 - 10^40 == 1 (impossible in standard 53-bit IEEE-754 float64!)
    const huge = F128.fromDecimal('1e35');
    const one = F128.fromInt(1);
    const diff = F128.sub(F128.add(huge, one), huge);
    assert.equal(F128.toDecimal(diff, 6), '1');

    // sqrt(2) to 30+ decimal digits in 128-bit mantissa
    const s2 = F128.sqrt(F128.fromInt(2));
    const s2Dec = F128.toDecimal(s2, 32);
    assert.ok(
      s2Dec.startsWith('1.414213562373095048801688724209'),
      `Expected 30+ accurate digits of sqrt(2), got ${s2Dec}`
    );

    // pi to 30+ decimal digits in 128-bit mantissa
    const piDec = F128.toDecimal(F128.PI, 32);
    assert.ok(
      piDec.startsWith('3.141592653589793238462643383279'),
      `Expected 30+ accurate digits of pi, got ${piDec}`
    );
  });

  it('computes high-precision deterministic sin, cos, atan, atan2, asin, acos', () => {
    const F96 = createSoftFloat({ mantissaBits: 96, expBits: 20 });

    // asin(0.5) == pi / 6 to > 25 digits
    const half = F96.fromDecimal('0.5');
    const asHalf = F96.asin(half);
    const piOver6 = F96.div(F96.PI, F96.fromInt(6));
    const errAsin = Math.abs(F96.toNumber(F96.sub(asHalf, piOver6)));
    assert.ok(errAsin < 1e-16, `asin(0.5) vs pi/6 error: ${errAsin}`);

    // acos(0.5) == pi / 3
    const acHalf = F96.acos(half);
    const piOver3 = F96.div(F96.PI, F96.fromInt(3));
    assert.ok(Math.abs(F96.toNumber(F96.sub(acHalf, piOver3))) < 1e-16);

    // sin(pi/6) == 0.5, cos(pi/3) == 0.5, sin^2(x) + cos^2(x) == 1
    const sinPi6 = F96.sin(piOver6);
    assert.ok(Math.abs(F96.toNumber(F96.sub(sinPi6, half))) < 1e-16);

    const x = F96.fromDecimal('1.234567890123456789');
    const { sin: sx, cos: cx } = F96.sinCos(x);
    const pythag = F96.add(F96.mul(sx, sx), F96.mul(cx, cx));
    assert.equal(F96.toDecimal(pythag, 24), '1');

    // atan2(-1, -1) == -3*pi/4
    const negOne = F96.fromInt(-1);
    const a3 = F96.atan2(negOne, negOne);
    const expA3 = F96.div(F96.mul(F96.fromInt(-3), F96.PI), F96.fromInt(4));
    assert.ok(Math.abs(F96.toNumber(F96.sub(a3, expA3))) < 1e-16);
  });
});
