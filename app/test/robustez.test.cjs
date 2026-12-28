// Entradas ruins e pedidos atrasados, no Node: o núcleo do motor, o leitor de partidas e a fila sem Worker.
const fs = require('node:fs');
const path = require('node:path');
const { loadCore, check, finish } = require('./helpers.cjs');
const { replayGame } = require('../src/pgn.js');

const core = loadCore();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

(async () => {
  // um FEN enorme (tag de um PGN colado) não pode escrever por cima da memória do motor
  const antes = core.analyze(START, 6, 0, 1)[0];
  let longo, depois;
  try { longo = core.legal('a'.repeat(300000)); depois = core.analyze(START, 6, 0, 1)[0]; } catch (e) { longo = String(e); }
  check('FEN enorme é recusado e o motor continua igual', longo === null && depois && depois.nodes === antes.nodes && depois.pv[0] === antes.pv[0], { longo, depois: depois && depois.nodes, antes: antes.nodes });

  let r;
  try { r = await replayGame({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', sans: ['e4'], legalFn: (f) => core.legal(f), stepFn: (f, m) => core.step(f, m) }); } catch (e) { r = String(e); }
  check('partida com posição inicial inválida volta com erro, sem estourar', !!r.error && r.plies.length === 0, r);

  // sem Worker o motor roda na própria página: um pedido agendado antes do reinício não pode derrubar o motor novo
  const src = fs.readFileSync(path.join(__dirname, '../src/engine-client.js'), 'utf8');
  const fake = () => ({ legal: () => 'ok' });
  const EngineClient = new Function('makeCore', 'WORKER_SOURCE', `${src}\nreturn EngineClient;`)(fake, '');
  const motor = new EngineClient('');
  await motor.ready;
  const velho = motor.call('legal', ['x']);  // fica agendado
  motor.restart();
  const novo = await motor.ready.then(() => motor.call('legal', ['y'])).catch((e) => `caiu: ${e.message}`);
  check('reiniciar com um pedido agendado: o velho volta null e o motor novo responde', (await velho) === null && novo === 'ok', novo);
  finish();
})();
