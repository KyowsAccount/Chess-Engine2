// Cliente do Stockfish quando o arquivo demora ou falta (sem navegador: Worker e relógio de mentira).
// Uso: node app/test/stockfish.test.cjs
const { mock } = require('node:test');
const { check, finish } = require('./helpers.cjs');
const { StockfishClient } = require('../src/stockfish-client.js');

mock.timers.enable({ apis: ['setTimeout'] });

// atraso: ms até o "uciok"; null = o arquivo não existe (o navegador dispara onerror).
function fakeWorker(atraso) {
  globalThis.Worker = class {
    postMessage(m) {
      if (m !== 'uci') return;
      if (atraso === null) setTimeout(() => this.onerror(), 10);
      else setTimeout(() => this.onmessage({ data: 'uciok' }), atraso);
    }
    terminate() {}
  };
}

(async () => {
  fakeWorker(30000);
  const lento = new StockfishClient();
  mock.timers.tick(30000);
  check('rede lenta (30 s para carregar): o Stockfish ainda aparece', (await lento.ready) === true);

  fakeWorker(null);
  const semArquivo = new StockfishClient();
  mock.timers.tick(10);
  check('arquivo ausente: desiste na hora, sem esperar o prazo', (await semArquivo.ready) === false);

  finish();
})();
