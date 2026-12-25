/* Compiles src/field.c and puts the result into index.html. You only need
   this after changing the C. It needs clang and wasm-ld:
     Mac:    brew install llvm lld     (Apple's own clang cannot do it)
     Linux:  apt install clang lld
   CLANG=/path/to/clang picks a specific one. Run from the repo root:
     node tools/build-wasm.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const out = path.join(os.tmpdir(), 'field.wasm');
execFileSync(process.env.CLANG || 'clang', ['--target=wasm32', '-O3', '-msimd128', '-ffast-math', '-nostdlib', '-Wl,--no-entry', '-Wl,--strip-all', '-Wl,-z,stack-size=16384', '-Wl,--export=__heap_base', '-Wl,--initial-memory=1048576', '-Wl,--max-memory=1073741824', '-o', out, 'src/field.c'], { stdio: 'inherit' });
const html = fs.readFileSync('index.html', 'utf8'), re = /var FIELD_WASM = '[A-Za-z0-9+/=]*';/;
if (!re.test(html)) { console.error('FIELD_WASM not found in index.html'); process.exit(1); }
fs.writeFileSync('index.html', html.replace(re, `var FIELD_WASM = '${fs.readFileSync(out).toString('base64')}';`));
console.log(`field.wasm: ${fs.statSync(out).size} bytes, written into index.html`);
