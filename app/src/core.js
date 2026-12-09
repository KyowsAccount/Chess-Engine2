// Núcleo do motor: carrega o WebAssembly e oferece chamadas síncronas. Roda dentro de um
// Web Worker no app e direto no Node nos testes (o código é o mesmo).
// Depende de parseFen, toSan, keyOf e sq (util.js), que o worker recebe junto.

// No Node (testes) as funções de util.js precisam ser importadas; no navegador/worker já são globais.
if (typeof module !== 'undefined' && typeof toSan === 'undefined') { var { toSan, keyOf } = require('./util.js'); }

function makeCore(b64) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const module = new WebAssembly.Module(bytes);
  let memory = null;
  const view = () => new DataView(memory.buffer);

  // O módulo só pede quatro funções ao sistema (relógio, escrita e fechamento de arquivo,
  // vindas da biblioteca C). Aqui elas são simuladas; qualquer outra responde "não suportado".
  const shim = {
    clock_time_get: (_id, _precision, ptr) => {
      view().setBigUint64(ptr, BigInt(Math.floor(performance.now() * 1e6)), true);  // monotônico, em ns
      return 0;
    },
    fd_write: (_fd, iovs, count, writtenPtr) => {
      let total = 0;
      for (let i = 0; i < count; i++) total += view().getUint32(iovs + i * 8 + 4, true);
      view().setUint32(writtenPtr, total, true);  // o motor não imprime nada que importe: descarta
      return 0;
    },
    fd_close: () => 0,
    fd_seek: () => 0,
  };
  const imports = {};
  for (const imp of WebAssembly.Module.imports(module)) {
    (imports[imp.module] ||= {})[imp.name] = shim[imp.name] || (() => 52);
  }
  const instance = new WebAssembly.Instance(module, imports);
  memory = instance.exports.memory;
  if (instance.exports._initialize) instance.exports._initialize();  // módulo "reator": inicializar antes de usar
  const w = instance.exports;
  w.w_init();

  const enc = new TextEncoder(), dec = new TextDecoder();
  const put = (ptr, text) => new Uint8Array(memory.buffer).set(enc.encode(text + '\0'), ptr);
  const out = () => {
    const mem = new Uint8Array(memory.buffer), start = w.w_out_ptr();
    let end = start;
    while (mem[end]) end++;
    return dec.decode(mem.subarray(start, end));
  };
  const load = (fen) => put(w.w_in_ptr(), fen);

  function legal(fen) {
    load(fen);
    const n = w.w_legal_moves();
    return n < 0 ? null : { moves: n ? out().split(' ') : [], status: w.w_status() };
  }

  // Aplica `uci` em `fen`: devolve o FEN novo, a notação (SAN), o status e os lances legais da nova posição.
  function step(fen, uci) {
    const before = legal(fen);
    if (!before || !before.moves.includes(uci)) return null;
    load(fen); put(w.w_in2_ptr(), uci);
    if (w.w_apply() !== 0) return null;
    const next = out();
    const after = legal(next);
    return { fen: next, san: toSan(fen, uci, before.moves, after.status), status: after.status, legal: after.moves };
  }

  function material(fen) { load(fen); return w.w_material(); }

  // Linhas da última profundidade completa, do ponto de vista de quem joga.
  function analyze(fen, depth, movetime, multipv) {
    load(fen);
    const n = w.w_analyze(depth, movetime, multipv);
    if (n <= 0) return [];
    return out().trim().split('\n').map((l) => {
      const t = l.split(' ');
      return { multipv: +t[0], depth: +t[1], score: { type: t[2], value: +t[3] }, nodes: +t[4], ms: +t[5], pv: t.slice(6) };
    });
  }

  function perft(fen, depth) { load(fen); return w.w_perft(depth) >>> 0; }

  // Constrói o livro: posição (chave) -> lances seguintes; posição depois de um lance de livro -> nome.
  // Linhas gerais vêm antes das específicas; cada ponto de ramificação tem uma linha curta com o nome certo.
  function buildBook(lines, startFen, tree = '') {
    const next = {}, names = {}, errors = [], weights = {};
    for (const [name, text] of lines) {
      let fen = startFen;
      const tokens = text.split(' ');
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        const info = legal(fen);
        const want = token.replace(/[+#]/g, '');
        const uci = info.moves.find((m) => toSan(fen, m, info.moves, 0) === want);
        if (!uci) { errors.push(`${name}: lance ilegal ou ambíguo "${token}" em ${fen}`); break; }
        const key = keyOf(fen);
        (next[key] ||= []);
        if (!next[key].includes(uci)) next[key].push(uci);
        fen = step(fen, uci).fen;
        // O fim de uma linha leva o nome dela; posições do meio ficam com o primeiro nome que as alcançou.
        if (i === tokens.length - 1 || !(keyOf(fen) in names)) names[keyOf(fen)] = name;
      }
    }
    if (tree) addTree(tree, startFen, next, weights, errors);
    return { next, names, weights, errors };
  }

  // Livro de partidas reais (book-real.js): árvore "lance:contagem(lances seguintes)". Entra por cima do livro à mão. Nas posições
  // com dados, o peso de cada lance é a contagem; um lance que só o livro à mão tem fica com o menor peso dali (continua possível,
  // mas raro). Fora dos dados, o livro à mão vale como antes: weights[chave] não existe e todos os lances pesam igual.
  function addTree(tree, startFen, next, weights, errors) {
    const toks = tree.match(/[a-h][1-8][a-h][1-8][qrbn]?:\d+|\(|\)/g) || [];
    let i = 0;
    const skip = () => { let d = 0; do { if (toks[i] === '(') d++; else if (toks[i] === ')') d--; i++; } while (d > 0 && i < toks.length); };
    const visit = (fen) => {
      const key = keyOf(fen), real = [];
      while (i < toks.length && toks[i] !== ')') {
        const [uci, n] = toks[i++].split(':');
        const info = step(fen, uci);
        if (!info) { errors.push(`livro real: lance ilegal ${uci} em ${fen}`); if (toks[i] === '(') skip(); continue; }
        real.push([uci, +n]);
        if (toks[i] === '(') { i++; visit(info.fen); i++; }
      }
      if (!real.length) return;
      const list = real.map((r) => r[0]), w = real.map((r) => r[1]), min = Math.min(...w);
      for (const u of next[key] || []) if (!list.includes(u)) { list.push(u); w.push(min); }
      next[key] = list; weights[key] = w;
    };
    visit(startFen);
  }

  return { legal, step, material, analyze, perft, buildBook };
}

if (typeof module !== 'undefined') module.exports = { makeCore };
