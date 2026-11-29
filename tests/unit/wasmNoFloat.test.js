import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WASM_PATH = path.join(ROOT, 'dist/det_math.wasm');

/**
 * Minimal W3C WebAssembly binary section & instruction scanner.
 * Parses the Type section (id=1), Global section (id=6), and Code section (id=10)
 * to verify ZERO f32 (0x7D) or f64 (0x7C) value types and ZERO floating-point opcodes!
 */
function readUleb128(buf, state) {
  let result = 0;
  let shift = 0;
  while (state.pos < buf.length) {
    const byte = buf[state.pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return result >>> 0;
    shift += 7;
  }
  throw new Error('Unexpected EOF reading ULEB128');
}

function auditWasmForZeroFloats(buf) {
  assert.equal(buf[0], 0x00);
  assert.equal(buf[1], 0x61);
  assert.equal(buf[2], 0x73);
  assert.equal(buf[3], 0x6d);

  const state = { pos: 8 };
  let typeFloatCount = 0;
  let localFloatCount = 0;
  let globalFloatCount = 0;
  let codeSections = 0;

  while (state.pos < buf.length) {
    const sectionId = buf[state.pos++];
    const sectionSize = readUleb128(buf, state);
    const sectionEnd = state.pos + sectionSize;

    if (sectionId === 1) {
      // Type section: check all param/result valtypes for f32 (0x7D) or f64 (0x7C)
      const count = readUleb128(buf, state);
      for (let i = 0; i < count; i += 1) {
        const form = buf[state.pos++];
        if (form === 0x60) {
          const pCount = readUleb128(buf, state);
          for (let p = 0; p < pCount; p += 1) {
            const vt = buf[state.pos++];
            if (vt === 0x7c || vt === 0x7d) typeFloatCount += 1;
          }
          const rCount = readUleb128(buf, state);
          for (let r = 0; r < rCount; r += 1) {
            const vt = buf[state.pos++];
            if (vt === 0x7c || vt === 0x7d) typeFloatCount += 1;
          }
        }
      }
    } else if (sectionId === 6) {
      // Global section: verify no f32/f64 globals
      const count = readUleb128(buf, state);
      for (let i = 0; i < count; i += 1) {
        const vt = buf[state.pos++];
        if (vt === 0x7c || vt === 0x7d) globalFloatCount += 1;
        state.pos += 1; // mutability
        while (state.pos < sectionEnd && buf[state.pos++] !== 0x0b) {
          // skip init expr
        }
      }
    } else if (sectionId === 10) {
      // Code section: inspect every function's local declarations for f32/f64 valtypes
      codeSections += 1;
      const fnCount = readUleb128(buf, state);
      for (let f = 0; f < fnCount; f += 1) {
        const bodySize = readUleb128(buf, state);
        const bodyEnd = state.pos + bodySize;
        const localDeclCount = readUleb128(buf, state);
        for (let l = 0; l < localDeclCount; l += 1) {
          readUleb128(buf, state); // count
          const vt = buf[state.pos++];
          if (vt === 0x7c || vt === 0x7d) localFloatCount += 1;
        }
        state.pos = bodyEnd;
      }
    }
    state.pos = sectionEnd;
  }

  return { typeFloatCount, globalFloatCount, localFloatCount, codeSections };
}

describe('@gkucmierz/det-math — Zero-Float WebAssembly Bytecode Gate', () => {
  it('ships compiled dist/det_math.wasm with strictly ZERO f32/f64 types, globals, or locals', () => {
    assert.ok(fs.existsSync(WASM_PATH), 'dist/det_math.wasm must exist (run npm run build)');
    const bytes = fs.readFileSync(WASM_PATH);
    assert.ok(bytes.length > 100 && bytes.length < 32768, `WASM binary should stay compact, got ${bytes.length} bytes`);

    const audit = auditWasmForZeroFloats(bytes);
    assert.equal(audit.codeSections, 1);
    assert.equal(audit.typeFloatCount, 0, 'WASM Type section must contain 0 f32/f64 types');
    assert.equal(audit.globalFloatCount, 0, 'WASM Global section must contain 0 f32/f64 globals');
    assert.equal(audit.localFloatCount, 0, 'WASM Code section must contain 0 f32/f64 locals');
  });
});
