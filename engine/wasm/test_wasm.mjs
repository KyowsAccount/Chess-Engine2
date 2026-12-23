// Confere o motor em WebAssembly contra os números do motor nativo, no Node.
// Uso: node --no-warnings engine/wasm/test_wasm.mjs   (depois de engine/wasm/build.sh)
import { readFileSync } from 'node:fs';
import { WASI } from 'node:wasi';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const wasi = new WASI({ version: 'preview1' });
const module = new WebAssembly.Module(readFileSync(path.join(here, '../../build-wasm/engine.wasm')));
const instance = new WebAssembly.Instance(module, wasi.getImportObject());
wasi.initialize(instance);
const w = instance.exports;
w.w_init();

const enc = new TextEncoder(), dec = new TextDecoder();
function put(ptr, text) { const b = enc.encode(text + '\0'); new Uint8Array(w.memory.buffer).set(b, ptr); }
function out() { const m = new Uint8Array(w.memory.buffer); const p = w.w_out_ptr(); let e = p; while (m[e]) e++; return dec.decode(m.subarray(p, e)); }
const call = (fn, fen, ...a) => { put(w.w_in_ptr(), fen); return w[fn](...a); };

let fails = 0, total = 0;
function check(name, got, want) {
  total++;
  if (got === want) console.log(`OK    ${name}`);
  else { fails++; console.log(`ERRO  ${name}: obtido ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`); }
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const KIWI = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const POS3 = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';

// 1) perft: mesmos números do motor nativo e da fonte de referência
check('perft início d5', call('w_perft', START, 5) >>> 0, 4865609);
check('perft início d6', call('w_perft', START, 6) >>> 0, 119060324);
check('perft Kiwipete d4', call('w_perft', KIWI, 4) >>> 0, 4085603);
check('perft posição 3 d5', call('w_perft', POS3, 5) >>> 0, 674624);

// 2) regras usadas pela interface
check('lances legais no início', call('w_legal_moves', START), 20);
check('lista de lances legais', out().split(' ').sort().join(' '),
  'a2a3 a2a4 b1a3 b1c3 b2b3 b2b4 c2c3 c2c4 d2d3 d2d4 e2e3 e2e4 f2f3 f2f4 g1f3 g1h3 g2g3 g2g4 h2h3 h2h4');
check('status normal', call('w_status', START), 0);
check('status xeque', call('w_status', 'rnbqkbnr/ppp2ppp/8/1B1pp3/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 3'), 1);
check('status xeque-mate', call('w_status', 'R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1'), 2);
check('status afogamento', call('w_status', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 3);
check('status FEN inválido', call('w_status', 'isto não é um FEN'), -1);
put(w.w_in_ptr(), START); put(w.w_in2_ptr(), 'e2e4');
check('aplicar e2e4: código', w.w_apply(), 0);
check('aplicar e2e4: FEN', out(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
put(w.w_in2_ptr(), 'e2e5');
check('aplicar lance ilegal', w.w_apply(), -1);
check('material início', call('w_material', START), 0);
check('material sem a dama branca', call('w_material', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1'), -9);

// 3) a busca tem que dar o MESMO lance e o MESMO número de nós do motor nativo com a mesma rede
//    (igualdade de nós é o que denunciaria corrupção de memória, por exemplo pilha pequena)
const baseline = readFileSync(path.join(here, '../tests/search_baseline_rede.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
for (const line of baseline) {
  const [name, fen, depth, best, nodes] = line.split(';');
  const t0 = performance.now();
  const lines = call('w_analyze', fen, +depth, 0, 1);
  const ms = Math.round(performance.now() - t0);
  const f = out().trim().split(' ');
  check(`busca ${name} d${depth} (${ms} ms): linhas`, lines, 1);
  check(`busca ${name} d${depth}: lance`, f[6], best);
  check(`busca ${name} d${depth}: nós`, +f[4], +nodes);
}

// 4) MultiPV e mate pelo caminho da interface
check('MultiPV 3: linhas', call('w_analyze', KIWI, 5, 0, 3), 3);
const firsts = out().trim().split('\n').map((l) => l.split(' ')[6]);
check('MultiPV 3: primeiros lances distintos', new Set(firsts).size, 3);
call('w_analyze', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 4, 0, 1);
const mateLine = out().trim().split(' ');  // multipv profundidade tipo valor nós ms lance...
check('mate em 1: placar', `${mateLine[2]} ${mateLine[3]}`, 'mate 1');
check('mate em 1: lance', mateLine[6], 'a1a8');
check('sem lance legal', call('w_analyze', 'R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', 3, 0, 1), 0);
const t1 = performance.now();
call('w_analyze', KIWI, 64, 150, 1);
check('movetime 150 ms respeitado (<400 ms)', performance.now() - t1 < 400, true);

console.log(`\n${total} verificações, ${fails} falha(s).`);
process.exit(fails ? 1 : 0);
