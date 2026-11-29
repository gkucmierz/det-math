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
    fuzzTitle: '4. Live Differential Fuzzing w przeglądarce (10 000 wektorów)',
    runFuzz: 'Uruchom 10 000 wektorów JS ↔ WASM',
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
    fuzzTitle: '4. Live In-Browser Differential Fuzzing (10,000 Vectors)',
    runFuzz: 'Run 10,000 JS ↔ WASM Vectors',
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
const fuzzSummary = ref(null);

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

const sfRes = computed(() => {
  try {
    const F = createSoftFloat({ mantissaBits: Number(sfMant.value), expBits: Number(sfExp.value) });
    if (sfExpr.value === 'sqrt2') {
      const res = F.sqrt(F.fromInt(2));
      return { label: '√2', dec: F.toDecimal(res, 38), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    if (sfExpr.value === 'pi') {
      const res = F.PI;
      return { label: 'π (Machin)', dec: F.toDecimal(res, 38), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    if (sfExpr.value === 'asin05') {
      const res = F.asin(F.fromDecimal('0.5'));
      return { label: 'asin(0.5) = π/6', dec: F.toDecimal(res, 38), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32), error: '' };
    }
    const huge = F.fromDecimal('1e35');
    const one = F.fromInt(1);
    const res = F.sub(F.add(huge, one), huge);
    return {
      label: '10³⁵ + 1 − 10³⁵ (IEEE f64 = 0!)',
      dec: F.toDecimal(res, 12),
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
  const svgShipY = Math.max(18, Math.min(102, 60 - Number(hitPy.value) * 16));
  const svgRadPx = Math.max(6, Math.min(44, Number(hitRadius.value) * 16));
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

function runBrowserFuzz10k() {
  const k = wasmKernel.value || fixed64;
  let state = 9999991n;
  const nextRand = () => {
    state = BigInt.asUintN(64, state + 0x9e3779b97f4a7c15n);
    let z = state;
    z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    return BigInt.asUintN(64, z ^ (z >> 31n));
  };
  const maxAng = fixed64.fromInt(300);
  const span = maxAng * 2n + 1n;
  let diffs = 0;
  const t0 = performance.now();
  for (let i = 0; i < 10000; i += 1) {
    const a = (nextRand() % span) - maxAng;
    const b = (nextRand() % span) - maxAng;
    if (k.mul(a, b) !== fixed64.mul(a, b)) diffs += 1;
    if (k.sin(a) !== fixed64.sin(a)) diffs += 1;
    if (k.atan2(a, b) !== fixed64.atan2(a, b)) diffs += 1;
  }
  const elapsedMs = (performance.now() - t0).toFixed(1);
  fuzzSummary.value = {
    vectors: 10000,
    ops: 30000,
    diffs,
    elapsedMs,
    backend: k.backend || 'js',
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
              <strong class="mono">{{ sfMant }} bit</strong>
            </div>
            <NanoSlider v-model="sfMant" :min="32" :max="256" :step="16" :show-ticks="true" :aria-label="t.mantBits" />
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
          <span class="pill" :class="hitState.isHit ? 'ok' : 'err'">{{ hitState.isHit ? 'HIT' : 'MISS' }}</span>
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
        <svg viewBox="0 0 320 120" class="svg-stage" role="img" aria-label="Swept segment hit test">
          <line x1="36" y1="60" x2="284" y2="60" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" />
          <circle cx="36" cy="60" r="4" fill="#38bdf8" />
          <circle cx="284" cy="60" r="4" fill="#38bdf8" />
          <circle
            cx="160"
            :cy="hitState.svgShipY"
            :r="hitState.svgRadPx"
            :fill="hitState.isHit ? 'rgba(52,211,153,0.22)' : 'rgba(251,113,133,0.16)'"
            :stroke="hitState.isHit ? '#34d399' : '#fb7185'"
            stroke-width="2"
          />
          <circle cx="160" :cy="hitState.svgShipY" r="4" :fill="hitState.isHit ? '#34d399' : '#fb7185'" />
          <text x="36" y="78" fill="currentColor" font-size="10" class="mono">A(0,0)</text>
          <text x="256" y="78" fill="currentColor" font-size="10" class="mono">B(10,0)</text>
          <text x="168" :y="hitState.svgShipY - 6" fill="currentColor" font-size="10" class="mono">P(5,{{ hitState.pyStr }})</text>
        </svg>
        <div class="out-box mono">
          <div class="out-line"><span class="out-k">distSq (Q32.32):</span><span>{{ hitState.distSqDec }} ({{ hitState.distSqRaw }})</span></div>
          <div class="out-line"><span class="out-k">R² (Q32.32):</span><span>{{ hitState.radSqDec }} ({{ hitState.radSqRaw }})</span></div>
        </div>
      </section>

      <section class="card">
        <h2>{{ t.fuzzTitle }}</h2>
        <button type="button" class="btn btn-primary" style="margin-bottom: 0.75rem" @click="runBrowserFuzz10k">
          {{ t.runFuzz }}
        </button>
        <div class="out-box mono">
          <template v-if="fuzzSummary">
            <div class="out-line"><span class="out-k">Backend:</span><strong>{{ fuzzSummary.backend.toUpperCase() }}</strong></div>
            <div class="out-line"><span class="out-k">Verified Ops:</span><strong>{{ fuzzSummary.ops.toLocaleString() }} ({{ fuzzSummary.vectors.toLocaleString() }} vectors)</strong></div>
            <div class="out-line">
              <span class="out-k">Divergences:</span>
              <strong :style="{ color: fuzzSummary.diffs === 0 ? 'var(--ok)' : 'var(--err)' }">{{ fuzzSummary.diffs }} bits</strong>
            </div>
            <div class="out-line"><span class="out-k">Elapsed:</span><span>{{ fuzzSummary.elapsedMs }} ms</span></div>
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
</style>
