// Teste ponta a ponta da análise de partidas: PGN colado, Lichess e Chess.com, num Chromium de verdade.
// As URLs das duas APIs são INTERCEPTADAS pelo Playwright: nada sai para a internet.
// Parte 1: o arquivo baixado por file:// (sem Stockfish). Parte 2: o site por http (com Stockfish).
// Uso: node app/test/e2e_analise.cjs [pasta-para-capturas]   (precisa do Playwright; sem ele, pula)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright não encontrado: teste da análise pulado.'); process.exit(0); }

const shots = process.argv[2];
let failures = 0, total = 0;
const check = (name, ok, detail) => { total++; if (ok) console.log(`OK    ${name}`); else { failures++; console.log(`ERRO  ${name}${detail !== undefined ? ': ' + JSON.stringify(detail) : ''}`); } };

const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#';
const OUTRA = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6';
const pgnDe = (white, black, moves, result, extra = '') => `[Event "Teste"]\n[Site "https://exemplo.test/1"]\n[White "${white}"]\n[Black "${black}"]\n[WhiteElo "1500"]\n[BlackElo "1400"]\n[Result "${result}"]\n${extra}\n` +
  moves.split(' ').map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + m).join(' ') + ` ${result}\n`;
const liGame = (id, white, black, moves, extra = {}) => JSON.stringify({ id, rated: true, variant: 'standard', speed: 'blitz', createdAt: 1795636441790, status: 'resign', winner: 'white',
  players: { white: { user: { name: white }, rating: 1500 }, black: { user: { name: black }, rating: 1400 } }, opening: { name: 'Defesa Siciliana' }, moves, clock: { initial: 180, increment: 0 }, ...extra });
const ccGame = (n, white, black, moves) => ({ url: `https://www.chess.com/game/live/${n}`, time_control: '600', end_time: 1796775942 + n, time_class: 'rapid', rules: 'chess',
  white: { username: white, rating: 1500, result: 'win' }, black: { username: black, rating: 1400, result: 'resigned' }, pgn: pgnDe(white, black, moves, '1-0') });

const pedidos = [];
async function simular(ctx) {
  const json = (route, status, body, tipo = 'application/json') => route.fulfill({ status, contentType: tipo, headers: { 'access-control-allow-origin': '*' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  await ctx.route(/lichess\.org\/api\/games\/user\//, (route) => {
    const url = route.request().url(); pedidos.push({ url, accept: route.request().headers().accept });
    const user = decodeURIComponent(url.split('/user/')[1].split('?')[0]);
    if (user === 'naoexiste' || user === 'bloqueado') return json(route, 404, { error: 'Not found' });   // "bloqueado": as partidas dão 404, mas o perfil existe
    if (user === 'limite') return json(route, 429, 'Too many requests', 'text/plain');
    if (user === 'semrede') return route.abort();
    if (user === 'vazio') return json(route, 200, '', 'application/x-ndjson');
    return json(route, 200, [liGame('abc12345', 'Ana', 'Bia', OPERA, { winner: 'white', status: 'mate' }), liGame('xyz98765', 'Bia', 'Ana', OUTRA, { winner: 'black', status: 'resign' }),
      liGame('var00001', 'Ana', 'Bia', OUTRA, { variant: 'chess960' })].join('\n') + '\n', 'application/x-ndjson');
  });
  await ctx.route(/lichess\.org\/api\/user\//, (route) => {          // perfil: o app consulta quando as partidas dão 404
    const url = route.request().url(); pedidos.push({ url, accept: route.request().headers().accept });
    const user = decodeURIComponent(url.split('/api/user/')[1]);
    return user === 'naoexiste' ? json(route, 404, { error: 'Not found' }) : json(route, 200, { id: user.toLowerCase(), username: user });
  });
  await ctx.route(/api\.chess\.com\/pub\/player\//, (route) => {
    const url = route.request().url(); pedidos.push({ url, accept: route.request().headers().accept });
    const user = url.split('/player/')[1].split('/')[0];
    if (user === 'naoexiste') return json(route, 404, { code: 0, message: 'User "naoexiste" not found.' });
    if (/\/games\/archives$/.test(url)) return json(route, 200, { archives: [`https://api.chess.com/pub/player/${user}/games/2026/12`] });
    return json(route, 200, { games: [ccGame(1, 'Ana', 'Bia', OPERA), ccGame(2, 'Bia', 'Ana', OUTRA)] });
  });
}

const ignorarRede = (e) => /Failed to load resource|ERR_FAILED/.test(e);   // o teste de "sem rede" aborta a requisição de propósito

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await simular(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const text = (sel) => page.locator(sel).innerText();
  const waitFor = (fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms });
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
  const abrir = async () => { await page.click('#btn-import'); await waitFor(() => document.getElementById('dlg-import').open); };
  const fonte = async (v) => { await page.locator(`input[name=src][value=${v}]`).check({ force: true }); };

  // ================= parte 1: arquivo baixado (file://), analisador Mapinguari =================
  await page.goto('file://' + path.resolve(__dirname, '../xadrez.html'));
  await waitFor(() => document.querySelectorAll('#board .sq').length === 64 && /Sua vez/.test(document.getElementById('status').textContent));
  await abrir();
  check('o diálogo abre em "Colar PGN", com a caixa de texto e o aviso vazio', await page.evaluate(() => !document.getElementById('src-pgn').hidden && document.getElementById('src-user').hidden && document.getElementById('import-go').textContent === 'Analisar'));
  await shot('an-dialogo');

  // erros de PGN, antes de qualquer análise
  await page.click('#import-go');
  check('PGN vazio: pede para colar', /Cole o PGN/.test(await text('#import-msg')));
  await page.fill('#pgn-text', 'isto não é um PGN');
  await page.click('#import-go');
  check('texto sem lances: mensagem clara (e o diálogo continua aberto)', /Não achei nenhum lance/.test(await text('#import-msg')) && await page.evaluate(() => document.getElementById('dlg-import').open));
  await page.fill('#pgn-text', pgnDe('A', 'B', OUTRA, '*', '[Variant "Chess960"]'));
  await page.click('#import-go');
  check('Chess960: recusado com o motivo', /não é suportada/.test(await text('#import-msg')), await text('#import-msg'));

  // colar uma partida (com nome de jogador malicioso)
  const ataque = '<img src=x onerror=window.__xss=1>';   // sem aspas duplas: dentro de um cabeçalho PGN elas precisariam de escape
  await page.fill('#pgn-text', pgnDe(ataque, 'Bia', OPERA, '1-0'));
  await page.click('#import-go');
  await waitFor(() => S.mode === 'analise' && S.plies.length === 33);
  check('PGN colado: a partida carrega (33 lances), o diálogo fecha e o modo é Análise', await page.evaluate(() => S.mode === 'analise' && !document.getElementById('dlg-import').open && S.human === null));
  await waitFor(() => S.plies.every((p) => p.label), null, 120000);
  check('todos os lances são rotulados em segundo plano (Mapinguari, sem Stockfish no arquivo baixado)', await page.evaluate(() => S.plies.every((p) => p.label) && !S.sf && primaryAnalyzer() === 'mapinguari'));
  const xss = await page.evaluate(() => window.__xss), cabecalhos = (await text('#who-top')) + (await text('#who-bottom')) + (await text('#summary'));
  check('nome de jogador malicioso aparece como texto (cabeçalho e resumo) e NÃO executa', xss === undefined && cabecalhos.includes('<img src=x'), { xss, cabecalhos: cabecalhos.slice(0, 120) });
  check('a faixa de nível mostra fonte e resultado; nomes e Elo nos cabeçalhos', /Análise · PGN · 1-0/.test(await text('#levelline')) && /Bia \(1400\)/.test(await text('#who-top') + await text('#who-bottom')), [await text('#levelline'), await text('#who-top')]);
  check('o resumo aparece (sem precisar de xeque-mate na tela) com os dois lados e a precisão', await page.evaluate(() => !document.getElementById('summary').hidden && /Precisão média/.test(document.getElementById('summary').textContent) && /Bia \(1400\)/.test(document.getElementById('summary').textContent)));
  check('a partida começa na posição inicial; desfazer fica desligado', await page.evaluate(() => S.view === 0 && document.getElementById('btn-undo').disabled));
  await shot('an-pronta');

  // revisão: botões, motivo, barra
  await page.click('#nav-last');
  check('último lance: Rd8# é xeque-mate, com a faixa de fim de partida e o rei tombado', await page.evaluate(() => S.view === 33 && S.over && S.over.winner === 'w' && !!document.querySelector('.piece.mated')) && /Xeque-mate/.test(await text('#endband')));
  // setas do melhor lance no modo análise: num lance em que o motor preferia outro, verde no melhor e azul no jogado
  const iMelhor = await page.evaluate(() => S.plies.findIndex((p) => p.best && p.best !== p.uci));
  if (iMelhor >= 0) {
    await page.click(`#moves .mv[data-i="${iMelhor + 1}"]`);
    const seg = await page.evaluate(() => [...document.querySelectorAll('#arrows .arrow')].map((a) => a.getAttribute('style')));
    check('análise: no lance em que o motor preferia outro aparecem a seta verde (melhor) e a azul (jogado)', seg.length === 2 && /1f9d55/.test(seg[0]) && /2f7de1/.test(seg[1]), seg);
  } else check('análise: há ao menos um lance em que o motor preferia outro (para testar as setas)', false, 'nenhum');
  await page.click('#moves .mv[data-i="1"]');
  check('o motivo do rótulo aparece ao clicar num lance', /abertura conhecido/i.test(await text('#why')), await text('#why'));
  await page.keyboard.press('ArrowRight');
  check('setas navegam pela partida (e não há diálogo aberto roubando o teclado)', await page.evaluate(() => S.view === 2));
  const antes = await page.evaluate(() => S.plies.length);
  await page.click('[data-sq="e2"]'); await page.waitForTimeout(600);
  check('clicar no tabuleiro não joga nada e nenhum motor responde (só revisão)', await page.evaluate((n) => S.plies.length === n && S.selected === null && !S.thinking, antes));

  // várias partidas no mesmo texto: lista para escolher
  await abrir();
  await page.fill('#pgn-text', pgnDe('Ana', 'Bia', OUTRA, '1-0') + '\n' + pgnDe('Cris', 'Dani', 'd4 d5 c4 e6', '1/2-1/2'));
  await page.click('#import-go');
  check('duas partidas no texto: lista para escolher', (await page.locator('#game-list .game').count()) === 2 && /Escolha uma/.test(await text('#import-msg')));
  await page.locator('#game-list .game').nth(1).click();
  await waitFor(() => S.mode === 'analise' && S.plies.length === 4 && S.game.brancas.nome === 'Cris');
  check('escolher da lista carrega a partida certa (e o resultado de empate não é mate)', await page.evaluate(() => S.game.resultado === '1/2-1/2' && S.over === null));

  // abandono: não tomba o rei
  await abrir();
  await page.fill('#pgn-text', pgnDe('Ana', 'Bia', 'e4 e5 Nf3 Nc6 Bb5 a6', '1-0'));
  await page.click('#import-go');
  await waitFor(() => S.mode === 'analise' && S.plies.length === 6);
  await page.click('#nav-last');
  check('partida que acabou por abandono: sem rei tombado nem faixa de xeque-mate', await page.evaluate(() => S.over === null && !document.querySelector('.piece.mated') && document.getElementById('endband').hidden));

  // ---- Lichess ----
  await abrir(); await fonte('lichess');
  check('Lichess: o aviso diz para onde vão os pedidos e o botão vira "Buscar partidas"', /direto do seu navegador para o Lichess/.test(await text('#user-note')) && (await text('#import-go')) === 'Buscar partidas');
  await page.fill('#user-name', 'Ana');
  await page.click('#import-go');
  await waitFor(() => document.querySelectorAll('#game-list .game').length > 0);
  const li = pedidos.filter((p) => /lichess/.test(p.url)).pop();
  check('Lichess: a lista mostra as 2 partidas de xadrez padrão (a de Chess960 fica de fora e é avisada)', (await page.locator('#game-list .game').count()) === 2 && /1 de variantes/.test(await text('#import-msg')), await text('#import-msg'));
  check('Lichess: pediu ndjson, o usuário certo e só xadrez padrão', li.accept === 'application/x-ndjson' && /\/api\/games\/user\/Ana\?max=20/.test(li.url) && /perfType=ultraBullet/.test(li.url), li);
  check('Lichess: a lista mostra nomes, Elo, resultado, controle e abertura', /Ana \(1500\) × Bia \(1400\)/.test(await page.locator('#game-list .game').first().innerText()) && /3\+0/.test(await page.locator('#game-list .game').first().innerText()) && /Defesa Siciliana/.test(await page.locator('#game-list .game').first().innerText()), await text('#game-list'));
  await shot('an-lista');
  await page.locator('#game-list .game').nth(1).click();
  await waitFor(() => S.mode === 'analise' && S.game.fonte === 'Lichess' && S.plies.length === 10);
  check('Lichess: a partida em que o usuário joga de pretas abre com o tabuleiro virado', await page.evaluate(() => S.orientation === 'b' && S.game.pretas.nome === 'Ana'));

  // regressão: depois de buscar um usuário, trocar para PGN não pode herdar o nome buscado (o tabuleiro virava)
  await abrir(); await fonte('lichess');
  await page.fill('#user-name', 'Ana'); await page.click('#import-go');
  await waitFor(() => document.querySelectorAll('#game-list .game').length > 0);
  await fonte('pgn');
  await page.fill('#pgn-text', pgnDe('Cris', 'Ana', OUTRA, '1-0') + '\n' + pgnDe('Dani', 'Ana', 'd4 d5 c4 e6', '1-0'));
  await page.click('#import-go');
  await page.locator('#game-list .game').first().click();
  await waitFor(() => S.mode === 'analise' && S.game.fonte === 'PGN' && S.plies.length === 10);
  check('PGN colado depois de uma busca: o tabuleiro não vira por causa do usuário buscado antes', await page.evaluate(() => S.orientation === 'w'));

  // erros de rede e de usuário
  for (const [usuario, esperado, nome] of [['naoexiste', /não achou esse usuário/, 'usuário inexistente (404)'], ['limite', /um minuto/, 'limite de pedidos (429)'], ['bloqueado', /recusou o pedido/, 'pedido recusado (404 nas partidas, perfil existe)'], ['semrede', /conexão/, 'sem rede'], ['vazio', /não tem partidas/, 'sem partidas'], ['a/b', /Escreva o nome/, 'nome inválido']]) {
    await abrir(); await fonte('lichess');
    await page.fill('#user-name', usuario); await page.click('#import-go');
    await waitFor((re) => new RegExp(re).test(document.getElementById('import-msg').textContent) && !document.getElementById('import-go').disabled, esperado.source);
    check(`Lichess, ${nome}: mensagem em português e o botão volta a funcionar`, true);
    await page.click('#import-cancel');
  }

  // ---- Chess.com ----
  await abrir(); await fonte('chesscom');
  await page.fill('#user-name', 'Bia'); await page.click('#import-go');
  await waitFor(() => document.querySelectorAll('#game-list .game').length === 2);
  const cc = pedidos.filter((p) => /chess\.com/.test(p.url));
  check('Chess.com: lista os arquivos mensais (usuário em minúsculas) e depois o mês', cc.some((p) => /player\/bia\/games\/archives$/.test(p.url)) && cc.some((p) => /player\/bia\/games\/2026\/12$/.test(p.url)) && cc.every((p) => p.accept === 'application/json'), cc.map((p) => p.url));
  const itens = await page.locator('#game-list .game').allInnerTexts();
  check('Chess.com: a lista mostra nomes, Elo e resultado, da partida mais nova para a mais velha', /^Bia \(1500\) × Ana \(1400\)/.test(itens[0]) && /^Ana \(1500\) × Bia \(1400\)/.test(itens[1]) && /1-0/.test(itens[1]) && /Abandono/.test(itens[1]), itens);
  await page.locator('#game-list .game').nth(0).click();
  await waitFor(() => S.mode === 'analise' && S.game.fonte === 'Chess.com' && S.plies.length === 10);
  check('Chess.com: carrega a partida (a de Bia como brancas), orientada para o usuário buscado', await page.evaluate(() => S.game.brancas.nome === 'Bia' && S.orientation === 'w'));
  await abrir(); await fonte('chesscom'); await page.fill('#user-name', 'naoexiste'); await page.click('#import-go');
  await waitFor(() => /não achou esse usuário/.test(document.getElementById('import-msg').textContent));
  check('Chess.com, usuário inexistente (404): mensagem clara', true);
  await page.click('#import-cancel');

  // voltar a jogar: nova partida sai do modo Análise
  await page.click('#btn-new'); await page.click('#newform button[type=submit]');
  await waitFor(() => S.mode === 'jogo' && S.game === null && S.plies.length === 0 && document.getElementById('summary').hidden);
  check('"Nova partida" sai do modo Análise: limpa a partida carregada e esconde o resumo', await page.evaluate(() => S.mode === 'jogo' && S.game === null && document.getElementById('summary').hidden));
  check('nenhum erro de página durante a parte 1', errors.filter((e) => !ignorarRede(e)).length === 0, errors);

  // ================= parte 2: o site (http), com o Stockfish =================
  const root = path.resolve(__dirname, '../../docs');
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm' };
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('não achei'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const site = await ctx.newPage();
  const errors2 = [];
  site.on('console', (m) => { if (m.type() === 'error') errors2.push(m.text()); });
  site.on('pageerror', (e) => errors2.push(e.message));
  await site.goto(`http://127.0.0.1:${server.address().port}/jogar.html`);
  await site.waitForFunction(() => S.sf === true, null, { timeout: 30000 });
  await site.click('#btn-import');
  await site.fill('#pgn-text', pgnDe('Ana', 'Bia', OPERA, '1-0'));
  await site.click('#import-go');
  await site.waitForFunction(() => S.mode === 'analise' && S.plies.length === 33, null, { timeout: 30000 });
  check('no site, partida importada é analisada pelo Stockfish por padrão (e o seletor mostra isso)', await site.evaluate(() => S.analyzer === 'stockfish' && document.getElementById('analysis-by').value === 'stockfish' && primaryAnalyzer() === 'stockfish'));
  await site.waitForFunction(() => S.plies.every((p) => p.label), null, { timeout: 120000 });
  const rot = await site.evaluate(() => S.plies.map((p) => p.label));
  check('os 33 lances são rotulados pelo Stockfish; o cache só tem notas do Stockfish', rot.length === 33 && await site.evaluate(() => [...cache.keys()].every((k) => k.startsWith('stockfish|'))), rot.slice(0, 5));
  check('o 1.e4 é Livro e o xeque-mate final (Rd8#) é rotulado como Melhor', rot[0] === 'livro' && rot[32] === 'melhor', [rot[0], rot[32]]);
  const mate1 = await site.evaluate(async () => { go(32); await updateEval(); return { texto: S.evalText, barra: S.evalWhite }; });
  check('na posição antes do 17.Rd8# o Stockfish vê mate em 1 para as brancas (barra cheia)', mate1.texto === 'M1' && mate1.barra > 0.99, mate1);
  if (shots) await site.screenshot({ path: path.join(shots, 'an-site.png') });
  // a pessoa escolheu o analisador: uma nova partida importada NÃO troca de volta sozinha
  await site.selectOption('#analysis-by', 'mapinguari');
  await site.click('#btn-import');
  await site.fill('#pgn-text', pgnDe('Ana', 'Bia', OUTRA, '1-0'));
  await site.click('#import-go');
  await site.waitForFunction(() => S.mode === 'analise' && S.plies.length === 10, null, { timeout: 30000 });
  check('quem já escolheu o analisador não é trocado para o Stockfish sozinho', await site.evaluate(() => S.analyzer === 'mapinguari' && S.analyzerChosen));
  check('nenhum erro de página durante a parte 2', errors2.length === 0, errors2);

  await browser.close(); server.close();
  console.log(`\n${total} verificações, ${failures} falha(s).`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.log('FALHOU:', e.message); process.exit(1); });
