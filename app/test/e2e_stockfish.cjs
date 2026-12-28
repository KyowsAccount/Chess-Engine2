// Teste ponta a ponta do Stockfish no site: serve a pasta docs/ num servidor local (como o GitHub Pages serviria) e joga
// em jogar.html de verdade. O caso SEM Stockfish (arquivo baixado, file://) é coberto por e2e.cjs.
// Uso: node app/test/e2e_stockfish.cjs [pasta-para-capturas]   (precisa do Playwright; sem ele, pula)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright não encontrado: teste do Stockfish pulado.'); process.exit(0); }

const shots = process.argv[2];
const root = path.resolve(__dirname, '../../docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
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
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  const errors = [], wasm = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.url().endsWith('.wasm')) wasm.push({ url: r.url().split('/').pop(), status: r.status(), tipo: r.headers()['content-type'] }); });
  const text = (sel) => page.locator(sel).innerText();
  const waitFor = (fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms });
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };

  await page.goto(`${base}/jogar.html`);
  await waitFor(() => document.querySelectorAll('#board .sq').length === 64 && /Sua vez/.test(document.getElementById('status').textContent));
  await waitFor(() => S.sf === true);
  check('no site o Stockfish carrega (handshake uciok) e o seletor "Análise por" aparece', await page.evaluate(() => S.sf && !document.getElementById('analysis-row').hidden));
  check('o .wasm do Stockfish chega com o tipo application/wasm', wasm.some((w) => /stockfish/.test(w.url) && w.status === 200 && w.tipo === 'application/wasm'), wasm);

  // 1) o diálogo oferece os níveis do Stockfish
  await page.click('#btn-new');
  await page.locator('input[name=grupo][value=stockfish] + .opt').click();
  const niveis = await text('#levels');
  check('a aba Stockfish mostra os níveis (e sem o aviso de "abra o site")', /Monstro/.test(niveis) && !/abra o site/.test(niveis), niveis);
  await shot('sf-dialogo');
  await page.locator('input[name=color][value=w]').check({ force: true });
  await page.locator('input[name=level][value=sf2200]').check({ force: true });
  await page.click('#newform button[type=submit]');
  await waitFor(() => S.level === 'sf2200' && !S.thinking && S.plies.length === 0);

  // 2) jogar contra o Stockfish (nível limitado): ele responde com um lance legal
  await page.click('[data-sq="e2"]'); await page.click('[data-sq="e4"]');
  await waitFor(() => S.plies.length >= 2 && !S.thinking, null, 40000);
  const resp = await page.evaluate(async () => ({ lance: S.plies[1].uci, legais: (await rules.legal(S.plies[1].fenBefore)).moves }));
  check('o Stockfish do nível sf2200 respondeu com um lance legal', resp.legais.includes(resp.lance), resp);
  await waitFor(() => S.plies.every((p) => p.label), null, 30000);
  check('rótulos chegam (Mapinguari analisa por padrão)', await page.evaluate(() => S.analyzer === 'mapinguari' && S.plies.every((p) => p.label)));

  // 3) trocar a análise para o Stockfish: o que estava rotulado é rotulado de novo, e o cache não mistura os dois motores
  await page.selectOption('#analysis-by', 'stockfish');
  check('trocar a análise limpa os rótulos para refazê-los', await page.evaluate(() => S.analyzer === 'stockfish' && primaryAnalyzer() === 'stockfish'));
  await waitFor(() => S.plies.every((p) => p.label), null, 40000);
  const chaves = await page.evaluate(() => [...cache.keys()].map((k) => k.split('|')[0]));
  check('depois de trocar, os rótulos vêm do Stockfish e o cache guarda os dois analisadores separados', chaves.includes('stockfish') && chaves.every((k) => k === 'stockfish' || k === 'mapinguari'), chaves);
  await waitFor(() => /^[+\-M]/.test(S.evalText), null, 15000);
  check('a avaliação mostrada é a do Stockfish (título da barra)', /Stockfish 19/.test(await page.evaluate(() => document.querySelector('#who-top .ev').title)));
  await page.selectOption('#analysis-by', 'ambos');
  await waitFor(() => /Stockfish .* · Mapinguari /.test(S.evalText), null, 20000);
  check('"Os dois" mostra o número de cada motor lado a lado', /Stockfish [+\-M]\S* · Mapinguari [+\-M]\S*/.test(await page.evaluate(() => S.evalText)), await page.evaluate(() => S.evalText));
  await shot('sf-ambos');

  // 4) motor contra motor: Stockfish contra Mapinguari, avaliado pelos dois
  await page.click('#btn-new');
  await page.locator('input[name=mode][value=motores]').check({ force: true });
  const opcoes = await page.evaluate(() => [...document.querySelectorAll('#eve-w optgroup')].map((g) => g.label));
  check('motor contra motor: as listas têm os grupos Mapinguari, Stockfish e Estilos', ['Mapinguari', 'Stockfish 19 (só no site)', 'Estilos'].every((l) => opcoes.includes(l)), opcoes);
  await page.selectOption('#eve-w', 'sf2200'); await page.selectOption('#eve-b', 'casual');
  await page.evaluate(() => { document.getElementById('speed').value = '300'; });  // o seletor só aparece depois que a partida começa
  await page.click('#newform button[type=submit]');
  await waitFor(() => S.mode === 'motores' && S.plies.length >= 4, null, 60000);
  const eve = await page.evaluate(() => ({ nomes: [engineName('w'), engineName('b')], motor: S.engines.w.motor, n: S.plies.length }));
  check('motor contra motor com Stockfish: os dois jogam e os nomes dizem quem é quem', eve.motor === 'stockfish' && /Stockfish/.test(eve.nomes[0]) && /Mapinguari/.test(eve.nomes[1]), eve);
  await page.click('#btn-pause');
  await waitFor(() => S.paused && !S.thinking, null, 20000);
  await waitFor(() => S.plies.every((p) => p.label), null, 60000);
  check('motor contra motor: os lances dos dois lados recebem rótulo do Stockfish', await page.evaluate(() => S.analyzer === 'ambos' && S.plies.every((p) => p.label)));
  const legalidade = await page.evaluate(async () => { for (const p of S.plies) if (!(await rules.legal(p.fenBefore)).moves.includes(p.uci)) return p.uci; return null; });
  check('motor contra motor: todos os lances jogados são legais', legalidade === null, legalidade);
  await shot('sf-eve');

  check('nenhum erro no console durante todo o teste', errors.length === 0, errors);
  await browser.close();
  server.close();
  console.log(`\n${total} verificações, ${failures} falha(s).`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.log('FALHOU:', e.message); server.close(); process.exit(1); });
