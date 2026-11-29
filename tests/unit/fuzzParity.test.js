import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fixed64, loadDetMathWasm } from '../../src/index.js';

/**
 * Deterministic 64-bit SplitMix64 PRNG for reproducible 10,000-vector differential fuzzing
 * between JavaScript BigInt SSoT and the compiled Rust #![no_std] WebAssembly kernel.
 */
function createSplitMix64(seedBig) {
  let state = BigInt.asUintN(64, seedBig);
  return () => {
    state = BigInt.asUintN(64, state + 0x9e3779b97f4a7c15n);
    let z = state;
    z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    return BigInt.asUintN(64, z ^ (z >> 31n));
  };
}

function nextSignedRange(rng, maxAbs) {
  const span = maxAbs * 2n + 1n;
  return (rng() % span) - maxAbs;
}

describe('@gkucmierz/det-math — 10,000-Vector Seeded Differential Fuzzing (JS SSoT === Rust WASM)', () => {
  it('matches bit-for-bit (0-bit divergence) across 10,000 seeded vectors on every exported WASM op', async () => {
    const wasm = await loadDetMathWasm({ allowJsFallback: false });
    assert.equal(wasm.backend, 'wasm', 'Must run against compiled dist/det_math.wasm');

    const rng = createSplitMix64(9999991n);
    const VECTORS = 10_000;

    // Boundary edge cases first
    const edgeVals = [
      0n, 1n, -1n, fixed64.ONE, -fixed64.ONE, fixed64.HALF, -fixed64.HALF,
      fixed64.PI, -fixed64.PI, fixed64.HALF_PI, -fixed64.HALF_PI,
      fixed64.fromInt(10000), fixed64.fromInt(-10000),
      fixed64.I64_MAX, fixed64.I64_MIN
    ];
    for (const a of edgeVals) {
      assert.equal(wasm.sqrt(a), fixed64.sqrt(a), `sqrt edge mismatch for ${a}`);
      assert.equal(wasm.atan(a), fixed64.atan(a), `atan edge mismatch for ${a}`);
      assert.equal(wasm.asin(a), fixed64.asin(a), `asin edge mismatch for ${a}`);
      assert.equal(wasm.acos(a), fixed64.acos(a), `acos edge mismatch for ${a}`);
      if (a > fixed64.fromInt(-100000) && a < fixed64.fromInt(100000)) {
        assert.equal(wasm.sin(a), fixed64.sin(a), `sin edge mismatch for ${a}`);
        assert.equal(wasm.cos(a), fixed64.cos(a), `cos edge mismatch for ${a}`);
      }
    }

    // 10,000 seeded random vectors across arithmetic, sqrt, trig, inverse trig, vec3, and swept hit-tests
    const maxCoord = fixed64.fromInt(50_000);
    const maxAngle = fixed64.fromInt(500);
    const maxUnit = fixed64.ONE + fixed64.fromDecimal('0.05');

    for (let i = 0; i < VECTORS; i += 1) {
      const a = nextSignedRange(rng, maxCoord);
      const b = nextSignedRange(rng, maxCoord);

      assert.equal(wasm.add(a, b), fixed64.add(a, b), `add mismatch at #${i}`);
      assert.equal(wasm.sub(a, b), fixed64.sub(a, b), `sub mismatch at #${i}`);
      assert.equal(wasm.mul(a, b), fixed64.mul(a, b), `mul mismatch at #${i}`);
      assert.equal(wasm.div(a, b), fixed64.div(a, b), `div mismatch at #${i}`);

      const posX = a < 0n ? -a : a;
      assert.equal(wasm.sqrt(posX), fixed64.sqrt(posX), `sqrt mismatch at #${i}`);

      const ang = nextSignedRange(rng, maxAngle);
      assert.equal(wasm.sin(ang), fixed64.sin(ang), `sin mismatch at #${i}`);
      assert.equal(wasm.cos(ang), fixed64.cos(ang), `cos mismatch at #${i}`);

      assert.equal(wasm.atan(a), fixed64.atan(a), `atan mismatch at #${i}`);
      assert.equal(wasm.atan2(a, b), fixed64.atan2(a, b), `atan2 mismatch at #${i}`);

      const u = nextSignedRange(rng, maxUnit);
      assert.equal(wasm.asin(u), fixed64.asin(u), `asin mismatch at #${i}`);
      assert.equal(wasm.acos(u), fixed64.acos(u), `acos mismatch at #${i}`);

      // Authoritative 3D swept-segment hit test parity
      const px = nextSignedRange(rng, fixed64.fromInt(200));
      const py = nextSignedRange(rng, fixed64.fromInt(200));
      const pz = nextSignedRange(rng, fixed64.fromInt(200));
      const ax = nextSignedRange(rng, fixed64.fromInt(200));
      const ay = nextSignedRange(rng, fixed64.fromInt(200));
      const az = nextSignedRange(rng, fixed64.fromInt(200));
      const bx = ax + nextSignedRange(rng, fixed64.fromInt(40));
      const by = ay + nextSignedRange(rng, fixed64.fromInt(40));
      const bz = az + nextSignedRange(rng, fixed64.fromInt(40));
      const rad = (rng() % fixed64.fromInt(25)) + 1n;

      assert.equal(
        wasm.pointToSegmentDistSq(px, py, pz, ax, ay, az, bx, by, bz),
        fixed64.pointToSegmentDistSq(px, py, pz, ax, ay, az, bx, by, bz),
        `pointToSegmentDistSq mismatch at #${i}`
      );
      assert.equal(
        wasm.pointToSegmentHit(px, py, pz, ax, ay, az, bx, by, bz, rad),
        fixed64.pointToSegmentHit(px, py, pz, ax, ay, az, bx, by, bz, rad),
        `pointToSegmentHit mismatch at #${i}`
      );
    }
  });
});
