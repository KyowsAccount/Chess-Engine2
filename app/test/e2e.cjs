// Teste ponta a ponta do app: abre o arquivo único por file:// num navegador de verdade e joga.
// Uso: node app/test/e2e.cjs [pasta-para-capturas]   (precisa do Playwright; sem ele, pula)
const path = require('node:path');
const fs = require('node:fs');
const { LEVELS, eloText } = require('../src/levels.js');
const { parsePgn, gameSetup } = require('../src/pgn.js');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright não encontrado: teste de tela pulado.'); process.exit(0); }

const shots = process.argv[2];
const url = 'file://' + path.resolve(__dirname, '../xadrez.html');
let failures = 0, total = 0;
const check = (name, ok, detail) => { total++; if (ok) console.log(`OK    ${name}`); else { failures++; console.log(`ERRO  ${name}${detail !== undefined ? ': ' + JSON.stringify(detail) : ''}`); } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
  const text = (sel) => page.locator(sel).innerText();
  const plies = () => page.evaluate(() => S.plies.map((p) => ({ san: p.san, label: p.label })));
  const waitFor = (fn, arg, ms = 25000) => page.waitForFunction(fn, arg, { timeout: ms });

  await page.goto(url);
  await waitFor(() => document.querySelectorAll('#board .sq').length === 64 && /Sua vez/.test(document.getElementById('status').textContent));
  check('abre por file:// e mostra 64 casas e "Sua vez"', true);
  check('workers criados (não caiu no modo sem worker)', await page.evaluate(() => !!rules.worker && !!analysis.worker));

  // 1) clicar: e2-e4, o motor responde, os rótulos chegam
  await page.click('[data-sq="e2"]');
  check('clicar numa peça mostra os destinos legais', (await page.locator('.sq.hint').count()) === 2);
  await page.click('[data-sq="e4"]');
  await waitFor(() => S.plies.length >= 2 && !S.thinking);
  await waitFor(() => S.plies.every((p) => p.label), null, 30000);
  let p = await plies();
  check('lance do jogador registrado em SAN', p[0].san === 'e4', p);
  check('1.e4 é Livro', p[0].label === 'livro', p);
  check('o motor respondeu com um lance legal', p.length === 2 && /^[a-hNBRQKO]/.test(p[1].san), p);
  await shot('02-jogo');

  // 1a) a pegada marca de onde veio o último lance; nas Preferências dá para trocar pelas casas pintadas
  const pegadas = () => page.evaluate(() => [...document.querySelectorAll('#board .pegada')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.parentElement.dataset.sq));
  const marcar = async (valor) => { await page.click('#btn-prefs'); await page.click(`#prefsform input[value="${valor}"] + .opt`); await page.click('#prefsform button.primary'); };
  const saiuDe = await page.evaluate(() => S.plies[S.plies.length - 1].uci.slice(0, 2));
  check('a pegada fica na casa de onde saiu o último lance', (await pegadas()).join() === saiuDe, await pegadas());
  await marcar('casas');
  check('"Casas pintadas" nas Preferências esconde a pegada e fica guardado', (await pegadas()).length === 0 && (await page.evaluate(() => localStorage.getItem('mapinguari-marca'))) === 'casas');
  await marcar('pegada');
  check('de volta à pegada', (await pegadas()).join() === saiuDe, await pegadas());

  // cor do tabuleiro, coordenadas, destinos e som: valem na hora e ficam guardados
  await page.click('#btn-prefs');
  for (const alvo of ['value="barro"', 'name="coords"', 'name="dicas"', 'name="som"']) await page.click(`#prefsform input[${alvo}] + .opt`);
  await page.click('#prefsform button.primary');
  const prefs = () => page.evaluate(() => { const b = document.getElementById('board'); return { tabuleiro: localStorage.getItem('mapinguari-tabuleiro'), coords: localStorage.getItem('mapinguari-coords'), dicas: localStorage.getItem('mapinguari-dicas'), som: localStorage.getItem('mapinguari-som'), coordVisivel: [...b.querySelectorAll('.co')].some((c) => getComputedStyle(c).display !== 'none') }; });
  const ligado = await prefs();
  check('Preferências: tabuleiro Barro, sem coordenadas, sem destinos e com som, tudo guardado', ligado.tabuleiro === 'barro' && ligado.coords === 'nao' && ligado.dicas === 'nao' && ligado.som === 'sim' && !ligado.coordVisivel, ligado);
  await page.click('#btn-prefs');
  for (const alvo of ['value="mata"', 'name="coords"', 'name="dicas"', 'name="som"']) await page.click(`#prefsform input[${alvo}] + .opt`);
  await page.click('#prefsform button.primary');
  const volta = await prefs();
  check('Preferências: de volta ao padrão, com as coordenadas à vista', volta.tabuleiro === 'mata' && volta.coords === 'sim' && volta.dicas === 'sim' && volta.som === 'nao' && volta.coordVisivel, volta);

  // 1b) revisão: o motivo do rótulo e os cinco botões
  const playLabel = () => page.evaluate(() => document.getElementById('nav-play').getAttribute('aria-label'));
  await page.click('#moves .mv[data-i="1"]');
  check('o motivo do lance visto aparece (1.e4 é abertura conhecida)', /abertura conhecido/i.test(await text('#why')), await text('#why'));
  await page.click('#nav-first');
  check('primeiro lance: posição inicial, e voltar fica desligado', await page.evaluate(() => S.view === 0 && $('nav-first').disabled && $('nav-prev').disabled && !$('nav-next').disabled));
  await page.click('#nav-next');
  check('avançar um lance', await page.evaluate(() => S.view === 1));
  await page.click('#nav-next'); await page.click('#nav-prev');
  check('voltar um lance', await page.evaluate(() => S.view === 1));
  await page.click('#nav-last');
  check('último lance: volta à partida, e avançar fica desligado', await page.evaluate(() => S.view === S.plies.length && $('nav-next').disabled && $('nav-last').disabled));
  await page.click('#nav-play');
  check('reproduzir recomeça do início e o botão vira "Pausar"', (await page.evaluate(() => S.view)) === 0 && (await playLabel()) === 'Pausar');
  await waitFor(() => S.view === S.plies.length && document.getElementById('nav-play').getAttribute('aria-label') === 'Reproduzir partida');
  check('a reprodução para sozinha no último lance', true);
  await page.click('#nav-play'); await page.click('#nav-play');
  check('pausar no meio: o botão volta a "Reproduzir partida" e a partida fica onde estava', (await playLabel()) === 'Reproduzir partida' && (await page.evaluate(() => S.view)) < 2);
  await page.click('#nav-play'); await page.click('#nav-last');
  check('navegar à mão durante a reprodução a interrompe', (await playLabel()) === 'Reproduzir partida');

  // 1d) setas e marcas do botão direito (não podem atrapalhar o jogo)
  const centroDe = async (s) => { const b = await page.locator(`[data-sq="${s}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const direito = async (de, para) => {
    const [x1, y1] = await centroDe(de), [x2, y2] = await centroDe(para);
    await page.mouse.move(x1, y1); await page.mouse.down({ button: 'right' });
    if (de !== para) await page.mouse.move(x2, y2, { steps: 6 });
    await page.mouse.up({ button: 'right' });
  };
  const nSetas = () => page.locator('#arrows .arrow').count(), nMarcas = () => page.locator('#marks .mark').count();
  const ponta = async () => (await page.locator('#arrows .arrow polygon').first().getAttribute('points')).split(' ')[0].split(',').map(Number);
  check('a camada de setas existe, sobre o tabuleiro, e não captura cliques', await page.evaluate(() => { const a = document.getElementById('arrows'); return !!a && getComputedStyle(a).pointerEvents === 'none' && a.viewBox.baseVal.width === 8; }));
  const nAntes = await page.evaluate(() => S.plies.length);
  await direito('a1', 'a8');
  check('botão direito, arrastando de uma casa a outra, desenha uma seta amarela', (await nSetas()) === 1 && /f0a020/.test(await page.locator('#arrows .arrow').first().getAttribute('style')));
  const tip = await ponta();
  check('a ponta da seta fica no centro da casa de destino (a8 com as brancas embaixo)', Math.abs(tip[0] - 0.5) < 1e-6 && Math.abs(tip[1] - 0.5) < 1e-6, tip);
  await page.click('#btn-flip');
  const tipFlip = await ponta();
  check('virar o tabuleiro vira a seta junto (a8 passa para o canto de baixo à direita)', Math.abs(tipFlip[0] - 7.5) < 1e-6 && Math.abs(tipFlip[1] - 7.5) < 1e-6, tipFlip);
  await page.click('#btn-flip');
  await direito('a1', 'a8');
  check('repetir a mesma seta apaga', (await nSetas()) === 0);
  await direito('d5', 'd5');
  check('botão direito numa casa a marca em vermelho', (await nMarcas()) === 1);
  await direito('d5', 'd5');
  check('e de novo desmarca', (await nMarcas()) === 0);
  await direito('e4', 'e5');
  check('botão direito numa peça sua não seleciona nem joga nada', await page.evaluate((n) => S.plies.length === n && S.selected === null && !document.querySelector('.sq.sel') && !document.querySelector('.piece.dragging'), nAntes));
  await direito('h1', 'h5'); await direito('c4', 'c4');
  check('várias setas e marcas ao mesmo tempo', (await nSetas()) === 2 && (await nMarcas()) === 1);
  await page.click('[data-sq="a3"]');
  check('clique esquerdo no tabuleiro limpa setas e marcas', (await nSetas()) === 0 && (await nMarcas()) === 0);
  check('o menu do botão direito não abre sobre o tabuleiro', await page.evaluate(() => { const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('#board .sq').dispatchEvent(ev); return ev.defaultPrevented; }));
  await direito('h1', 'h5');
  await page.click('#nav-prev');
  check('navegar pelos lances limpa as setas desenhadas (as do melhor lance seguem o lance revisto)', (await page.locator('#arrows .arrow[style*="f0a020"]').count()) === 0);
  await page.click('#nav-last');
  check('numa partida em andamento, sem seta do melhor lance (só aparecem na revisão)', (await nSetas()) === 0);

  // 2) desfazer volta ao começo
  await page.click('#btn-undo');
  // S.plies esvazia na hora, mas o tabuleiro só é redesenhado depois da resposta do worker; o botão Desfazer
  // é desabilitado em renderStatus, que roda depois de renderBoard. Esperar só por S.plies deixava a medição
  // das casas correr contra o redesenho (boundingBox null, intermitente).
  await waitFor(() => S.plies.length === 0 && document.getElementById('btn-undo').disabled);
  check('desfazer volta à posição inicial com a vez do jogador', await page.evaluate(() => S.view === 0 && turnOf(curFen()) === 'w'));

  // 3) arrastar d2-d4 com o mouse
  const a = await page.locator('[data-sq="d2"]').boundingBox(), b = await page.locator('[data-sq="d4"]').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  await waitFor(() => S.plies.length >= 1);
  p = await plies();
  check('arrastar d2 até d4 joga 1.d4', p[0].san === 'd4', p);
  await waitFor(() => S.plies.length >= 2 && !S.thinking);

  // 4) lance ilegal por clique é ignorado
  await page.click('[data-sq="a1"]'); await page.click('[data-sq="a5"]');
  check('lance ilegal não muda a partida', (await plies()).length === 2);

  // 5) revisar: clicar no lance 1 mostra a posição e bloqueia jogar
  await page.click('.mv[data-i="1"]');
  check('revisão mostra "Revendo" e não deixa jogar', /Revendo/.test(await text('#status')) && (await page.evaluate(() => !humansTurn())));
  await page.click('#btn-live');
  check('voltar à partida', await page.evaluate(() => live()));

  // 6) virar o tabuleiro
  const firstBefore = await page.locator('#board .sq').first().getAttribute('data-sq');
  await page.click('#btn-flip');
  const firstAfter = await page.locator('#board .sq').first().getAttribute('data-sq');
  check('virar tabuleiro inverte a orientação', firstBefore === 'a8' && firstAfter === 'h1', [firstBefore, firstAfter]);
  await page.click('#btn-flip');

  // 7) mate do tolo injetado: fim de partida, resumo e rótulo Capivarada no g4
  await page.evaluate(async () => {
    await newGame('w', 'medio');
    for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) await applyMove(m);
  });
  await waitFor(() => S.over && S.plies.every((p) => p.label), null, 40000);
  p = await plies();
  check('fim de partida: xeque-mate, o motor venceu', /Xeque-mate\. O motor venceu/.test(await text('#status')));
  check('g4 (mate do tolo) é Capivarada', p[2].label === 'capivarada', p);
  check('resumo da partida aparece', await page.locator('#summary').isVisible());
  // fim de partida: faixa, rei tombado e selo de xeque-mate
  const band = await text('#endband');
  check('faixa de xeque-mate diz quem venceu', /Xeque-mate/.test(band) && /As pretas venceram/.test(band), band);
  check('o rei mated tomba e leva o selo de xeque-mate', await page.evaluate(() => !!document.querySelector('.piece.mated') && !!document.querySelector('.badge-end')));
  check('o nome do motor é Mapinguari (título e cabeçalho)', await page.evaluate(() => document.title.includes('Mapinguari') && document.querySelector('h1').textContent === 'Mapinguari'));
  check('nenhum id duplicado na página', await page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return ids.length === new Set(ids).size; }));
  await page.click('#moves .mv[data-i="3"]');
  const whyG4 = await text('#why');
  check('motivo da capivarada (g4): joga fora a partida e cita o mate', /Joga fora a partida/.test(whyG4) && /mate em 1/.test(whyG4), whyG4);
  await page.click('#moves .mv[data-i="4"]');
  check('motivo do xeque-mate (Qh4#): "Dá xeque-mate."', /Dá xeque-mate\./.test(await text('#why')), await text('#why'));
  // 7b) setas do melhor lance na revisão: verde no que o motor preferia, azul no lance jogado (só se for outro)
  const centroSq = (s) => ['abcdefgh'.indexOf(s[0]) + 0.5, 8 - Number(s[1]) + 0.5];
  const pontas = () => page.evaluate(() => [...document.querySelectorAll('#arrows .arrow')].map((a) => ({ estilo: a.getAttribute('style'), ponta: a.querySelector('polygon').getAttribute('points').split(' ')[0].split(',').map(Number) })));
  const perto = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  await page.click('#moves .mv[data-i="3"]');
  const best3 = await page.evaluate(() => S.plies[2].best), seg = await pontas();
  check('g4 (capivarada): seta verde no melhor lance do motor e seta azul no g4 jogado',
    seg.length === 2 && /1f9d55/.test(seg[0].estilo) && perto(seg[0].ponta, centroSq(best3.slice(2, 4))) && /2f7de1/.test(seg[1].estilo) && perto(seg[1].ponta, centroSq('g4')) && best3 !== 'g2g4', { seg, best3 });
  check('o painel explica as cores das setas', /seta verde = o melhor lance do motor; seta azul = o lance jogado/.test(await text('#why')), await text('#why'));
  await page.click('#moves .mv[data-i="4"]');
  const seg4 = await pontas(), best4 = await page.evaluate(() => S.plies[3].best);
  check('Qh4# é o melhor lance: só a seta verde, no próprio lance jogado', best4 === 'd8h4' && seg4.length === 1 && /1f9d55/.test(seg4[0].estilo) && perto(seg4[0].ponta, centroSq('h4')), { seg4, best4 });
  await page.uncheck('#show-best');
  check('desligar "Setas do melhor lance" tira as setas', (await nSetas()) === 0);
  await page.check('#show-best');
  check('e ligar de novo as traz de volta', (await nSetas()) === 1);
  await direito('a1', 'a2');
  check('na revisão (partida acabada) dá para desenhar por cima das setas do motor', (await nSetas()) === 2);
  await page.click('#nav-first'); await page.click('#nav-play');
  await page.evaluate(async () => { await newGame('w', 'medio'); });
  check('nova partida interrompe a reprodução', (await playLabel()) === 'Reproduzir partida');
  await direito('a1', 'a2');
  await page.evaluate(async () => { await newGame('w', 'medio'); });
  check('começar outra partida limpa as setas desenhadas', (await nSetas()) === 0 && (await nMarcas()) === 0);
  check('nova partida esconde a faixa de fim', await page.evaluate(() => document.getElementById('endband').hidden));

  // empate por afogamento: os dois reis se inclinam e a faixa diz o motivo
  await page.evaluate(async () => {
    const fen = '7k/8/6K1/8/8/8/5Q2/8 w - - 0 1';
    S.gid++; S.fens = [fen]; S.plies = []; S.view = 0; S.over = null; S.human = 'w'; S.thinking = false;
    setLegal((await rules.legal(fen)).moves); render(); await applyMove('f2f7');
  });
  const drawBand = await text('#endband');
  check('faixa de empate diz o motivo (afogamento)', /Empate/.test(drawBand) && /por afogamento/.test(drawBand), drawBand);
  check('no empate os dois reis se inclinam e levam o selo "="', await page.evaluate(() => document.querySelectorAll('.piece.tilt').length === 2 && document.querySelectorAll('.badge-end').length === 2));
  await page.click('#nav-first');
  check('ao rever a partida a faixa some', await page.evaluate(() => document.getElementById('endband').hidden));
  await shot('03-fim');

  // 8) promoção: posição montada, o seletor aparece e a dama é escolhida
  await page.evaluate(async () => {
    S.gid++; S.fens = ['8/P6k/8/8/8/8/8/K7 w - - 0 1']; S.plies = []; S.view = 0; S.over = null; S.human = 'w';
    setLegal((await rules.legal(S.fens[0])).moves); render();
  });
  await page.click('[data-sq="a7"]'); await page.click('[data-sq="a8"]');
  check('promoção abre o seletor', await page.locator('#promo').isVisible());
  await shot('04-promocao');
  await page.click('#promo button[data-uci="a7a8q"]');
  await waitFor(() => S.plies.length >= 1);
  check('promoção a dama: a7a8=Q', (await plies())[0].san.startsWith('a8=Q'), await plies());

  // 9) nova partida pelo diálogo, como pretas
  await page.click('#btn-new');
  await page.locator('input[name=color][value=b]').check({ force: true });
  await page.locator('input[name=level][value=casual]').check({ force: true });
  // A grade mostra o Elo resumido de cada nível; a ficha, o texto completo do nível marcado (com as ressalvas).
  const niveisTxt = await text('#levels');
  const mapi = Object.entries(LEVELS).filter(([, l]) => l.motor !== 'stockfish');
  check('a grade mostra cada nível do Mapinguari com o Elo resumido', mapi.length >= 10 && mapi.every(([, l]) => niveisTxt.includes(`${l.nome}\n${l.elo.valor}`)), niveisTxt);
  const semElo = [];
  for (const [id, l] of mapi) {
    await page.locator(`input[name=level][value=${id}] + .opt`).click();
    const ficha = await text('#ficha');
    if (!ficha.includes(eloText(l))) semElo.push([id, eloText(l), ficha]);
  }
  check('a ficha do nível marcado mostra o Elo completo, com as ressalvas', semElo.length === 0, semElo);
  const aba = (v) => page.locator(`input[name=grupo][value=${v}] + .opt`).click();
  await aba('stockfish');
  check('abrindo por file:// não há Stockfish: a aba avisa "abra o site", sem níveis e com Jogar travado', await page.evaluate(() => { const g = document.querySelector('#levels [data-grupo=stockfish]'); return !S.sf && /abra o site/.test(g.innerText) && !g.querySelector('input') && document.querySelector('#newform [type=submit]').disabled && document.getElementById('analysis-row').hidden; }));
  await aba('mapinguari');
  check('voltar à aba Mapinguari mantém o último nível marcado e libera Jogar', await page.evaluate(() => new FormData(document.getElementById('newform')).get('level') === 'maximo' && !document.querySelector('#newform [type=submit]').disabled));
  await page.locator('input[name=level][value=casual] + .opt').click();
  await shot('05-dialogo');
  await page.click('#newform button[type=submit]');
  await waitFor(() => S.human === 'b' && S.plies.length >= 1 && !S.thinking, null, 20000);
  check('a linha de nível mostra o Elo do nível jogado', (await text('#levelline')).includes(`nível Casual · ${eloText(LEVELS.casual)}`), await text('#levelline'));
  check('nova partida como pretas: o motor abre e o tabuleiro vira', await page.evaluate(() => S.orientation === 'b' && turnOf(curFen()) === 'b'));
  await shot('06-pretas');

  // 9b) nível personalizado: "só os piores lances" joga o lance de MENOR nota da busca
  await page.click('#btn-new');
  await page.locator('input[name=color][value=w]').check({ force: true });
  await page.locator('input[name=grupo][value=livre] + .opt').click();
  check('a aba Livre marca o personalizado e mostra o estilo e a profundidade', await page.evaluate(() => !document.getElementById('custom-box').hidden && new FormData(document.getElementById('newform')).get('level') === 'custom'));
  await page.selectOption('#custom-style', 'pior');
  check('estilo "pior" limita a profundidade a 5', await page.evaluate(() => document.getElementById('custom-depth').max === '5'));
  await page.selectOption('#custom-style', 'aleatorio');
  check('estilo "aleatório" esconde a profundidade', await page.evaluate(() => document.getElementById('custom-depth-row').hidden));
  await page.selectOption('#custom-style', 'pior');
  await page.evaluate(() => { const d = document.getElementById('custom-depth'); d.value = 3; d.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#newform button[type=submit]');
  await waitFor(() => S.level === 'custom' && S.human === 'w' && !S.thinking && S.plies.length === 0);
  await page.click('[data-sq="e2"]'); await page.click('[data-sq="e4"]');
  await waitFor(() => S.plies.length >= 2 && !S.thinking, null, 30000);
  const pior = await page.evaluate(async () => {
    const fen = S.plies[0].fenAfter, n = (await rules.legal(fen)).moves.length;
    const lines = await analysis.analyze(fen, 3, 0, n, 0);
    return { jogado: S.plies[1].uci, ultimo: lines[lines.length - 1].pv[0], legais: n, linhas: lines.length };
  });
  check('"só os piores lances": o motor jogou o lance de menor nota da busca', pior.jogado === pior.ultimo && pior.linhas === pior.legais, pior);

  // 9c) motor contra motor: avança sozinho, pausa, rotula, retoma e termina
  await page.click('#btn-new');
  await page.locator('input[name=mode][value=motores]').check({ force: true });
  await page.selectOption('#eve-w', 'p:aleatorio'); await page.selectOption('#eve-b', 'p:aleatorio');
  check('motor contra motor troca as opções do diálogo', await page.evaluate(() => document.getElementById('mode-jogo').hidden && !document.getElementById('mode-motores').hidden));
  await page.evaluate(() => { document.getElementById('speed').value = '300'; });
  await page.click('#newform button[type=submit]');
  await waitFor(() => S.mode === 'motores' && S.plies.length >= 4, null, 30000);
  check('motor contra motor: ninguém é "você" e o tabuleiro não aceita lance de mão', await page.evaluate(() => S.human === null && !humansTurn()));
  check('motor contra motor: aparecem Pausar e a velocidade; desfazer fica desligado',
    await page.evaluate(() => !document.getElementById('btn-pause').hidden && !document.getElementById('speed-row').hidden && document.getElementById('btn-undo').disabled && document.getElementById('btn-pause').textContent === 'Pausar'));
  await page.click('#btn-pause');
  await waitFor(() => !S.thinking);
  const parados = await page.evaluate(() => S.plies.length);
  await page.waitForTimeout(1200);
  check('pausar para a partida', (await page.evaluate(() => S.plies.length)) === parados && /em pausa/.test(await text('#levelline')) && /pausa/.test(await text('#status')), parados);
  await waitFor(() => S.plies.every((x) => x.label), null, 60000);
  check('os rótulos dos lances dos dois motores chegam (com a partida pausada)', true);
  await page.click('#btn-pause');
  await waitFor((n) => S.plies.length > n, parados, 15000);
  check('continuar retoma a partida', true);
  await page.click('#nav-first');
  check('rever um lance antigo pausa a partida', await page.evaluate(() => S.paused === true && S.view === 0));
  await waitFor(() => !S.thinking);
  const apos = await page.evaluate(() => S.plies.length);
  await page.waitForTimeout(1200);
  check('revendo, a partida não anda e a vista não é arrastada para o fim', (await page.evaluate(() => S.plies.length)) === apos && (await page.evaluate(() => S.view)) === 0);
  await page.evaluate(async () => {   // um final rápido: Ta8# com o nível Intermediário
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
    S.gid++; S.mode = 'motores'; S.human = null; S.paused = false; S.thinking = false; S.engines = { w: LEVELS.medio, b: LEVELS.medio };
    S.speed = 300; S.fens = [fen]; S.plies = []; S.view = 0; S.over = null; S.orientation = 'w';
    setLegal((await rules.legal(fen)).moves); render(); engineTurn();
  });
  await waitFor(() => S.over, null, 30000);
  check('motor contra motor termina: "As brancas venceram" e o botão de pausa some',
    /Xeque-mate\. As brancas venceram/.test(await text('#status')) && (await page.evaluate(() => document.getElementById('btn-pause').hidden)), await text('#status'));
  // 9d) exportar o PGN do motor contra motor que terminou (ele partiu de uma posição montada: sai com SetUp e FEN)
  const baixarPgn = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#btn-pgn')]);
    return { nome: d.suggestedFilename(), texto: fs.readFileSync(await d.path(), 'utf8') };
  };
  const sansDaTela = async () => (await plies()).map((x) => x.san).join(' ');
  const pe = await baixarPgn(), ge = parsePgn(pe.texto)[0];
  check('PGN do motor contra motor: resultado 1-0, evento, os dois motores e a posição inicial montada',
    ge.tags.Result === '1-0' && ge.result === '1-0' && ge.tags.Event === 'Motor contra motor' && /^Mapinguari /.test(ge.tags.White) && /^Mapinguari /.test(ge.tags.Black)
    && ge.tags.SetUp === '1' && gameSetup(ge).fen === '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', ge.tags);
  check('PGN do motor contra motor: os lances são os da tela, na ordem', ge.sans.join(' ') === (await sansDaTela()) && ge.sans.length >= 1, [ge.sans, await sansDaTela()]);

  // regressão: depois do motor contra motor o nível fica nulo, e o diálogo abria sem nada marcado (Jogar dava erro de página)
  await page.click('#btn-new');
  check('depois do motor contra motor, o diálogo abre com um nível já marcado', await page.evaluate(() => !!document.querySelector('input[name=level]:checked')));
  await page.locator('input[name=mode][value=jogo]').check({ force: true });
  await page.click('#newform button[type=submit]');
  await waitFor(() => S.mode === 'jogo' && !!S.level && S.plies.length === 0 && !S.thinking, null, 20000);
  check('e clicar em Jogar começa uma partida normal, contra o último nível usado', await page.evaluate(() => S.mode === 'jogo' && (!!LEVELS[S.level] || S.level === 'custom') && S.level === S.lastLevel && S.human !== null));
  await page.evaluate(async () => { await newGame('b', 'casual'); });
  await waitFor(() => S.human === 'b' && S.plies.length >= 1 && !S.thinking, null, 20000);

  // 9e) exportar uma partida em andamento (você de pretas): baixar, copiar, copiar sem a API de área de transferência, colar em Analisar
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  check('com lances jogados, aparecem Baixar PGN e Copiar PGN', await page.evaluate(() => !document.getElementById('btn-pgn').hidden && !document.getElementById('btn-pgn-copy').hidden));
  const pj = await baixarPgn(), gj = parsePgn(pj.texto)[0], sansJ = await sansDaTela();
  check('o arquivo baixado se chama partida-AAAAMMDD-HHMM.pgn', /^partida-\d{8}-\d{4}\.pgn$/.test(pj.nome), pj.nome);
  check('PGN da partida contra o motor: você de pretas, o motor de brancas, resultado "*" (em andamento), sem FEN',
    gj.tags.Black === 'Você' && /^Mapinguari /.test(gj.tags.White) && gj.tags.Result === '*' && gj.result === '*' && /^\d{4}\.\d{2}\.\d{2}$/.test(gj.tags.Date) && !gj.tags.FEN && gj.tags.Site === 'Mapinguari', gj.tags);
  check('PGN da partida contra o motor: os lances são os da tela', gj.sans.join(' ') === sansJ && gj.sans.length >= 1, [gj.sans, sansJ]);
  const semData = (t) => t.replace(/\r\n/g, '\n').replace(/^\[Date .*\]\n/m, '');  // o Windows copia com \r\n
  await page.evaluate(() => navigator.clipboard.writeText('sentinela'));
  await page.click('#btn-pgn-copy');
  await waitFor(() => /PGN copiado/.test(document.getElementById('pgn-msg').textContent));
  check('Copiar PGN: o texto copiado é o mesmo PGN do arquivo', semData(await page.evaluate(() => navigator.clipboard.readText())) === semData(pj.texto));
  await page.evaluate(() => navigator.clipboard.writeText('sentinela 2'));
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('sem permissão')); document.getElementById('pgn-msg').textContent = ''; });
  await page.click('#btn-pgn-copy');
  await waitFor(() => /PGN copiado|Não deu para copiar/.test(document.getElementById('pgn-msg').textContent));
  check('com a API de área de transferência recusada, o jeito antigo copia o mesmo PGN', /PGN copiado/.test(await text('#pgn-msg')) && semData(await page.evaluate(() => navigator.clipboard.readText())) === semData(pj.texto), [await text('#pgn-msg'), await page.evaluate(() => navigator.clipboard.readText())]);
  await page.click('#btn-import'); await waitFor(() => document.getElementById('dlg-import').open);
  await page.fill('#pgn-text', pj.texto);
  await page.click('#import-go');
  await waitFor((n) => S.mode === 'analise' && S.plies.length === n, gj.sans.length);
  check('colar o PGN exportado em Analisar partida carrega os mesmos lances', (await sansDaTela()) === sansJ, [await sansDaTela(), sansJ]);
  check('em modo análise os botões de PGN somem (a partida já veio de um PGN)', await page.evaluate(() => document.getElementById('btn-pgn').hidden && document.getElementById('btn-pgn-copy').hidden));

  // 10) celular
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('07-celular');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('celular: sem rolagem horizontal', !overflow);

  check('nenhum erro no console durante todo o teste', errors.length === 0, errors);

  // 11) Worker quebrado (falha ao carregar, como pode ocorrer por file:// em outros navegadores): o app cai para o modo sem worker
  const broken = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await broken.addInitScript(() => {
    window.Worker = class { constructor() { setTimeout(() => this.onerror && this.onerror({ message: 'worker bloqueado' }), 10); } postMessage() {} terminate() {} };
  });
  const p2 = await broken.newPage();
  const errors2 = [];
  p2.on('pageerror', (e) => errors2.push(e.message));
  await p2.goto(url);
  await p2.waitForFunction(() => document.querySelectorAll('#board .sq').length === 64 && /Sua vez/.test(document.getElementById('status').textContent), null, { timeout: 30000 });
  check('Worker quebrado: o app abre mesmo assim (modo sem worker)', await p2.evaluate(() => !rules.worker && !analysis.worker));
  await p2.click('[data-sq="e2"]'); await p2.click('[data-sq="e4"]');
  await p2.waitForFunction(() => S.plies.length >= 2 && !S.thinking, null, { timeout: 40000 });
  check('Worker quebrado: o motor ainda responde ao lance', (await p2.evaluate(() => S.plies.length)) >= 2);
  check('Worker quebrado: sem erro de página', errors2.length === 0, errors2);
  await broken.close();

  // 12) celular: um lance novo não pode rolar a página (só a lista de lances rola); o lance atual continua à vista nela
  for (const viewport of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) {
    const mob = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const p3 = await mob.newPage();
    await p3.goto(url);
    await p3.waitForFunction(() => /Sua vez/.test(document.getElementById('status').textContent), null, { timeout: 30000 });
    await p3.evaluate(() => window.scrollTo(0, document.querySelector('.board-wrap').getBoundingClientRect().top + window.scrollY - 40));
    const antes = await p3.evaluate(() => window.scrollY);
    await p3.tap('[data-sq="e2"]'); await p3.tap('[data-sq="e4"]');
    await p3.waitForFunction(() => S.plies.length >= 2 && !S.thinking && S.plies.every((p) => p.label), null, { timeout: 40000 });
    const depois = await p3.evaluate(() => window.scrollY);
    check(`celular ${viewport.width}x${viewport.height}: um lance não rola a página`, Math.abs(depois - antes) <= 2, [antes, depois]);
    check(`celular ${viewport.width}x${viewport.height}: o lance atual fica visível na lista`, await p3.evaluate(() => {
      const list = document.getElementById('moves').getBoundingClientRect(), on = document.querySelector('#moves .on').getBoundingClientRect();
      return on.top >= list.top - 1 && on.bottom <= list.bottom + 1;
    }));
    await mob.close();
  }
  await browser.close();
  console.log(`\n${total} verificações, ${failures} falha(s).`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.log('FALHOU:', e.message); process.exit(1); });
