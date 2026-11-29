import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fixed64 } from '../../src/index.js';

describe('@gkucmierz/det-math — Fixed64 (Q32.32) JS BigInt SSoT', () => {
  it('converts decimals, integers, and performs exact ties-to-even arithmetic', () => {
    const a = fixed64.fromDecimal('1.5');
    const b = fixed64.fromDecimal('2.25');
    assert.equal(fixed64.toDecimal(fixed64.add(a, b), 3), '3.750');
    assert.equal(fixed64.toDecimal(fixed64.mul(a, b), 3), '3.375');
    assert.equal(fixed64.toDecimal(fixed64.div(fixed64.fromInt(7), fixed64.fromInt(4)), 2), '1.75');
    assert.equal(fixed64.toDecimal(fixed64.fromDecimal('-42.125'), 3), '-42.125');

    // Saturation on overflow & division by zero
    assert.equal(fixed64.div(fixed64.ONE, 0n), fixed64.I64_MAX);
    assert.equal(fixed64.div(-fixed64.ONE, 0n), fixed64.I64_MIN);
  });

  it('computes accurate deterministic sqrt, sin, cos, atan, atan2, asin, acos', () => {
    const sqrt2 = fixed64.sqrt(fixed64.fromInt(2));
    assert.ok(Math.abs(fixed64.toFloat(sqrt2) - Math.SQRT2) < 1e-9);

    const sqrt9 = fixed64.sqrt(fixed64.fromInt(9));
    assert.equal(sqrt9, fixed64.fromInt(3));

    // sin / cos across all 4 quadrants + large multi-turn angles
    for (const deg of [-720, -315, -180, -90, -45, -30, 0, 30, 45, 60, 90, 135, 180, 270, 540, 1234]) {
      const radF = (deg * Math.PI) / 180;
      const radQ = fixed64.fromFloat(radF);
      const s = fixed64.toFloat(fixed64.sin(radQ));
      const c = fixed64.toFloat(fixed64.cos(radQ));
      assert.ok(Math.abs(s - Math.sin(radF)) < 1e-6, `sin(${deg} deg) err: ${Math.abs(s - Math.sin(radF))}`);
      assert.ok(Math.abs(c - Math.cos(radF)) < 1e-6, `cos(${deg} deg) err: ${Math.abs(c - Math.cos(radF))}`);
    }

    // atan2 across all 4 quadrants & axes
    for (const [y, x] of [
      [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [3, 4], [-7, 2]
    ]) {
      const got = fixed64.toFloat(fixed64.atan2(fixed64.fromInt(y), fixed64.fromInt(x)));
      const exp = Math.atan2(y, x);
      assert.ok(Math.abs(got - exp) < 2e-7, `atan2(${y},${x}) diff=${Math.abs(got - exp)}`);
    }

    // asin / acos on [-1, 1]
    for (const v of [-1, -0.8660254, -0.5, 0, 0.5, 0.70710678, 1]) {
      const qv = fixed64.fromFloat(v);
      const as = fixed64.toFloat(fixed64.asin(qv));
      const ac = fixed64.toFloat(fixed64.acos(qv));
      assert.ok(Math.abs(as - Math.asin(v)) < 2e-6, `asin(${v}) diff=${Math.abs(as - Math.asin(v))}`);
      assert.ok(Math.abs(ac - Math.acos(v)) < 2e-6, `acos(${v}) diff=${Math.abs(ac - Math.acos(v))}`);
    }
  });

  it('handles 3D vectors, quaternions, Smallest-Three wire packing, and exact integer hit-tests', () => {
    const qRot = fixed64.quatFromAxisAngle([0n, fixed64.ONE, 0n], fixed64.HALF_PI);
    const vRot = fixed64.quatRotateVec3([0n, 0n, -fixed64.ONE], qRot);
    // Rotating (0,0,-1) by +90 deg around +Y gives (-1, 0, 0)
    assert.ok(Math.abs(fixed64.toFloat(vRot[0]) + 1) < 1e-6);
    assert.ok(Math.abs(fixed64.toFloat(vRot[1])) < 1e-6);
    assert.ok(Math.abs(fixed64.toFloat(vRot[2])) < 1e-6);

    const packed = fixed64.quatPackSmallestThree(qRot);
    const unpacked = fixed64.quatUnpackSmallestThree(packed);
    for (let i = 0; i < 4; i += 1) {
      assert.ok(Math.abs(fixed64.toFloat(unpacked[i]) - fixed64.toFloat(qRot[i])) < 1e-4);
    }

    // Swept projectile hit vs miss
    const hit = fixed64.pointToSegmentHit(
      fixed64.fromDecimal('5.0'), fixed64.fromDecimal('0.8'), fixed64.fromDecimal('0.0'),
      fixed64.fromDecimal('0.0'), fixed64.fromDecimal('0.0'), fixed64.fromDecimal('0.0'),
      fixed64.fromDecimal('10.0'), fixed64.fromDecimal('0.0'), fixed64.fromDecimal('0.0'),
      fixed64.fromDecimal('1.45')
    );
    assert.equal(hit, true);

    const miss = fixed64.pointToSegmentHit(
      fixed64.fromDecimal('5.0'), fixed64.fromDecimal('2.1'), fixed64.fromDecimal('0.0'),
      fixed64.fromDecimal('0.0'), fixed64.fromDecimal('0.0'), fixed64.fromDecimal('0.0'),
      fixed64.fromDecimal('10.0'), fixed64.fromDecimal('0.0'), fixed64.fromDecimal('0.0'),
      fixed64.fromDecimal('1.45')
    );
    assert.equal(miss, false);
  });
});
