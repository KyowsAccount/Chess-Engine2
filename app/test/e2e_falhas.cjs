// Falhas provocadas no site de verdade (por http, com Stockfish): motor que cai, trava, não sobe ou não devolve lance,
// troca de analisador no meio e motor contra motor com o aprofundamento ligado. Leva uns 2 minutos.
// Uso: node app/test/e2e_falhas.cjs   (precisa do Playwright; sem ele, pula)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright não encontrado: teste das falhas pulado.'); process.exit(0); }

const root = path.resolve(__dirname, '../../docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.wasm': 'application/wasm' };
let failures = 0, total = 0;
const check = (name, ok, detail) => { total++; if (ok) console.log(`OK    ${name}`); else { failures++; console.log(`ERRO  ${name}${detail !== undefined ? ': ' + JSON.stringify(detail) : ''}`); } };

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('não achei'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const errors = [];
  const open = async (init) => {
    const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    if (init) await page.addInitScript(init);
    await page.goto(`${base}/jogar.html`);
    await page.waitForFunction(() => S.sf === true, null, { timeout: 30000 });
    return page;
  };
  let page = null;
  // cada cenário numa página nova, para um travamento não contaminar o seguinte
  const fresh = async (who = 'stockfish', init = null) => {
    if (page) await page.close();
    page = await open(init);
    await page.evaluate((v) => { $('analysis-by').value = v; $('analysis-by').onchange(); }, who);
  };
  const until = (fn, ms = 30000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);
  const pause = (ms) => page.waitForTimeout(ms);
  const free = async () => { await page.evaluate(() => newGame('w', null, { mode: 'livre' })); await pause(300); };
  const move = (m) => page.evaluate((u) => applyMove(u), m);
  const deeper = (ms) => until(() => S.evalDepth >= 13, ms);
  const analyzeBy = (v) => page.evaluate((who) => { $('analysis-by').value = who; $('analysis-by').onchange(); }, v);

  // 1) o Stockfish cai enquanto rotula: o resultado vazio não pode ficar no cache
  await fresh(); await free(); await move('b1a3'); await move('h7h5'); await pause(1500);
  await page.evaluate(() => {
    const original = sfAnalysis.analyze.bind(sfAnalysis);
    sfAnalysis.analyze = (...a) => { sfAnalysis.analyze = original; const p = original(...a); sfAnalysis.worker.onerror(); window.__crashed = true; return p; };
  });
  await move('a1b1');
  check('Stockfish cai durante o rótulo: o lance ainda ganha rótulo', await until(() => window.__crashed && S.plies[2] && !S.plies[2].inBook && S.plies[2].label, 20000));

  // 2) o Worker do aprofundamento trava sem dar erro: depois do prazo ele é trocado
  await fresh(); await free(); await move('b1a3');
  check('aprofunda antes de travar', await deeper());
  await page.evaluate(() => { deepStockfish.worker.postMessage = () => {}; });
  await move('h7h5');
  await pause(13000);
  await move('a1b1');
  check('Worker fundo travado: volta a aprofundar', await deeper(25000));

  // 3) trocar de analisador libera o Worker fundo do outro
  await fresh(); await free(); await move('b1a3'); await deeper();
  await analyzeBy('mapinguari');
  check('trocou para o Mapinguari: o Stockfish fundo é liberado', await page.evaluate(() => deepStockfish === null));
  check('e o Mapinguari aprofunda', await until(() => deepMapinguari !== null && S.evalDepth >= 13, 40000));
  await analyzeBy('stockfish');
  check('voltou para o Stockfish: o Mapinguari fundo é liberado', await page.evaluate(() => deepMapinguari === null));
  check('e o Stockfish continua aprofundando', await deeper());
  // ao abrir uma partida o site passa sozinho para o Stockfish, sem ninguém mexer no seletor
  await fresh('mapinguari'); await free(); await move('b1a3');
  const had = await until(() => deepMapinguari !== null && S.evalDepth >= 13, 40000);
  await page.evaluate(() => { S.analyzerChosen = false; loadGame({ sans: ['e4', 'e5'], fonte: 'PGN', resultado: '*', brancas: { nome: 'Brancas' }, pretas: { nome: 'Pretas' } }); });
  await pause(500);
  check('abrir uma partida libera o Mapinguari fundo', had && await page.evaluate(() => primaryAnalyzer() === 'stockfish' && deepMapinguari === null));

  // 4) motor sem lance (ou que dá erro): não fica "pensando" para sempre
  await fresh('mapinguari');
  await page.evaluate(() => { window.__choose = chooseEngineMove; chooseEngineMove = async () => null; newGame('b', 'medio'); });
  await pause(1500);
  check('motor sem lance: sai de "pensando" e explica', await page.evaluate(() => !S.thinking && /não devolveu lance/.test($('status').textContent)), await page.locator('#status').innerText());
  await page.evaluate(() => { let n = 0; chooseEngineMove = (o) => (n++ === 0 ? Promise.reject(new Error('provocado')) : window.__choose(o)); newGame('b', 'medio'); });
  check('falha passageira: a segunda tentativa joga', await until(() => S.plies.length === 1, 20000));
  await page.evaluate(() => { chooseEngineMove = async () => null; newGame('w', null, { mode: 'motores', w: levelCfg('medio'), b: levelCfg('medio'), speed: 1000 }); });
  await pause(1500);
  check('motor contra motor sem lance: pausa e explica', await page.evaluate(() => S.paused && !S.thinking && /não devolveu lance/.test($('status').textContent)));
  await page.evaluate(() => { chooseEngineMove = window.__choose; });
  await page.click('#btn-pause');
  check('e "Continuar" tenta de novo', await until(() => S.plies.length >= 2, 20000));

  // 5) motor contra motor nos níveis rápidos: continua aprofundando, sem três buscas ao mesmo tempo
  for (const who of ['stockfish', 'mapinguari']) {
    await fresh(who);
    await page.evaluate(() => {
      // como num aparelho lento: o rótulo do Stockfish ainda corre quando o primeiro degrau tentaria começar
      const label = sfAnalysis.analyze.bind(sfAnalysis);
      sfAnalysis.analyze = (...a) => new Promise((ok) => setTimeout(ok, 700)).then(() => label(...a));
      window.__three = 0;
      const original = StockfishClient.prototype.analyze;
      StockfishClient.prototype.analyze = function (...a) { if (this === deepStockfish && S.thinking && labeling > 0) window.__three++; return original.apply(this, a); };
      newGame('w', null, { mode: 'motores', w: levelCfg('medio'), b: levelCfg('forte'), speed: 1000 });
    });
    await pause(25000);
    const r = await page.evaluate(() => ({ deep: [...deepLines.values()].filter((l) => l[0].depth >= 13).length, three: window.__three, plies: S.plies.length }));
    check(`motor contra motor com ${who} analisando: aprofunda`, r.deep > 0, r);
    check(`motor contra motor com ${who} analisando: não soma três buscas`, r.three === 0, r);
  }

  // 6) o Worker do aprofundamento não sobe na primeira vez (2º Stockfish criado na página)
  await fresh('stockfish', () => {
    const Real = window.Worker; let n = 0;
    window.Worker = function (url, opts) { if (String(url).includes('stockfish') && ++n === 2) throw new Error('falha provocada'); return new Real(url, opts); };
  });
  await pause(2000);
  await free(); await move('b1a3');
  check('Worker fundo que não sobe: a posição seguinte tenta de novo', await deeper(20000));

  // 6b) corridas e entradas do tabuleiro
  await fresh('mapinguari'); await free();
  const duplo = await page.evaluate(async () => { await Promise.all([applyMove('e2e4'), applyMove('e2e4')]); return S.plies.length; });
  check('o mesmo lance pedido duas vezes entra uma vez só', duplo === 1, duplo);

  const tres = await page.evaluate(() => {
    const a = 'rnbqkbnr/pppp1ppp/8/8/3pP3/8/PPP2PPP/RNBQKBNR b KQkq ';
    const guardado = S.fens;
    S.fens = [`${a}e3 0 3`, `${a}- 4 5`, `${a}- 8 7`];
    const r = endOf({ status: 0, white: true, fenAfter: `${a}- 8 7` });
    S.fens = guardado;
    return r && r.text;
  });
  check('posição com en passant possível não conta como repetição da sem', tres === null, tres);

  await page.evaluate(async () => { await newGame('w', null, { mode: 'livre' }); }); await pause(300);
  const casa = async (s) => { const b = await page.locator(`#board [data-sq="${s}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [x0, y0] = await casa('g1'), [x1, y1] = await casa('f3');
  await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 4 });
  await page.evaluate(() => render());  // um rótulo que chega no meio do arraste redesenha a tela
  const arrastando = await page.evaluate(() => !!document.querySelector('#board .piece.dragging'));
  check('a peça continua na mão quando a tela é redesenhada no meio do arraste', arrastando);
  await page.mouse.up(); await pause(300);
  check('e o lance arrastado entra', await page.evaluate(() => S.plies.length === 1 && S.plies[0].uci === 'g1f3'));

  await move('e7e5'); await pause(300);
  const volta = await page.evaluate(async () => {
    $('promo').hidden = false;  // como se a escolha da promoção estivesse aberta
    await Promise.all([undo(), undo()]);
    return { lances: S.plies.length, legais: S.legalList.length, promo: $('promo').hidden };
  });
  check('desfazer duas vezes seguidas: posição certa e a escolha de promoção fecha', volta.lances === 0 && volta.legais === 20 && volta.promo, volta);

  await move('e2e4'); await move('e7e5'); await pause(300);
  await page.focus('#analysis-by'); await page.keyboard.press('ArrowLeft');
  const noSelect = await page.evaluate(() => S.view);
  check('seta numa lista suspensa não anda pela partida', noSelect === 2, noSelect);

  // 7) na página inicial, só o tabuleiro tem contorno (não os ícones dos selos abaixo dele)
  await page.goto(`${base}/index.html`);
  const outline = await page.evaluate(() => [getComputedStyle(document.querySelector('#quadro')).outlineStyle, getComputedStyle(document.querySelector('.tabuleiro .selo svg')).outlineStyle]);
  check('página inicial: contorno no tabuleiro, não nos selos', outline[0] === 'solid' && outline[1] === 'none', outline);

  check('sem erros de JavaScript', errors.length === 0, errors.slice(0, 3));
  await browser.close(); server.close();
  console.log(`${total} verificações, ${failures} falha(s).`);
  process.exit(failures ? 1 : 0);
})();
