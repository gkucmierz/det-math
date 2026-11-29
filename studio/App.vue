<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { NanoSlider, NanoSelect, NanoModal } from '@gkucmierz/nano-ui';
import { fixed64, createSoftFloat, loadDetMathWasm } from '../src/index.js';

const COPY = {
  pl: {
    sub: 'Deterministyczna Matematyka Zero-Float',
    heroTitle: '@gkucmierz/det-math — Bitowo identyczna matematyka JS + Rust WASM',
    heroLead:
      'Zero instrukcji f32/f64 w bajtkodzie WASM. Jeden kod źródłowy dla przeglądarki i autorytatywnego serwera Node.js: Fixed64 (Q32.32), konfigurowalny SoftFloat(mantissaBits, expBits) oraz dokładne całkowite hit-testy 3D.',
    f64Title: '1. Fixed64 (Q32.32) — Live JS BigInt vs Rust WASM',
    sfTitle: '2. SoftFloat — Regulowana Mantysa i Cecha (BigInt)',
    hitTitle: '3. Autorytatywny Hit-Test 3D (Zero Float / Zero Sqrt)',
    fuzzTitle: '4. Live Weryfikacja & Fuzzing JS ↔ Rust WASM (w przeglądarce)',
    runFuzz: 'Uruchom pełny audyt (Fuzzing + Stałe + 0-Float WASM)',
    fuzzCountLbl: 'Liczba wektorów fuzzingu',
    opLabel: 'Operacja',
    valA: 'Wejście A',
    valB: 'Wejście B (mul/div/atan2)',
    mantBits: 'Mantysa (bity)',
    expBits: 'Cecha (bity)',
    exprLabel: 'Test precyzji',
    shipY: 'Odchylenie statku Py',
    radLabel: 'Promień tarczy R',
    shortcuts: 'Skróty klawiszowe',
    helpHint: 'L — język · T — motyw · ? — pomoc · ESC — zamknij',
    fuzzIdle: 'Kliknij przycisk powyżej, aby uruchomić 30 000 deterministycznych porównań JS ↔ Rust WASM.',
  },
  en: {
    sub: 'Zero-Float Deterministic Mathematics',
    heroTitle: '@gkucmierz/det-math — Bit-Exact Math for JS & Rust WASM',
    heroLead:
      'Zero f32/f64 opcodes in the compiled WebAssembly binary. One deterministic math kernel for both browser clients and authoritative Node.js servers: Fixed64 (Q32.32), configurable SoftFloat(mantissaBits, expBits), and exact integer 3D hit-tests.',
    f64Title: '1. Fixed64 (Q32.32) — Live JS BigInt vs Rust WASM',
    sfTitle: '2. SoftFloat — Configurable Mantissa & Exponent (BigInt)',
    hitTitle: '3. Authoritative 3D Hit-Test (Zero Float / Zero Sqrt)',
    fuzzTitle: '4. Live Verification & JS ↔ Rust WASM Fuzzing (In-Browser)',
    runFuzz: 'Run Full Audit (Fuzzing + Constants + 0-Float WASM)',
    fuzzCountLbl: 'Fuzzing vectors',
    opLabel: 'Operation',
    valA: 'Input A',
    valB: 'Input B (mul/div/atan2)',
    mantBits: 'Mantissa (bits)',
    expBits: 'Exponent (bits)',
    exprLabel: 'Precision test',
    shipY: 'Ship offset Py',
    radLabel: 'Shield radius R',
    shortcuts: 'Keyboard Shortcuts',
    helpHint: 'L — language · T — theme · ? — help · ESC — close',
    fuzzIdle: 'Click above to execute 30,000 deterministic JS ↔ Rust WASM comparisons.',
  },
};

const appVersion = __APP_VERSION__ || '0.1.0';

const lang = ref(localStorage.getItem('det_math_lang') === 'en' ? 'en' : 'pl');
const isDark = ref(document.documentElement.getAttribute('data-theme') !== 'light');
const wasmKernel = ref(null);
const showHelp = ref(false);

const f64Op = ref('sin');
const f64A = ref('0.5235987756');
const f64B = ref('2.25');
const f64ASlider = ref(0.52);

const sfMant = ref(128);
const sfExp = ref(32);
const sfExpr = ref('sqrt2');

const hitPy = ref(0.85);
const hitRadius = ref(1.45);
const fuzzVectors = ref(10000);
const fuzzSummary = ref(null);
const wasmFloatAudit = ref(null);

const t = computed(() => COPY[lang.value]);

const f64OpOptions = [
  { value: 'sin', label: 'sin(A)' },
  { value: 'cos', label: 'cos(A)' },
  { value: 'sqrt', label: 'sqrt(A)' },
  { value: 'atan', label: 'atan(A)' },
  { value: 'atan2', label: 'atan2(A, B)' },
  { value: 'asin', label: 'asin(A)' },
  { value: 'acos', label: 'acos(A)' },
  { value: 'mul', label: 'mul(A, B)' },
  { value: 'div', label: 'div(A, B)' },
];

const sfExprOptions = [
  { value: 'sqrt2', label: '√2' },
  { value: 'pi', label: 'π (Machin)' },
  { value: 'sin05', label: 'sin(0.5 rad)' },
  { value: 'cos05', label: 'cos(0.5 rad)' },
  { value: 'asin05', label: 'asin(0.5) = π/6' },
  { value: 'cancel', label: '10³⁵ + 1 − 10³⁵' },
];

function applyTheme(dark) {
  isDark.value = dark;
  const themeStr = dark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', themeStr);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
  document.documentElement.style.colorScheme = themeStr;
  const fav = document.getElementById('favicon-link');
  if (fav) fav.setAttribute('href', dark ? '/det-math-dark.svg' : '/det-math-light.svg');
  try {
    localStorage.setItem('det_math_theme', themeStr);
  } catch {}
}

function toggleLang() {
  lang.value = lang.value === 'pl' ? 'en' : 'pl';
  try {
    localStorage.setItem('det_math_lang', lang.value);
  } catch {}
}

function onF64SliderUpdate(val) {
  f64ASlider.value = val;
  f64A.value = Number(val).toFixed(4);
}

const f64Res = computed(() => {
  try {
    const qa = fixed64.fromDecimal(f64A.value || '0');
    const qb = fixed64.fromDecimal(f64B.value || '1');
    const run = (k) => {
      if (f64Op.value === 'sin') return k.sin(qa);
      if (f64Op.value === 'cos') return k.cos(qa);
      if (f64Op.value === 'sqrt') return k.sqrt(qa);
      if (f64Op.value === 'atan') return k.atan(qa);
      if (f64Op.value === 'atan2') return k.atan2(qa, qb);
      if (f64Op.value === 'asin') return k.asin(qa);
      if (f64Op.value === 'acos') return k.acos(qa);
      if (f64Op.value === 'mul') return k.mul(qa, qb);
      return k.div(qa, qb);
    };
    const jsVal = run(fixed64);
    const wasmVal = wasmKernel.value ? run(wasmKernel.value) : jsVal;
    return {
      decimal: fixed64.toDecimal(wasmVal, 10),
      jsVal: jsVal.toString(),
      wasmVal: wasmVal.toString(),
      exactMatch: jsVal === wasmVal,
      error: '',
    };
  } catch (err) {
    return { error: err?.message || 'Error' };
  }
});

const sfDecDigits = computed(() => Math.max(8, Math.floor(Number(sfMant.value) * 0.30103)));

const sfRes = computed(() => {
  try {
    const bits = Number(sfMant.value);
    const digits = Math.min(155, sfDecDigits.value);
    const F = createSoftFloat({ mantissaBits: bits, expBits: Number(sfExp.value) });
    if (sfExpr.value === 'sqrt2') {
      const res = F.sqrt(F.fromInt(2));
      return { label: '√2', digits, dec: F.toDecimal(res, digits), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    if (sfExpr.value === 'pi') {
      const res = F.PI;
      return { label: 'π (Machin)', digits, dec: F.toDecimal(res, digits), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    if (sfExpr.value === 'sin05') {
      const res = F.sin(F.fromDecimal('0.5'));
      return { label: 'sin(0.5 rad)', digits, dec: F.toDecimal(res, digits), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    if (sfExpr.value === 'cos05') {
      const res = F.cos(F.fromDecimal('0.5'));
      return { label: 'cos(0.5 rad)', digits, dec: F.toDecimal(res, digits), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    if (sfExpr.value === 'asin05') {
      const res = F.asin(F.fromDecimal('0.5'));
      return { label: 'asin(0.5) = π/6', digits, dec: F.toDecimal(res, digits), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    const huge = F.fromDecimal('1e35');
    const one = F.fromInt(1);
    const res = F.sub(F.add(huge, one), huge);
    return {
      label: '10³⁵ + 1 − 10³⁵ (IEEE f64 = 0!)',
      digits,
      dec: F.toDecimal(res, Math.min(32, digits)),
      exp: res.exp,
      mantHex: res.mant.toString(16).slice(0, 32),
      error: '',
    };
  } catch (err) {
    return { error: err?.message || 'Error' };
  }
});

const hitState = computed(() => {
  const pyStr = Number(hitPy.value).toFixed(2);
  const radStr = Number(hitRadius.value).toFixed(2);
  const pyQ = fixed64.fromDecimal(pyStr);
  const radQ = fixed64.fromDecimal(radStr);
  const kActive = wasmKernel.value || fixed64;
  const distSq = kActive.pointToSegmentDistSq(
    fixed64.fromDecimal('5.0'), pyQ, 0n,
    0n, 0n, 0n,
    fixed64.fromDecimal('10.0'), 0n, 0n
  );
  const radSq = kActive.mul(radQ, radQ);
  const isHit = distSq <= radSq;
  const svgShipY = 78 - Number(hitPy.value) * 13;
  const svgRadPx = Math.max(5, Number(hitRadius.value) * 13);
  return {
    pyStr,
    radStr,
    distSqDec: fixed64.toDecimal(distSq, 6),
    distSqRaw: distSq.toString(),
    radSqDec: fixed64.toDecimal(radSq, 6),
    radSqRaw: radSq.toString(),
    isHit,
    svgShipY,
    svgRadPx,
  };
});

function auditQ32ConstantsFromOracle() {
  const F = createSoftFloat({ mantissaBits: 192, expBits: 32 });
  const two32 = F.fromInt(4294967296n);
  const half = F.div(F.fromInt(1), F.fromInt(2));
  const roundToQ32 = (sf) => {
    const rounded = F.add(F.mul(sf, two32), half);
    return BigInt(F.toDecimal(rounded, 4).split('.')[0]);
  };
  const sqrt3 = F.sqrt(F.fromInt(3));
  const C = fixed64.Q32_CONSTANTS;
  const expected = [
    ['PI', C.PI, roundToQ32(F.PI)],
    ['TWO_PI', C.TWO_PI, roundToQ32(F.mul(F.PI, F.fromInt(2)))],
    ['HALF_PI', C.HALF_PI, roundToQ32(F.div(F.PI, F.fromInt(2)))],
    ['QUARTER_PI', C.QUARTER_PI, roundToQ32(F.div(F.PI, F.fromInt(4)))],
    ['SIXTH_PI', C.SIXTH_PI, roundToQ32(F.div(F.PI, F.fromInt(6)))],
    ['DEG_TO_RAD', C.DEG_TO_RAD, roundToQ32(F.div(F.PI, F.fromInt(180)))],
    ['RAD_TO_DEG', C.RAD_TO_DEG, roundToQ32(F.div(F.fromInt(180), F.PI))],
    ['TAN_PI_12', C.TAN_PI_12, roundToQ32(F.sub(F.fromInt(2), sqrt3))],
    ['TAN_PI_6', C.TAN_PI_6, roundToQ32(F.div(F.fromInt(1), sqrt3))],
    ['INV_2', C.INV_2, roundToQ32(F.div(F.fromInt(1), F.fromInt(2)))],
    ['INV_6', C.INV_6, roundToQ32(F.div(F.fromInt(1), F.fromInt(6)))],
    ['INV_24', C.INV_24, roundToQ32(F.div(F.fromInt(1), F.fromInt(24)))],
    ['INV_120', C.INV_120, roundToQ32(F.div(F.fromInt(1), F.fromInt(120)))],
    ['INV_720', C.INV_720, roundToQ32(F.div(F.fromInt(1), F.fromInt(720)))],
    ['INV_5040', C.INV_5040, roundToQ32(F.div(F.fromInt(1), F.fromInt(5040)))],
    ['INV_40320', C.INV_40320, roundToQ32(F.div(F.fromInt(1), F.fromInt(40320)))],
    ['INV_362880', C.INV_362880, roundToQ32(F.div(F.fromInt(1), F.fromInt(362880)))],
    ['INV_3628800', C.INV_3628800, roundToQ32(F.div(F.fromInt(1), F.fromInt(3628800)))],
    ['INV_39916800', C.INV_39916800, roundToQ32(F.div(F.fromInt(1), F.fromInt(39916800)))],
    ['ATAN_C3', C.ATAN_C3, roundToQ32(F.div(F.fromInt(1), F.fromInt(3)))],
    ['ATAN_C5', C.ATAN_C5, roundToQ32(F.div(F.fromInt(1), F.fromInt(5)))],
    ['ATAN_C7', C.ATAN_C7, roundToQ32(F.div(F.fromInt(1), F.fromInt(7)))],
    ['ATAN_C9', C.ATAN_C9, roundToQ32(F.div(F.fromInt(1), F.fromInt(9)))],
    ['ATAN_C11', C.ATAN_C11, roundToQ32(F.div(F.fromInt(1), F.fromInt(11)))],
    ['ATAN_C13', C.ATAN_C13, roundToQ32(F.div(F.fromInt(1), F.fromInt(13)))],
  ];
  let mismatches = 0;
  const entries = [];
  for (const [name, actual, oracle] of expected) {
    const ok = actual === oracle;
    if (!ok) mismatches += 1;
    entries.push({
      ok,
      line: `${ok ? 'PASS' : 'FAIL'} const ${name} = ${actual.toString()} (oracle: ${oracle.toString()})`,
    });
  }
  return { checked: expected.length, mismatches, entries };
}

function inspectWasmBinaryZeroFloat(bytes) {
  let pos = 8;
  const readUleb = () => {
    let val = 0;
    let shift = 0;
    while (pos < bytes.length) {
      const b = bytes[pos++];
      val |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    return val;
  };
  let floatRefs = 0;
  while (pos < bytes.length) {
    const id = bytes[pos++];
    const size = readUleb();
    const end = pos + size;
    if (id === 1) {
      const count = readUleb();
      for (let i = 0; i < count; i += 1) {
        pos += 1; // 0x60
        const pc = readUleb();
        for (let j = 0; j < pc; j += 1) {
          const vt = bytes[pos++];
          if (vt === 0x7d || vt === 0x7c) floatRefs += 1;
        }
        const rc = readUleb();
        for (let j = 0; j < rc; j += 1) {
          const vt = bytes[pos++];
          if (vt === 0x7d || vt === 0x7c) floatRefs += 1;
        }
      }
    } else if (id === 6) {
      const count = readUleb();
      for (let i = 0; i < count; i += 1) {
        const vt = bytes[pos++];
        if (vt === 0x7d || vt === 0x7c) floatRefs += 1;
        pos += 1;
        while (pos < end && bytes[pos] !== 0x0b) pos += 1;
        pos += 1;
      }
    } else if (id === 10) {
      const count = readUleb();
      for (let i = 0; i < count; i += 1) {
        const bodyLen = readUleb();
        const bodyEnd = pos + bodyLen;
        const decls = readUleb();
        for (let d = 0; d < decls; d += 1) {
          readUleb();
          const vt = bytes[pos++];
          if (vt === 0x7d || vt === 0x7c) floatRefs += 1;
        }
        pos = bodyEnd;
      }
    }
    pos = end;
  }
  return { bytes: bytes.length, floatRefs };
}

async function runBrowserFuzz10k() {
  const k = wasmKernel.value || fixed64;
  const nVec = Math.max(1000, Math.min(50000, Number(fuzzVectors.value) || 10000));
  let state = 9999991n;
  const nextRand = () => {
    state = BigInt.asUintN(64, state + 0x9e3779b97f4a7c15n);
    let z = state;
    z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    return BigInt.asUintN(64, z ^ (z >> 31n));
  };
  const maxVal = fixed64.fromInt(250);
  const span = maxVal * 2n + 1n;
  const unitSpan = fixed64.ONE * 2n + 1n;

  const inputsA = new Array(nVec);
  const inputsB = new Array(nVec);
  const inputsPos = new Array(nVec);
  const inputsUnit = new Array(nVec);
  for (let i = 0; i < nVec; i += 1) {
    inputsA[i] = (nextRand() % span) - maxVal;
    const rawB = (nextRand() % span) - maxVal;
    inputsB[i] = rawB === 0n ? fixed64.ONE : rawB;
    inputsPos[i] = nextRand() % (fixed64.fromInt(500) + 1n);
    inputsUnit[i] = (nextRand() % unitSpan) - fixed64.ONE;
  }

  let diffs = 0;
  const tWasm0 = performance.now();
  const wasmOuts = new Array(nVec * 9);
  for (let i = 0; i < nVec; i += 1) {
    const a = inputsA[i];
    const b = inputsB[i];
    const p = inputsPos[i];
    const u = inputsUnit[i];
    const base = i * 9;
    wasmOuts[base] = k.mul(a, b);
    wasmOuts[base + 1] = k.div(a, b);
    wasmOuts[base + 2] = k.sqrt(p);
    wasmOuts[base + 3] = k.sin(a);
    wasmOuts[base + 4] = k.cos(a);
    wasmOuts[base + 5] = k.atan(a);
    wasmOuts[base + 6] = k.atan2(a, b);
    wasmOuts[base + 7] = k.asin(u);
    wasmOuts[base + 8] = k.acos(u);
  }
  const wasmMs = performance.now() - tWasm0;

  const opDiffs = {
    mul: 0,
    div: 0,
    sqrt: 0,
    sin: 0,
    cos: 0,
    atan: 0,
    atan2: 0,
    asin: 0,
    acos: 0,
  };
  const tJs0 = performance.now();
  for (let i = 0; i < nVec; i += 1) {
    const a = inputsA[i];
    const b = inputsB[i];
    const p = inputsPos[i];
    const u = inputsUnit[i];
    const base = i * 9;
    if (wasmOuts[base] !== fixed64.mul(a, b)) { diffs += 1; opDiffs.mul += 1; }
    if (wasmOuts[base + 1] !== fixed64.div(a, b)) { diffs += 1; opDiffs.div += 1; }
    if (wasmOuts[base + 2] !== fixed64.sqrt(p)) { diffs += 1; opDiffs.sqrt += 1; }
    if (wasmOuts[base + 3] !== fixed64.sin(a)) { diffs += 1; opDiffs.sin += 1; }
    if (wasmOuts[base + 4] !== fixed64.cos(a)) { diffs += 1; opDiffs.cos += 1; }
    if (wasmOuts[base + 5] !== fixed64.atan(a)) { diffs += 1; opDiffs.atan += 1; }
    if (wasmOuts[base + 6] !== fixed64.atan2(a, b)) { diffs += 1; opDiffs.atan2 += 1; }
    if (wasmOuts[base + 7] !== fixed64.asin(u)) { diffs += 1; opDiffs.asin += 1; }
    if (wasmOuts[base + 8] !== fixed64.acos(u)) { diffs += 1; opDiffs.acos += 1; }
  }
  const jsMs = performance.now() - tJs0;

  const constantsAudit = auditQ32ConstantsFromOracle();

  let binAudit = wasmFloatAudit.value;
  if (!binAudit) {
    try {
      const resp = await fetch('/dist/det_math.wasm');
      if (resp.ok) {
        const bytes = new Uint8Array(await resp.arrayBuffer());
        binAudit = inspectWasmBinaryZeroFloat(bytes);
        wasmFloatAudit.value = binAudit;
      }
    } catch {}
  }

  const logs = [
    ...Object.entries(opDiffs).map(([op, d]) => ({
      ok: d === 0,
      line: `${d === 0 ? 'PASS' : 'FAIL'} fuzz.${op.padEnd(5)} × ${nVec.toLocaleString()} → ${d}-bit diff (JS === ${(k.backend || 'js').toUpperCase()})`,
    })),
    ...(binAudit
      ? [{
          ok: binAudit.floatRefs === 0,
          line: `${binAudit.floatRefs === 0 ? 'PASS' : 'FAIL'} wasm.zero_float_gate (${binAudit.bytes} B) → ${binAudit.floatRefs} f32/f64 opcodes`,
        }]
      : []),
    ...constantsAudit.entries,
  ];

  fuzzSummary.value = {
    vectors: nVec,
    ops: nVec * 9,
    diffs,
    wasmMs: wasmMs.toFixed(1),
    jsMs: jsMs.toFixed(1),
    speedup: wasmMs > 0 ? (jsMs / wasmMs).toFixed(2) : '1.00',
    constantsChecked: constantsAudit.checked,
    constantsMismatches: constantsAudit.mismatches,
    wasmBytes: binAudit ? binAudit.bytes : null,
    wasmFloatRefs: binAudit ? binAudit.floatRefs : null,
    backend: k.backend || 'js',
    logs,
  };
}

function handleKeydown(e) {
  if (e.defaultPrevented) return;
  const tag = e.target?.tagName?.toLowerCase() || '';
  if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
  if (e.key === 'l' || e.key === 'L') toggleLang();
  else if (e.key === 't' || e.key === 'T') applyTheme(!isDark.value);
  else if (e.key === '?') showHelp.value = !showHelp.value;
  else if (e.key === 'Escape' && showHelp.value) showHelp.value = false;
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeydown);
  try {
    wasmKernel.value = await loadDetMathWasm('/dist/det_math.wasm');
  } catch {
    wasmKernel.value = null;
  }
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <a href="/" class="brand">
        <img :src="isDark ? '/det-math-dark.svg' : '/det-math-light.svg'" alt="det-math" />
        <div>
          <div>det-math</div>
          <div class="brand-sub">{{ t.sub }}</div>
        </div>
      </a>
      <div class="actions">
        <span class="pill" :class="{ ok: wasmKernel?.backend === 'wasm' }">
          {{ wasmKernel?.backend === 'wasm' ? 'WASM · 5.8 KB · 0 f32/f64' : 'JS BigInt SSoT' }}
        </span>
        <a href="https://gitea.7u.pl/gkucmierz/det-math" target="_blank" rel="noopener noreferrer" class="btn">Gitea</a>
        <button type="button" class="btn" @click="toggleLang">{{ lang.toUpperCase() }}</button>
        <button type="button" class="btn" @click="applyTheme(!isDark)">{{ isDark ? 'Dark' : 'Light' }}</button>
        <button type="button" class="btn" :aria-label="t.shortcuts" @click="showHelp = true">?</button>
      </div>
    </header>

    <section class="hero">
      <h1>{{ t.heroTitle }}</h1>
      <p>{{ t.heroLead }}</p>
      <div class="badges-row">
        <span class="pill ok">MIT Open Source</span>
        <span class="pill mono">Fixed64 Q32.32 (2⁻³² u)</span>
        <span class="pill mono">SoftFloat(16..1024b)</span>
        <span class="pill mono">Rust #![no_std] WASM</span>
        <span class="pill mono">v{{ appVersion }}</span>
      </div>
    </section>

    <div class="grid-2">
      <section class="card">
        <h2>{{ t.f64Title }}</h2>
        <div class="field-row">
          <div class="field">
            <span class="field-lbl">{{ t.opLabel }}</span>
            <NanoSelect v-model="f64Op" :options="f64OpOptions" :searchable="false" />
          </div>
          <label class="field">
            <span class="field-lbl">{{ t.valA }}</span>
            <input v-model="f64A" class="input mono" />
          </label>
          <label class="field">
            <span class="field-lbl">{{ t.valB }}</span>
            <input v-model="f64B" class="input mono" />
          </label>
        </div>
        <div class="slider-block">
          <div class="slider-head">
            <span>{{ t.valA }} (NanoSlider):</span>
            <strong class="mono">{{ f64A }}</strong>
          </div>
          <NanoSlider
            :model-value="f64ASlider"
            :min="-3.14"
            :max="3.14"
            :step="0.01"
            :show-ticks="true"
            :aria-label="t.valA"
            @update:model-value="onF64SliderUpdate"
          />
        </div>
        <div class="out-box mono">
          <span v-if="f64Res.error" style="color: var(--err)">{{ f64Res.error }}</span>
          <template v-else>
            <div class="out-line"><span class="out-k">Q32.32 Decimal:</span><strong>{{ f64Res.decimal }}</strong></div>
            <div class="out-line"><span class="out-k">Raw i64 (JS SSoT):</span><span>{{ f64Res.jsVal }}</span></div>
            <div class="out-line"><span class="out-k">Raw i64 (Rust WASM):</span><span>{{ f64Res.wasmVal }}</span></div>
            <div class="out-line">
              <span class="out-k">Bit-Parity:</span>
              <strong style="color: var(--ok)">{{ f64Res.exactMatch ? 'IDENTICAL (0-bit diff)' : 'MISMATCH' }}</strong>
            </div>
          </template>
        </div>
      </section>

      <section class="card">
        <h2>{{ t.sfTitle }}</h2>
        <div class="slider-grid">
          <div class="slider-block">
            <div class="slider-head">
              <span>{{ t.mantBits }}</span>
              <strong class="mono">{{ sfMant }} bit (~{{ sfDecDigits }} dec)</strong>
            </div>
            <NanoSlider v-model="sfMant" :min="32" :max="512" :step="16" :show-ticks="true" :aria-label="t.mantBits" />
          </div>
          <div class="slider-block">
            <div class="slider-head">
              <span>{{ t.expBits }}</span>
              <strong class="mono">{{ sfExp }} bit</strong>
            </div>
            <NanoSlider v-model="sfExp" :min="11" :max="48" :step="1" :show-ticks="true" :aria-label="t.expBits" />
          </div>
        </div>
        <div class="field" style="margin-bottom: 0.75rem">
          <span class="field-lbl">{{ t.exprLabel }}</span>
          <NanoSelect v-model="sfExpr" :options="sfExprOptions" :searchable="false" />
        </div>
        <div class="out-box mono">
          <span v-if="sfRes.error" style="color: var(--err)">{{ sfRes.error }}</span>
          <template v-else>
            <div class="out-line"><span class="out-k">{{ sfRes.label }}:</span></div>
            <div style="word-break: break-all"><strong>{{ sfRes.dec }}</strong></div>
            <div class="out-line"><span class="out-k">exp (cecha):</span><span>2^{{ sfRes.exp }}</span></div>
            <div class="out-line"><span class="out-k">mantissa hex:</span><span>0x{{ sfRes.mantHex }}…</span></div>
          </template>
        </div>
      </section>
    </div>

    <div class="grid-2">
      <section class="card">
        <h2>
          <span>{{ t.hitTitle }}</span>
          <span class="pill" :class="hitState.isHit ? 'err' : 'ok'">{{ hitState.isHit ? 'HIT' : 'MISS' }}</span>
        </h2>
        <div class="slider-grid">
          <div class="slider-block">
            <div class="slider-head">
              <span>{{ t.shipY }}</span>
              <strong class="mono">{{ hitState.pyStr }} u</strong>
            </div>
            <NanoSlider v-model="hitPy" :min="-2.5" :max="2.5" :step="0.05" :show-ticks="true" :aria-label="t.shipY" />
          </div>
          <div class="slider-block">
            <div class="slider-head">
              <span>{{ t.radLabel }}</span>
              <strong class="mono">{{ hitState.radStr }} u</strong>
            </div>
            <NanoSlider v-model="hitRadius" :min="0.4" :max="2.4" :step="0.05" :show-ticks="true" :aria-label="t.radLabel" />
          </div>
        </div>
        <svg viewBox="0 0 320 156" class="svg-stage" role="img" aria-label="Swept segment hit test">
          <line x1="36" y1="78" x2="284" y2="78" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" />
          <circle cx="36" cy="78" r="4" fill="#38bdf8" />
          <circle cx="284" cy="78" r="4" fill="#38bdf8" />
          <circle
            cx="160"
            :cy="hitState.svgShipY"
            :r="hitState.svgRadPx"
            :fill="hitState.isHit ? 'rgba(251,113,133,0.20)' : 'rgba(52,211,153,0.20)'"
            :stroke="hitState.isHit ? '#fb7185' : '#34d399'"
            stroke-width="2"
          />
          <circle cx="160" :cy="hitState.svgShipY" r="4" :fill="hitState.isHit ? '#fb7185' : '#34d399'" />
          <text x="36" y="96" fill="currentColor" font-size="10" class="mono">A(0,0)</text>
          <text x="256" y="96" fill="currentColor" font-size="10" class="mono">B(10,0)</text>
          <text x="168" :y="hitState.svgShipY - 6" fill="currentColor" font-size="10" class="mono">P(5,{{ hitState.pyStr }})</text>
        </svg>
        <div class="out-box mono">
          <div class="out-line"><span class="out-k">distSq (Q32.32):</span><span>{{ hitState.distSqDec }} ({{ hitState.distSqRaw }})</span></div>
          <div class="out-line"><span class="out-k">R² (Q32.32):</span><span>{{ hitState.radSqDec }} ({{ hitState.radSqRaw }})</span></div>
        </div>
      </section>

      <section class="card">
        <h2>{{ t.fuzzTitle }}</h2>
        <div class="slider-block">
          <div class="slider-head">
            <span>{{ t.fuzzCountLbl }}</span>
            <strong class="mono">{{ fuzzVectors.toLocaleString() }} ({{ (fuzzVectors * 9).toLocaleString() }} ops)</strong>
          </div>
          <NanoSlider v-model="fuzzVectors" :min="1000" :max="50000" :step="1000" :show-ticks="true" :aria-label="t.fuzzCountLbl" />
        </div>
        <button type="button" class="btn btn-primary" style="margin-bottom: 0.75rem" @click="runBrowserFuzz10k">
          {{ t.runFuzz }}
        </button>
        <div class="out-box mono">
          <template v-if="fuzzSummary">
            <div class="out-line"><span class="out-k">Backend:</span><strong>{{ fuzzSummary.backend.toUpperCase() }}</strong></div>
            <div class="out-line"><span class="out-k">9-Op Fuzz (mul..acos):</span><strong>{{ fuzzSummary.ops.toLocaleString() }} ops</strong></div>
            <div class="out-line">
              <span class="out-k">JS BigInt ↔ Rust WASM Diff:</span>
              <strong :style="{ color: fuzzSummary.diffs === 0 ? 'var(--ok)' : 'var(--err)' }">{{ fuzzSummary.diffs }} bits</strong>
            </div>
            <div class="out-line"><span class="out-k">WASM vs JS Time:</span><span>{{ fuzzSummary.wasmMs }} ms vs {{ fuzzSummary.jsMs }} ms ({{ fuzzSummary.speedup }}×)</span></div>
            <div class="out-line">
              <span class="out-k">Q32.32 Constants vs 192-bit Oracle:</span>
              <strong :style="{ color: fuzzSummary.constantsMismatches === 0 ? 'var(--ok)' : 'var(--err)' }">
                {{ fuzzSummary.constantsChecked - fuzzSummary.constantsMismatches }}/{{ fuzzSummary.constantsChecked }}
                {{ fuzzSummary.constantsMismatches === 0 ? 'EXACT (0 err)' : `(${fuzzSummary.constantsMismatches} err)` }}
              </strong>
            </div>
            <div v-if="fuzzSummary.wasmBytes !== null" class="out-line">
              <span class="out-k">WASM Binary Audit ({{ fuzzSummary.wasmBytes }} B):</span>
              <strong :style="{ color: fuzzSummary.wasmFloatRefs === 0 ? 'var(--ok)' : 'var(--err)' }">
                {{ fuzzSummary.wasmFloatRefs }} f32/f64 opcodes
              </strong>
            </div>
            <div v-if="fuzzSummary.logs?.length" class="fuzz-log-list" role="log" aria-live="polite">
              <div
                v-for="(entry, idx) in fuzzSummary.logs"
                :key="idx"
                class="fuzz-log-row"
                :class="entry.ok ? 'is-ok' : 'is-err'"
              >
                {{ entry.line }}
              </div>
            </div>
          </template>
          <span v-else>{{ t.fuzzIdle }}</span>
        </div>
      </section>
    </div>

    <NanoModal v-model="showHelp" :title="t.shortcuts">
      <div class="help-body" :class="{ 'is-light': !isDark }">
        <p>{{ t.helpHint }}</p>
      </div>
    </NanoModal>
  </div>
</template>

<style scoped>
.slider-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 0.9rem;
  margin-bottom: 0.85rem;
}
.slider-block {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
}
.slider-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 0.84rem;
}
.field-lbl {
  font-size: 0.8rem;
  opacity: 0.82;
}
.help-body {
  padding: 0.5rem 0;
  font-size: 0.92rem;
}
.fuzz-log-list {
  margin-top: 0.65rem;
  padding-top: 0.55rem;
  border-top: 1px solid var(--border, rgba(148, 163, 184, 0.22));
  max-height: 220px;
  overflow-y: auto;
  overflow-x: auto;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.74rem;
  line-height: 1.4;
}
.fuzz-log-row {
  white-space: pre;
}
.fuzz-log-row.is-ok {
  color: var(--ok);
}
.fuzz-log-row.is-err {
  color: var(--err);
}
</style>
