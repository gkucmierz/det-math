# `@gkucmierz/det-math`

Zero-float, **bit-exact deterministic mathematics** for JavaScript, TypeScript, Node.js, and WebAssembly (`MIT` open source).

Built to eliminate cross-architecture IEEE-754 floating-point divergence (x86 AVX/FMA vs. ARM64 NEON, FTZ/DAZ denormals, and engine-specific `Math.sin`/`Math.atan2` approximations) across authoritative multiplayer servers, 6DoF physics engines, and high-precision scientific computation.

## Architecture

- **Layer 1 — `Fixed64` (`Q32.32` signed `i64` / `BigInt`):** Ultra-fast `2^-32` resolution fixed-point kernel for real-time 3D vectors, quaternions (including Smallest-Three wire quantization), trig (`sin`, `cos`, `atan`, `atan2`, `asin`, `acos`), `sqrt`, and **100% integer swept-segment hit detection** (`pointToSegmentHit` — zero floats, zero `sqrt`, zero trig).
- **Layer 2 — `SoftFloat(mantissaBits, expBits)`:** Pure `BigInt` binary floating-point engine with **caller-configurable mantissa and exponent precision** (e.g. `64`, `128`, `256` bits), IEEE-754 Round-to-Nearest-Ties-to-Even, and arbitrary-precision deterministic `sqrt`, `pi`, `sin`, `cos`, `atan`, `atan2`, `asin`, and `acos`.
- **Dual-Target Execution (`JS BigInt SSoT` + `Rust #![no_std] WASM`):** The WebAssembly binary (`dist/det_math.wasm`) contains **0 `f32.*` / `f64.*` opcodes** (enforced by an automated WASM bytecode scanner test) and is verified against the JavaScript SSoT via **10,000-vector seeded differential fuzzing** (`0` bit discrepancies).

## Usage

```js
import { fixed64, createSoftFloat, loadDetMathWasm } from '@gkucmierz/det-math';

// 1. Load zero-float Rust WebAssembly kernel (auto-falls back to bit-identical JS BigInt)
const math = await loadDetMathWasm();

const a = math.fromDecimal('1.5');
const b = math.fromDecimal('2.25');
const prod = math.mul(a, b); // 3.375 exact Q32.32

// Exact integer swept-segment hit test (ship vs. plasma bolt segment A -> B)
const hit = math.pointToSegmentHit(
  math.fromDecimal('5.0'), math.fromDecimal('0.2'), math.fromDecimal('0.0'),
  math.fromDecimal('0.0'), math.fromDecimal('0.0'), math.fromDecimal('0.0'),
  math.fromDecimal('10.0'), math.fromDecimal('0.0'), math.fromDecimal('0.0'),
  math.fromDecimal('1.45')
); // true

// 2. Configurable-precision SoftFloat (128-bit mantissa, 32-bit exponent)
const F128 = createSoftFloat({ mantissaBits: 128, expBits: 32 });
const half = F128.fromDecimal('0.5');
const angle = F128.asin(half); // pi / 6 to 128-bit binary precision
console.log(F128.toDecimal(angle, 30));
```

## Build & Verification

```bash
npm run build   # Compiles Rust #![no_std] -> dist/det_math.wasm (wasm32-unknown-unknown)
npm test        # Unit tests + 0-float WASM opcode audit + 10,000-vector JS <-> WASM fuzzing
```
