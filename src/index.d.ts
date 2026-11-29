export type Fixed64 = bigint;
export type Vec3Fixed = readonly [Fixed64, Fixed64, Fixed64];
export type QuatFixed = readonly [Fixed64, Fixed64, Fixed64, Fixed64];

export interface PackedQuatSmallestThree {
  largestIdx: 0 | 1 | 2 | 3;
  c0: number;
  c1: number;
  c2: number;
}

export interface Fixed64Kernel {
  readonly backend?: 'wasm' | 'js';
  readonly FRAC_BITS: bigint;
  readonly ONE: Fixed64;
  readonly HALF: Fixed64;
  readonly ZERO: Fixed64;
  readonly PI: Fixed64;
  readonly TWO_PI: Fixed64;
  readonly HALF_PI: Fixed64;
  readonly QUARTER_PI: Fixed64;
  readonly SIXTH_PI: Fixed64;
  readonly DEG_TO_RAD: Fixed64;
  readonly RAD_TO_DEG: Fixed64;
  readonly Q32_CONSTANTS: Readonly<Record<string, Fixed64>>;
  fromInt(n: number | bigint): Fixed64;
  fromFloat(x: number): Fixed64;
  fromDecimal(str: string): Fixed64;
  toFloat(q: Fixed64): number;
  toDecimal(q: Fixed64, decimals?: number): string;
  add(a: Fixed64, b: Fixed64): Fixed64;
  sub(a: Fixed64, b: Fixed64): Fixed64;
  mul(a: Fixed64, b: Fixed64): Fixed64;
  div(a: Fixed64, b: Fixed64): Fixed64;
  sqrt(x: Fixed64): Fixed64;
  sin(rad: Fixed64): Fixed64;
  cos(rad: Fixed64): Fixed64;
  sinCos(rad: Fixed64): { sin: Fixed64; cos: Fixed64 };
  atan(x: Fixed64): Fixed64;
  atan2(y: Fixed64, x: Fixed64): Fixed64;
  asin(x: Fixed64): Fixed64;
  acos(x: Fixed64): Fixed64;
  vec3Add(a: Vec3Fixed, b: Vec3Fixed): [Fixed64, Fixed64, Fixed64];
  vec3Sub(a: Vec3Fixed, b: Vec3Fixed): [Fixed64, Fixed64, Fixed64];
  vec3Scale(a: Vec3Fixed, s: Fixed64): [Fixed64, Fixed64, Fixed64];
  vec3Dot(a: Vec3Fixed, b: Vec3Fixed): Fixed64;
  vec3Cross(a: Vec3Fixed, b: Vec3Fixed): [Fixed64, Fixed64, Fixed64];
  vec3LenSq(a: Vec3Fixed): Fixed64;
  vec3Len(a: Vec3Fixed): Fixed64;
  vec3Normalize(a: Vec3Fixed): [Fixed64, Fixed64, Fixed64];
  quatIdentity(): [Fixed64, Fixed64, Fixed64, Fixed64];
  quatMul(a: QuatFixed, b: QuatFixed): [Fixed64, Fixed64, Fixed64, Fixed64];
  quatNormalize(q: QuatFixed): [Fixed64, Fixed64, Fixed64, Fixed64];
  quatFromAxisAngle(axis: Vec3Fixed, angleRad: Fixed64): [Fixed64, Fixed64, Fixed64, Fixed64];
  quatRotateVec3(v: Vec3Fixed, q: QuatFixed): [Fixed64, Fixed64, Fixed64];
  quatPackSmallestThree(q: QuatFixed): PackedQuatSmallestThree;
  quatUnpackSmallestThree(packed: PackedQuatSmallestThree): [Fixed64, Fixed64, Fixed64, Fixed64];
  pointToSegmentDistSq(
    px: Fixed64,
    py: Fixed64,
    pz: Fixed64,
    ax: Fixed64,
    ay: Fixed64,
    az: Fixed64,
    bx: Fixed64,
    by: Fixed64,
    bz: Fixed64
  ): Fixed64;
  pointToSegmentHit(
    px: Fixed64,
    py: Fixed64,
    pz: Fixed64,
    ax: Fixed64,
    ay: Fixed64,
    az: Fixed64,
    bx: Fixed64,
    by: Fixed64,
    bz: Fixed64,
    radius: Fixed64
  ): boolean;
}

export interface SoftFloatValue {
  readonly kind: 'zero' | 'normal' | 'inf' | 'nan';
  readonly sign: 0 | 1;
  readonly exp: number;
  readonly mant: bigint;
}

export interface SoftFloatOptions {
  /** Number of binary significand bits (mantissa precision, 16..1024). Default: 64. */
  mantissaBits?: number;
  /** Number of exponent ("cecha") bits (8..48). Default: 16. */
  expBits?: number;
}

export interface SoftFloatContext {
  readonly mantissaBits: number;
  readonly expBits: number;
  readonly expMin: number;
  readonly expMax: number;
  readonly ZERO: SoftFloatValue;
  readonly ONE: SoftFloatValue;
  readonly INF: SoftFloatValue;
  readonly NEG_INF: SoftFloatValue;
  readonly NAN: SoftFloatValue;
  readonly PI: SoftFloatValue;
  readonly TWO_PI: SoftFloatValue;
  readonly HALF_PI: SoftFloatValue;
  fromInt(n: number | bigint): SoftFloatValue;
  fromBigInt(n: bigint): SoftFloatValue;
  fromDecimal(str: string): SoftFloatValue;
  fromNumber(x: number): SoftFloatValue;
  toNumber(a: SoftFloatValue): number;
  toDecimal(a: SoftFloatValue, digits?: number): string;
  neg(a: SoftFloatValue): SoftFloatValue;
  abs(a: SoftFloatValue): SoftFloatValue;
  cmp(a: SoftFloatValue, b: SoftFloatValue): number;
  equals(a: SoftFloatValue, b: SoftFloatValue): boolean;
  add(a: SoftFloatValue, b: SoftFloatValue): SoftFloatValue;
  sub(a: SoftFloatValue, b: SoftFloatValue): SoftFloatValue;
  mul(a: SoftFloatValue, b: SoftFloatValue): SoftFloatValue;
  div(a: SoftFloatValue, b: SoftFloatValue): SoftFloatValue;
  sqrt(a: SoftFloatValue): SoftFloatValue;
  sin(a: SoftFloatValue): SoftFloatValue;
  cos(a: SoftFloatValue): SoftFloatValue;
  sinCos(a: SoftFloatValue): { sin: SoftFloatValue; cos: SoftFloatValue };
  atan(a: SoftFloatValue): SoftFloatValue;
  atan2(y: SoftFloatValue, x: SoftFloatValue): SoftFloatValue;
  asin(a: SoftFloatValue): SoftFloatValue;
  acos(a: SoftFloatValue): SoftFloatValue;
}

export const fixed64: Fixed64Kernel;
export function createSoftFloat(options?: SoftFloatOptions): SoftFloatContext;
export function loadDetMathWasm(options?: {
  wasmBytes?: ArrayBuffer | Uint8Array | null;
  allowJsFallback?: boolean;
}): Promise<Fixed64Kernel>;
export function resetDetMathWasmCache(): void;
