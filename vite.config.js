import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const buildId = `${pkg.version}-${Date.now().toString(36)}`;

function copyWasmAndVersionPlugin() {
  return {
    name: 'det-math-copy-wasm-and-version',
    closeBundle() {
      const outDir = path.resolve('dist-app');
      const wasmSrc = path.resolve('dist/det_math.wasm');
      const wasmDstDir = path.join(outDir, 'dist');
      if (fs.existsSync(wasmSrc)) {
        fs.mkdirSync(wasmDstDir, { recursive: true });
        fs.copyFileSync(wasmSrc, path.join(wasmDstDir, 'det_math.wasm'));
      }
      fs.writeFileSync(
        path.join(outDir, 'version.json'),
        JSON.stringify(
          {
            name: pkg.name,
            version: pkg.version,
            buildId,
            builtAt: new Date().toISOString()
          },
          null,
          2
        )
      );
    }
  };
}

export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify(buildId),
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  server: {
    port: 24110,
    host: true
  },
  build: {
    outDir: 'dist-app',
    emptyOutDir: true
  },
  plugins: [vue(), copyWasmAndVersionPlugin()]
});
