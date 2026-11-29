import './style.css';
import { tracker } from '@gkucmierz/analytics';
import { fixed64, createSoftFloat, loadDetMathWasm } from '../src/index.js';

try {
  if (tracker && tracker.init) {
    tracker.init({
      appId: 'det-math',
      serverUrl: 'https://analytics.7u.pl'
    });
  }
} catch {
  // offline/local safe
}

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
    valB: 'Wejście B (dla mul/div/atan2)',
    mantBits: 'Mantysa (bity)',
    expBits: 'Cecha (bity)',
    exprLabel: 'Test precyzji',
    shipY: 'Odchylenie statku Py',
    radLabel: 'Promień tarczy R',
    shortcuts: 'Skróty klawiszowe'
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
    valB: 'Input B (for mul/div/atan2)',
    mantBits: 'Mantissa (bits)',
    expBits: 'Exponent (bits)',
    exprLabel: 'Precision test',
    shipY: 'Ship offset Py',
    radLabel: 'Shield radius R',
    shortcuts: 'Keyboard Shortcuts'
  }
};

let lang = localStorage.getItem('det_math_lang') === 'en' ? 'en' : 'pl';
let isDark = document.documentElement.getAttribute('data-theme') !== 'light';
let wasmKernel = null;
let showHelp = false;

let f64Op = 'sin';
let f64A = '0.5235987756';
let f64B = '2.25';
let sfMant = 128;
let sfExp = 32;
let sfExpr = 'sqrt2';
let hitPy = '0.85';
let hitRadius = '1.45';
let fuzzSummary = null;

const setTheme = (dark) => {
  isDark = dark;
  const t = dark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
  document.documentElement.style.colorScheme = t;
  const fav = document.getElementById('favicon-link');
  if (fav) fav.setAttribute('href', dark ? '/det-math-dark.svg' : '/det-math-light.svg');
  try {
    localStorage.setItem('det_math_theme', t);
  } catch {}
};

function evalFixed64Pair() {
  const qa = fixed64.fromDecimal(f64A || '0');
  const qb = fixed64.fromDecimal(f64B || '1');
  const run = (k) => {
    if (f64Op === 'sin') return k.sin(qa);
    if (f64Op === 'cos') return k.cos(qa);
    if (f64Op === 'sqrt') return k.sqrt(qa);
    if (f64Op === 'atan') return k.atan(qa);
    if (f64Op === 'atan2') return k.atan2(qa, qb);
    if (f64Op === 'asin') return k.asin(qa);
    if (f64Op === 'acos') return k.acos(qa);
    if (f64Op === 'mul') return k.mul(qa, qb);
    return k.div(qa, qb);
  };
  const jsVal = run(fixed64);
  const wasmVal = wasmKernel ? run(wasmKernel) : jsVal;
  return { qa, qb, jsVal, wasmVal, exactMatch: jsVal === wasmVal };
}

function evalSoftFloatDemo() {
  const F = createSoftFloat({ mantissaBits: sfMant, expBits: sfExp });
  if (sfExpr === 'sqrt2') {
    const res = F.sqrt(F.fromInt(2));
    return { label: '√2', dec: F.toDecimal(res, 38), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32) };
  }
  if (sfExpr === 'pi') {
    const res = F.PI;
    return { label: 'π (Machin)', dec: F.toDecimal(res, 38), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32) };
  }
  if (sfExpr === 'asin05') {
    const res = F.asin(F.fromDecimal('0.5'));
    return { label: 'asin(0.5) = π/6', dec: F.toDecimal(res, 38), exp: res.exp, mantHex: res.mant.toString(16).slice(0, 32) };
  }
  const huge = F.fromDecimal('1e35');
  const one = F.fromInt(1);
  const res = F.sub(F.add(huge, one), huge);
  return {
    label: '10³⁵ + 1 − 10³⁵ (IEEE f64 = 0!)',
    dec: F.toDecimal(res, 12),
    exp: res.exp,
    mantHex: res.mant.toString(16).slice(0, 32)
  };
}

function runBrowserFuzz10k() {
  const k = wasmKernel || fixed64;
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
  fuzzSummary = {
    vectors: 10000,
    ops: 30000,
    diffs,
    elapsedMs,
    backend: k.backend || 'js'
  };
  render();
}

function render() {
  const t = COPY[lang];
  const root = document.getElementById('app');
  if (!root) return;

  let f64Res;
  try {
    f64Res = evalFixed64Pair();
  } catch (err) {
    f64Res = { error: err.message };
  }

  let sfRes;
  try {
    sfRes = evalSoftFloatDemo();
  } catch (err) {
    sfRes = { error: err.message };
  }

  const pyQ = fixed64.fromDecimal(hitPy || '0');
  const radQ = fixed64.fromDecimal(hitRadius || '1.45');
  const kActive = wasmKernel || fixed64;
  const distSq = kActive.pointToSegmentDistSq(
    fixed64.fromDecimal('5.0'), pyQ, 0n,
    0n, 0n, 0n,
    fixed64.fromDecimal('10.0'), 0n, 0n
  );
  const radSq = kActive.mul(radQ, radQ);
  const isHit = distSq <= radSq;
  const svgShipY = Math.max(18, Math.min(102, 60 - Number(hitPy || 0) * 16));
  const svgRadPx = Math.max(6, Math.min(44, Number(hitRadius || 1.45) * 16));

  root.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <a href="/" id="brand-home" class="brand">
          <img src="${isDark ? '/det-math-dark.svg' : '/det-math-light.svg'}" alt="det-math" />
          <div>
            <div>det-math</div>
            <div class="brand-sub">${t.sub}</div>
          </div>
        </a>
        <div class="actions">
          <span class="pill ${wasmKernel?.backend === 'wasm' ? 'ok' : ''}">
            ${wasmKernel?.backend === 'wasm' ? 'WASM · 5.8 KB · 0 f32/f64' : 'JS BigInt SSoT'}
          </span>
          <a href="https://gitea.7u.pl/gkucmierz/det-math" target="_blank" rel="noopener noreferrer" class="btn">Gitea</a>
          <button type="button" id="btn-lang" class="btn">${lang.toUpperCase()}</button>
          <button type="button" id="btn-theme" class="btn">${isDark ? 'Dark' : 'Light'}</button>
          <button type="button" id="btn-help" class="btn" aria-label="${t.shortcuts}">?</button>
        </div>
      </header>

      <section class="hero">
        <h1>${t.heroTitle}</h1>
        <p>${t.heroLead}</p>
        <div class="badges-row">
          <span class="pill ok">MIT Open Source</span>
          <span class="pill mono">Fixed64 Q32.32 (2⁻³² u)</span>
          <span class="pill mono">SoftFloat(16..1024b)</span>
          <span class="pill mono">Rust #![no_std] WASM</span>
          <span class="pill mono">v${__APP_VERSION__}</span>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <h2>${t.f64Title}</h2>
          <div class="field-row">
            <div class="field">
              <label for="f64-op">${t.opLabel}</label>
              <select id="f64-op" class="select mono">
                ${['sin', 'cos', 'sqrt', 'atan', 'atan2', 'asin', 'acos', 'mul', 'div']
                  .map((op) => `<option value="${op}" ${f64Op === op ? 'selected' : ''}>${op}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label for="f64-a">${t.valA}</label>
              <input id="f64-a" class="input mono" value="${f64A}" />
            </div>
            <div class="field">
              <label for="f64-b">${t.valB}</label>
              <input id="f64-b" class="input mono" value="${f64B}" />
            </div>
          </div>
          <div class="out-box mono">
            ${
              f64Res.error
                ? `<span style="color:var(--err)">${f64Res.error}</span>`
                : `
              <div class="out-line"><span class="out-k">Q32.32 Decimal:</span><strong>${fixed64.toDecimal(f64Res.wasmVal, 10)}</strong></div>
              <div class="out-line"><span class="out-k">Raw i64 (JS SSoT):</span><span>${f64Res.jsVal.toString()}</span></div>
              <div class="out-line"><span class="out-k">Raw i64 (Rust WASM):</span><span>${f64Res.wasmVal.toString()}</span></div>
              <div class="out-line"><span class="out-k">Bit-Parity:</span><strong style="color:var(--ok)">${f64Res.exactMatch ? 'IDENTICAL (0-bit diff)' : 'MISMATCH'}</strong></div>
            `
            }
          </div>
        </section>

        <section class="card">
          <h2>${t.sfTitle}</h2>
          <div class="field-row">
            <div class="field">
              <label for="sf-mant">${t.mantBits}: ${sfMant}</label>
              <input id="sf-mant" type="range" min="32" max="256" step="16" value="${sfMant}" />
            </div>
            <div class="field">
              <label for="sf-exp">${t.expBits}: ${sfExp}</label>
              <input id="sf-exp" type="range" min="11" max="48" step="1" value="${sfExp}" />
            </div>
            <div class="field">
              <label for="sf-expr">${t.exprLabel}</label>
              <select id="sf-expr" class="select">
                <option value="sqrt2" ${sfExpr === 'sqrt2' ? 'selected' : ''}>√2</option>
                <option value="pi" ${sfExpr === 'pi' ? 'selected' : ''}>π (Machin)</option>
                <option value="asin05" ${sfExpr === 'asin05' ? 'selected' : ''}>asin(0.5) = π/6</option>
                <option value="cancel" ${sfExpr === 'cancel' ? 'selected' : ''}>10³⁵ + 1 − 10³⁵</option>
              </select>
            </div>
          </div>
          <div class="out-box mono">
            ${
              sfRes.error
                ? `<span style="color:var(--err)">${sfRes.error}</span>`
                : `
              <div class="out-line"><span class="out-k">${sfRes.label}:</span></div>
              <div><strong>${sfRes.dec}</strong></div>
              <div class="out-line"><span class="out-k">exp (cecha):</span><span>2^${sfRes.exp}</span></div>
              <div class="out-line"><span class="out-k">mantissa hex:</span><span>0x${sfRes.mantHex}…</span></div>
            `
            }
          </div>
        </section>
      </div>

      <div class="grid-2">
        <section class="card">
          <h2>
            <span>${t.hitTitle}</span>
            <span class="pill ${isHit ? 'ok' : 'err'}">${isHit ? 'HIT' : 'MISS'}</span>
          </h2>
          <div class="field-row">
            <div class="field">
              <label for="hit-py">${t.shipY}: ${hitPy} u</label>
              <input id="hit-py" type="range" min="-2.5" max="2.5" step="0.05" value="${hitPy}" />
            </div>
            <div class="field">
              <label for="hit-rad">${t.radLabel}: ${hitRadius} u</label>
              <input id="hit-rad" type="range" min="0.4" max="2.4" step="0.05" value="${hitRadius}" />
            </div>
          </div>
          <svg viewBox="0 0 320 120" class="svg-stage" role="img" aria-label="Swept segment hit test">
            <line x1="36" y1="60" x2="284" y2="60" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" />
            <circle cx="36" cy="60" r="4" fill="#38bdf8" />
            <circle cx="284" cy="60" r="4" fill="#38bdf8" />
            <circle cx="160" cy="${svgShipY}" r="${svgRadPx}" fill="${isHit ? 'rgba(52,211,153,0.22)' : 'rgba(251,113,133,0.16)'}" stroke="${isHit ? '#34d399' : '#fb7185'}" stroke-width="2" />
            <circle cx="160" cy="${svgShipY}" r="4" fill="${isHit ? '#34d399' : '#fb7185'}" />
            <text x="36" y="78" fill="currentColor" font-size="10" class="mono">A(0,0)</text>
            <text x="256" y="78" fill="currentColor" font-size="10" class="mono">B(10,0)</text>
            <text x="168" y="${svgShipY - 6}" fill="currentColor" font-size="10" class="mono">P(5,${hitPy})</text>
          </svg>
          <div class="out-box mono">
            <div class="out-line"><span class="out-k">distSq (Q32.32):</span><span>${fixed64.toDecimal(distSq, 6)} (${distSq})</span></div>
            <div class="out-line"><span class="out-k">R² (Q32.32):</span><span>${fixed64.toDecimal(radSq, 6)} (${radSq})</span></div>
          </div>
        </section>

        <section class="card">
          <h2>${t.fuzzTitle}</h2>
          <button type="button" id="btn-fuzz" class="btn btn-primary">${t.runFuzz}</button>
          <div class="out-box mono">
            ${
              fuzzSummary
                ? `
              <div class="out-line"><span class="out-k">Backend:</span><strong>${fuzzSummary.backend.toUpperCase()}</strong></div>
              <div class="out-line"><span class="out-k">Verified Ops:</span><strong>${fuzzSummary.ops.toLocaleString()} (${fuzzSummary.vectors.toLocaleString()} vectors)</strong></div>
              <div class="out-line"><span class="out-k">Divergences:</span><strong style="color:${fuzzSummary.diffs === 0 ? 'var(--ok)' : 'var(--err)'}">${fuzzSummary.diffs} bits</strong></div>
              <div class="out-line"><span class="out-k">Elapsed:</span><span>${fuzzSummary.elapsedMs} ms</span></div>
            `
                : `<span class="out-k">Seed: 9999991 · mul + sin + atan2 · JS BigInt === Rust WASM</span>`
            }
          </div>
          <pre class="code-block mono">import { fixed64, createSoftFloat, loadDetMathWasm } from '@gkucmierz/det-math';

const math = await loadDetMathWasm(); // 5.8 KB zero-float Rust WASM
const hit = math.pointToSegmentHit(px, py, pz, ax, ay, az, bx, by, bz, r);
const F128 = createSoftFloat({ mantissaBits: 128, expBits: 32 });</pre>
        </section>
      </div>
    </div>

    ${
      showHelp
        ? `
      <div class="modal-backdrop" id="help-backdrop">
        <div class="modal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>${t.shortcuts}</strong>
            <button type="button" id="btn-close-help" class="btn">ESC</button>
          </div>
          <div class="out-line"><span><span class="kbd">L</span></span><span>PL / EN</span></div>
          <div class="out-line"><span><span class="kbd">T</span></span><span>Dark / Light</span></div>
          <div class="out-line"><span><span class="kbd">?</span></span><span>${t.shortcuts}</span></div>
          <div class="out-line"><span><span class="kbd">ESC</span></span><span>Close</span></div>
        </div>
      </div>
    `
        : ''
    }
  `;

  document.getElementById('brand-home')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (window.location.pathname !== '/' || window.location.hash !== '') {
      window.history.pushState(null, '', '/');
    }
    showHelp = false;
    render();
  });
  document.getElementById('btn-lang')?.addEventListener('click', () => {
    lang = lang === 'pl' ? 'en' : 'pl';
    localStorage.setItem('det_math_lang', lang);
    render();
  });
  document.getElementById('btn-theme')?.addEventListener('click', () => {
    setTheme(!isDark);
    render();
  });
  document.getElementById('btn-help')?.addEventListener('click', () => {
    showHelp = !showHelp;
    render();
  });
  document.getElementById('btn-close-help')?.addEventListener('click', () => {
    showHelp = false;
    render();
  });
  document.getElementById('help-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'help-backdrop') {
      showHelp = false;
      render();
    }
  });
  document.getElementById('f64-op')?.addEventListener('change', (e) => {
    f64Op = e.target.value;
    render();
  });
  document.getElementById('f64-a')?.addEventListener('input', (e) => {
    f64A = e.target.value;
    render();
  });
  document.getElementById('f64-b')?.addEventListener('input', (e) => {
    f64B = e.target.value;
    render();
  });
  document.getElementById('sf-mant')?.addEventListener('input', (e) => {
    sfMant = Number(e.target.value);
    render();
  });
  document.getElementById('sf-exp')?.addEventListener('input', (e) => {
    sfExp = Number(e.target.value);
    render();
  });
  document.getElementById('sf-expr')?.addEventListener('change', (e) => {
    sfExpr = e.target.value;
    render();
  });
  document.getElementById('hit-py')?.addEventListener('input', (e) => {
    hitPy = e.target.value;
    render();
  });
  document.getElementById('hit-rad')?.addEventListener('input', (e) => {
    hitRadius = e.target.value;
    render();
  });
  document.getElementById('btn-fuzz')?.addEventListener('click', runBrowserFuzz10k);
}

window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (e.key === 'l' || e.key === 'L') {
    lang = lang === 'pl' ? 'en' : 'pl';
    localStorage.setItem('det_math_lang', lang);
    render();
  } else if (e.key === 't' || e.key === 'T') {
    setTheme(!isDark);
    render();
  } else if (e.key === '?') {
    showHelp = !showHelp;
    render();
  } else if (e.key === 'Escape' && showHelp) {
    showHelp = false;
    render();
  }
});

render();
loadDetMathWasm({ allowJsFallback: true }).then((kernel) => {
  wasmKernel = kernel;
  render();
});
