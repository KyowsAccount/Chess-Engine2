// Teste MANUAL contra o Lichess e o Chess.com de verdade (precisa de internet; por isso não roda no verify.sh).
// Abre o app num Chromium, busca as partidas recentes de um usuário público em cada site, carrega uma e confere que a análise
// começa. Serve para checar a única coisa que os testes com URLs interceptadas (e2e_analise.cjs) não checam: que o NAVEGADOR
// consegue chamar as APIs reais (CORS, User-Agent, formato). Se HTTPS_PROXY estiver definido, o Chromium usa esse proxy.
//
// O que este teste mostrou, rodado do ambiente de nuvem em que o projeto foi feito (Chromium sem tela, atrás de um proxy):
// o Lichess respondeu 404 às partidas (ele recusa navegadores automatizados e o curl, e o 404 é igual ao de usuário inexistente)
// e o Chess.com respondeu 403 sem cabeçalho de CORS (o navegador mostra isso como "bloqueado por CORS"). Ou seja: ESTE TESTE
// FALHA nesse ambiente, e isso não prova que um navegador comum, numa conexão comum, falharia. Rode numa máquina sua.
//
// Uso: node app/test/live_apis.cjs [usuario-lichess] [usuario-chesscom]     (padrão: DrNykterstein hikaru)
//      node app/test/live_apis.cjs --http   também repete pela página servida por http (docs/jogar.html), além de file://
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const viaHttp = process.argv.includes('--http');
const [uLichess = 'DrNykterstein', uChesscom = 'hikaru'] = args;
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
let failures = 0;
const check = (name, ok, detail) => { if (ok) console.log(`OK    ${name}`); else { failures++; console.log(`ERRO  ${name}${detail !== undefined ? ': ' + JSON.stringify(detail) : ''}`); } };

async function rodar(browser, url, rotulo) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage();
  const erros = [], respostas = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('response', (r) => { if (/lichess\.org\/api|api\.chess\.com/.test(r.url())) respostas.push(`${r.status()} ${r.url().replace(/\?.*/, '')}`); });
  page.on('requestfailed', (r) => { if (/lichess\.org|chess\.com/.test(r.url())) respostas.push(`FALHOU ${r.url().replace(/\?.*/, '')} ${r.failure() && r.failure().errorText}`); });
  await page.goto(url);
  await page.waitForFunction(() => document.querySelectorAll('#board .sq').length === 64, null, { timeout: 30000 });
  console.log(`\n== ${rotulo}: ${url.split('?')[0]}`);
  for (const [fonte, usuario, quem] of [['lichess', uLichess, 'Lichess'], ['chesscom', uChesscom, 'Chess.com']]) {
    await page.click('#btn-import');
    await page.locator(`input[name=src][value=${fonte}]`).check({ force: true });
    await page.fill('#user-name', usuario);
    await page.click('#import-go');
    try {
      await page.waitForFunction(() => document.querySelectorAll('#game-list .game').length > 0 || /não achou|conexão|erro|variantes|não tem partidas|minuto/.test(document.getElementById('import-msg').textContent), null, { timeout: 60000 });
    } catch (e) { /* cai na conferência abaixo */ }
    const n = await page.locator('#game-list .game').count(), msg = await page.locator('#import-msg').innerText();
    check(`${quem}: a busca de "${usuario}" trouxe partidas (${n}) — mensagem: "${msg}"`, n > 0, msg);
    if (!n) { await page.click('#import-cancel'); continue; }
    const primeira = (await page.locator('#game-list .game').first().innerText()).replace(/\n/g, ' | ');
    console.log(`      primeira da lista: ${primeira}`);
    await page.locator('#game-list .game').first().click();
    await page.waitForFunction(() => S.mode === 'analise' && S.plies.length > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => S.plies.filter((p) => p.label).length >= 3, null, { timeout: 90000 });
    const r = await page.evaluate(() => ({ lances: S.plies.length, rotulados: S.plies.filter((p) => p.label).length, erro: S.game.erro, fonte: S.game.fonte, analisador: primaryAnalyzer() }));
    check(`${quem}: a partida carrega inteira (${r.lances} lances), sem erro de leitura, e os rótulos começam a chegar (${r.rotulados}, ${r.analisador})`, r.lances > 0 && !r.erro && r.rotulados >= 3, r);
  }
  await page.click('#btn-import');
  await page.locator('input[name=src][value=lichess]').check({ force: true });
  await page.fill('#user-name', 'zz_usuario_que_nao_existe_98765');
  await page.click('#import-go');
  await page.waitForFunction(() => /não achou|conexão|erro|minuto|não tem partidas/.test(document.getElementById('import-msg').textContent), null, { timeout: 60000 });
  const inexistente = await page.locator('#import-msg').innerText();
  check(`Lichess, usuário inexistente: "${inexistente}"`, /não achou esse usuário/.test(inexistente));
  console.log('      respostas das APIs:', respostas.join(' ; '));
  check(`sem erro de página nem do navegador (CORS aparece como erro no console)`, erros.length === 0, erros);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  console.log(`Chromium ${browser.version()}${proxy ? ', via proxy ' + proxy : ''}`);
  await rodar(browser, 'file://' + path.resolve(__dirname, '../xadrez.html'), 'arquivo baixado (file://)');
  if (viaHttp) {
    const root = path.resolve(__dirname, '../../docs');
    const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm' };
    const server = http.createServer((req, res) => {
      const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('não achei'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    await rodar(browser, `http://127.0.0.1:${server.address().port}/jogar.html`, 'site (http, com Stockfish)');
    server.close();
  }
  await browser.close();
  console.log(`\n${failures ? failures + ' falha(s)' : 'tudo certo'}.`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.log('FALHOU:', e.message); process.exit(1); });
