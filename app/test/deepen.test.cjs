// Testes do agendador de aprofundamento (app/src/deepen.js), com relógio e motor falsos: node app/test/deepen.test.cjs
const assert = require('node:assert');
const { DEEP, makeDeepener } = require('../src/deepen.js');

function mundo(opts = {}) {
  const m = { t: 0, timer: null, hidden: false, busy: false, calls: [], found: [] };
  m.deep = makeDeepener({
    analyze: async (p, depth, movetime) => {
      m.calls.push({ key: p.key, depth, movetime });
      m.t += opts.cost || 100;
      if (opts.during) opts.during(m);
      return opts.lines ? opts.lines(p, depth, m) : [{ depth, score: { type: 'cp', value: 10 }, pv: ['e2e4'] }];
    },
    hidden: () => m.hidden, busy: () => m.busy, found: (p, lines) => m.found.push([p.key, lines[0].depth]),
    setTimer: (fn, ms) => (m.timer = { fn, ms }), clearTimer: () => { m.timer = null; }, now: () => m.t,
  });
  // Dispara o temporizador pendente (e espera o degrau terminar); false se não há nada marcado.
  m.tick = async () => { const x = m.timer; if (!x) return false; m.timer = null; await x.fn(); return true; };
  m.run = async (max = 40) => { let n = 0; while (n < max && (await m.tick())) n++; return n; };
  return m;
}

const testes = {
  async 'sobe um degrau por chamada, de 13 a 18, e para'() {
    const m = mundo();
    m.deep.look({ key: 'a' });
    assert.strictEqual(m.timer.ms, DEEP.settle);
    await m.run();
    assert.deepStrictEqual(m.calls.map((c) => c.depth), [13, 14, 15, 16, 17, 18]);
    assert.ok(m.calls.every((c) => c.movetime === DEEP.slice));
    assert.strictEqual(m.timer, null);
  },
  async 'descansa o mesmo tempo que a chamada levou'() {
    const m = mundo({ cost: 700 });
    m.deep.look({ key: 'a' });
    await m.tick();
    assert.strictEqual(m.timer.ms, 700);
  },
  async 'a mesma posição não recomeça; outra volta para 13'() {
    const m = mundo();
    m.deep.look({ key: 'a' });
    await m.tick(); await m.tick();
    m.deep.look({ key: 'a' });
    await m.tick();
    m.deep.look({ key: 'b' });
    await m.tick();
    assert.deepStrictEqual(m.calls.map((c) => c.key + c.depth), ['a13', 'a14', 'a15', 'b13']);
  },
  async 'posição já aprofundada retoma de onde parou'() {
    const m = mundo();
    m.deep.look({ key: 'a', depth: 16 });
    await m.run();
    assert.deepStrictEqual(m.calls.map((c) => c.depth), [17, 18]);
  },
  async 'aba escondida não manda chamada; ao voltar, continua'() {
    const m = mundo();
    m.deep.look({ key: 'a' });
    await m.tick();
    m.hidden = true;
    await m.run();
    assert.strictEqual(m.calls.length, 1);
    assert.strictEqual(m.timer, null);
    m.hidden = false; m.deep.wake();
    await m.tick();
    assert.deepStrictEqual(m.calls.map((c) => c.depth), [13, 14]);
  },
  async 'motor ocupado: espera sem chamar'() {
    const m = mundo();
    m.busy = true;
    m.deep.look({ key: 'a' });
    await m.tick(); await m.tick();
    assert.strictEqual(m.calls.length, 0);
    m.busy = false;
    await m.tick();
    assert.strictEqual(m.calls.length, 1);
  },
  async 'resultado de posição antiga é descartado'() {
    const m = mundo({ during: (w) => w.deep.look({ key: 'b' }) });
    m.deep.look({ key: 'a' });
    await m.tick();
    assert.deepStrictEqual(m.found, []);
  },
  async 'chamada cortada repete o degrau, até o teto de tempo'() {
    const m = mundo({ cost: DEEP.slice, lines: () => [{ depth: 12, score: { type: 'cp', value: 0 }, pv: ['e2e4'] }] });
    m.deep.look({ key: 'a' });
    await m.run();
    assert.strictEqual(m.calls.length, DEEP.budget / DEEP.slice);
    assert.ok(m.calls.every((c) => c.depth === 13));
    assert.deepStrictEqual(m.found, []);
  },
  async 'motor que volta cedo sem chegar ao degrau (mate com lance único) não é chamado de novo'() {
    const m = mundo({ cost: 3, lines: () => [{ depth: 5, score: { type: 'mate', value: -3 }, pv: ['h8h7'] }] });
    m.deep.look({ key: 'a' });
    await m.run();
    assert.strictEqual(m.calls.length, 1);
    assert.strictEqual(m.timer, null);
  },
  async 'uma das linhas ainda rasa não conta'() {
    const m = mundo({ lines: (p, depth) => [{ depth, score: { type: 'cp', value: 0 }, pv: ['a'] }, { depth: depth - 1, score: { type: 'cp', value: 0 }, pv: ['b'] }] });
    m.deep.look({ key: 'a' });
    await m.tick();
    assert.deepStrictEqual(m.found, []);
  },
  async 'mate encontrado, motor sem resposta e sem posição: para'() {
    const mate = mundo({ lines: (p, depth) => [{ depth, score: { type: 'mate', value: 3 }, pv: ['a'] }] });
    mate.deep.look({ key: 'a' });
    await mate.run();
    assert.strictEqual(mate.calls.length, 1);
    const nada = mundo({ lines: () => null });
    nada.deep.look({ key: 'a' });
    await nada.run();
    assert.strictEqual(nada.calls.length, 1);
    nada.deep.look(null);
    assert.strictEqual(nada.timer, null);
  },
};

(async () => {
  let falhas = 0;
  for (const [nome, t] of Object.entries(testes)) {
    try { await t(); console.log('ok  ', nome); } catch (e) { falhas++; console.log('FALHA', nome, '-', e.message); }
  }
  console.log(`${Object.keys(testes).length - falhas}/${Object.keys(testes).length}`);
  process.exit(falhas ? 1 : 0);
})();
