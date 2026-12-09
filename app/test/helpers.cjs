// Ajudantes dos testes no Node: carrega o motor WebAssembly pelo MESMO núcleo usado no navegador.
const fs = require('node:fs');
const path = require('node:path');
const { makeCore } = require('../src/core.js');

// ENGINE_WASM troca o motor (para comparar uma versão nova com uma antiga, ver tools/medicoes/niveis.md).
const wasmPath = process.env.ENGINE_WASM || path.join(__dirname, '../../build-wasm/engine.wasm');
function loadCore() {
  return makeCore(fs.readFileSync(wasmPath).toString('base64'));
}

let failures = 0, total = 0;
function check(name, ok, detail) {
  total++;
  if (ok) console.log(`OK    ${name}`);
  else { failures++; console.log(`ERRO  ${name}${detail !== undefined ? ': ' + JSON.stringify(detail) : ''}`); }
}
function finish() {
  console.log(`\n${total} verificações, ${failures} falha(s).`);
  process.exit(failures ? 1 : 0);
}
module.exports = { loadCore, check, finish };
