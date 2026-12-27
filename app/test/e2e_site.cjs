// Teste de tela do que a Fase 6 acrescentou: tema, teclado, modo de explorar, painel das partidas do Lichess, linha do
// motor, quebra-cabeça da página inicial e gráficos de força.
// Uso: node app/test/e2e_site.cjs   (precisa do Playwright; sem ele, pula)
const path = require('node:path');
const fs = require('node:fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright não encontrado: teste de tela pulado.'); process.exit(0); }

const file = (p) => 'file://' + path.resolve(__dirname, '../..', p);
let failures = 0, total = 0;
const check = (name, ok, detail) => { total++; if (ok) console.log(`OK    ${name}`); else { failures++; console.log(`ERRO  ${name}${detail !== undefined ? ': ' + JSON.stringify(detail) : ''}`); } };

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 }, colorScheme: 'light' })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const waitFor = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 30000 });
  const focused = () => page.evaluate(() => document.activeElement.dataset.sq || document.activeElement.id);

  // ---------- app ----------
  await page.goto(file('app/xadrez.html'));
  await waitFor(() => /Sua vez/.test(document.getElementById('status').textContent));

  const theme = () => page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body.parentElement).backgroundColor]);
  const before = await theme();
  await page.click('#btn-tema');
  const after = await theme();
  check('o botão de tema troca as cores', after[0] === 'escuro' && before[1] !== after[1], [before, after]);
  await page.reload();
  await waitFor(() => /Sua vez/.test(document.getElementById('status').textContent));
  check('o tema escolhido continua depois de recarregar', (await theme())[0] === 'escuro');

  check('só uma casa do tabuleiro entra na ordem do Tab', (await page.locator('#board .sq[tabindex="0"]').count()) === 1);
  await page.locator('#board [data-sq="e2"]').focus();
  await page.keyboard.press('Enter');
  check('Enter escolhe o peão e mostra os destinos', (await page.locator('#board .sq.hint').count()) === 2);
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  check('as setas andam pelas casas', (await focused()) === 'e4', await focused());
  await page.keyboard.press('Enter');
  await waitFor(() => S.plies.length >= 2 && !S.thinking);
  check('Enter joga o lance', await page.evaluate(() => S.plies[0].san === 'e4'));
  check('o foco continua no tabuleiro depois do lance', (await focused()) === 'e4', await focused());
  check('o lance é anunciado para leitores de tela', /Pretas:/.test(await page.locator('#announce').textContent()));
  check('a seta do teclado no tabuleiro não volta a partida', await page.evaluate(() => S.view === S.plies.length));
  check('partida contra o motor: sem linha do motor e sem painel das partidas',
    (await page.locator('#pv').textContent()) === '' && (await page.locator('#gente').isHidden()));

  // modo de explorar: os dois lados são da pessoa, com as partidas do Lichess e a linha do motor
  await page.click('#btn-new');
  await page.locator('input[name="mode"][value="livre"] + .opt').click();
  await page.locator('#newform button[type="submit"], #newform .primary').first().click();
  await waitFor(() => S.mode === 'livre' && S.plies.length === 0 && S.legalList.length === 20);
  const move = async (from, to) => { const n = await page.evaluate(() => S.plies.length); await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); await waitFor((k) => S.plies.length === k + 1, n); };
  await move('e2', 'e4'); await move('e7', 'e5');
  check('no modo de explorar ninguém responde sozinho', await page.evaluate(() => S.plies.length === 2 && !S.thinking));
  await waitFor(() => /Linha do motor/.test(document.getElementById('pv').textContent));
  check('a linha do motor aparece ao explorar', true);
  const rows = await page.locator('#gente tbody tr').count();
  check('o painel mostra os lances jogados no Lichess', (await page.locator('#gente').isVisible()) && rows >= 3, rows);
  const n1 = await page.locator('#gente-corpo').innerText();
  await page.click('#faixas [data-faixa="3"]');
  check('trocar a faixa de rating muda os números, e o foco fica no botão',
    (await page.locator('#gente-corpo').innerText()) !== n1 && await page.evaluate(() => document.activeElement.dataset.faixa === '3'));
  await page.locator('#gente button[data-uci]').first().click();
  await waitFor(() => S.plies.length === 3);
  check('clicar num lance do painel joga o lance', true);
  await page.click('#btn-undo');
  await waitFor(() => S.plies.length === 2);
  check('desfazer volta um lance só', true);
  await page.click('#nav-prev');
  check('no modo de explorar, rever um lance antigo avisa e oferece voltar',
    /Revendo/.test(await page.locator('#status').textContent()) && await page.locator('#btn-live').isVisible());
  await page.click('#btn-live');
  check('no modo de explorar o PGN sai com Brancas e Pretas', await page.evaluate(() => /\[White "Brancas"\][\s\S]*\[Black "Pretas"\]/.test(currentPgn())));
  check('no arquivo local os links do site ficam escondidos', await page.locator('#site-nav').isHidden());

  await page.click('#btn-new');
  await page.locator('input[name="mode"][value="livre"] + .opt').click();
  await page.locator('#newform .primary').click();
  await waitFor(() => S.mode === 'livre' && S.plies.length === 0 && S.legalList.length === 20);
  for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) await move(from, to);
  const heads = await page.locator('#summary h2').allTextContents();
  check('o resumo do modo de explorar fala em brancas e pretas', heads.join() === 'Brancas,Pretas', heads);

  // uma armadilha, carregada direto na posição
  const trap = await page.evaluate(() => {
    const key = Object.keys(ARMADILHAS)[0];
    return key ? { key, fen: `${key} - 0 1`, t: ARMADILHAS[key][0] } : null;
  });
  check('há pelo menos uma armadilha nos dados', !!trap);
  check('toda armadilha está no painel da sua posição', await page.evaluate(() => Object.entries(ARMADILHAS)
    .every(([key, traps]) => traps.every((t) => (GENTE[key] || []).some((m) => m[0] === t.u)))));
  if (trap) {
    await page.evaluate((fen) => loadGame({ fen, sans: [], fonte: 'teste', resultado: '*', brancas: { nome: 'a' }, pretas: { nome: 'b' } }), trap.fen);
    await page.evaluate(() => { for (let i = 0; i < 4; i++) { if (document.querySelector('#gente .armadilha')) break; document.querySelectorAll('#faixas button')[i].click(); } });
    await waitFor(() => !!document.querySelector('#gente .armadilha'));
    check('a armadilha mostra o castigo', (await page.locator('#gente .armadilha').first().innerText()).includes('castigo'));
  }

  // o motor vê os lances já jogados (pelo mesmo caminho do jogo, no Web Worker): aqui Tb2 repete a posição e vale empate
  const tb2 = await page.evaluate(async () => {
    const linhas = await analysis.analyze('7k/8/8/8/8/8/R7/K7 w - - 4 3', 4, 0, 32, 1, { fen: '7k/8/8/8/8/8/R7/K7 w - - 0 1', moves: ['a2b2', 'h8g8', 'b2a2', 'g8h8'] });
    return linhas.find((l) => l.pv[0] === 'a2b2').score.value;
  });
  check('com o histórico da partida, o lance que repete a posição vale 0', tb2 === 0, tb2);

  // partida longa: nada estoura para o lado, a serra fica na largura do tabuleiro e a avaliação não some atrás do nome
  await page.evaluate(async () => {
    await loadGame({ sans: [], fonte: 'teste', resultado: '*', brancas: { nome: 'Nome de Jogador Muito Muito Comprido da Silva Sauro', elo: 2800 }, pretas: { nome: 'Outro_Nome_De_Usuario_Sem_Espaco_Muito_Comprido', elo: 2750 } });
    newGame('w', null, { mode: 'livre' });
  });
  await waitFor(() => S.mode === 'livre' && S.legalList.length === 20);
  await page.evaluate(async () => { let s = 11; for (let i = 0; i < 300 && !S.over; i++) { s = (s * 48271) % 2147483647; await applyMove(S.legalList[s % S.legalList.length]); } });
  await page.evaluate(() => { S.mode = 'analise'; S.game = { fonte: 'teste', resultado: '*', brancas: { nome: 'Nome de Jogador Muito Muito Comprido da Silva Sauro' }, pretas: { nome: 'Outro_Nome_De_Usuario_Sem_Espaco_Muito_Comprido' } }; });
  for (const [width, height] of [[375, 812], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    const m = await page.evaluate(() => {
      render(); setEval(0.6, 'Stockfish +12.3 · Mapinguari +11.8');
      const r = (s) => document.querySelector(s).getBoundingClientRect(), ev = document.querySelector('#who-top .ev');
      return { lances: S.plies.length, sobra: document.documentElement.scrollWidth - innerWidth, tabuleiro: r('#board').width, serra: r('#serra').width, quem: r('#who-top').width,
        ev: ev.getBoundingClientRect().right - r('#board').right, evCortado: ev.scrollWidth > ev.clientWidth + 1 };
    });
    check(`partida de ${m.lances} lances em ${width} px: sem rolagem lateral, serra e nomes na largura do tabuleiro, avaliação inteira`,
      m.lances >= 100 && m.sobra <= 0 && Math.abs(m.serra - m.tabuleiro) < 2 && Math.abs(m.quem - m.tabuleiro) < 2 && m.ev <= 1 && !m.evCortado, m);
  }
  await page.setViewportSize({ width: 1360, height: 900 });

  // ---------- página inicial ----------
  const core = require('./helpers.cjs').loadCore();
  const herois = new Function(`${fs.readFileSync(path.resolve(__dirname, '../../docs/herois.js'), 'utf8')}return HEROIS;`)().herois;
  check('todo quebra-cabeça bate com as regras', herois.length > 0 && herois.every((h) => {
    const step = core.step(h.fen, h.castigo);
    return !!step && step.fen === h.depois && h.legais.includes(h.castigo);
  }));
  await page.goto(file('docs/index.html'));
  await page.waitForSelector('#tab .sq');
  check('o quebra-cabeça aparece com 64 casas', (await page.locator('#tab .sq').count()) === 64 && await page.locator('#castigo').isVisible());
  const puzzle = await page.evaluate(() => HEROIS.herois[0]);
  const [from, to] = [puzzle.castigo.slice(0, 2), puzzle.castigo.slice(2, 4)];
  const wrong = puzzle.legais.find((m) => !puzzle.castigo.startsWith(m.slice(0, 4)));
  await page.click(`#tab [data-sq="${wrong.slice(0, 2)}"]`); await page.click(`#tab [data-sq="${wrong.slice(2, 4)}"]`);
  check('lance errado: avisa e deixa tentar de novo', /não é o castigo/.test(await page.locator('#castigo-r').textContent()));
  // resolve pelo teclado
  const walk = async (target) => {
    let [f, r] = await page.evaluate(() => { const s = document.activeElement.dataset.sq; return [s.charCodeAt(0) - 97, +s[1] - 1]; });
    const side = puzzle.fen.split(' ')[1] === 'w' ? 1 : -1, tf = target.charCodeAt(0) - 97, tr = +target[1] - 1;
    while (f !== tf) { const d = Math.sign(tf - f); await page.keyboard.press(d * side > 0 ? 'ArrowRight' : 'ArrowLeft'); f += d; }
    while (r !== tr) { const d = Math.sign(tr - r); await page.keyboard.press(d * side > 0 ? 'ArrowUp' : 'ArrowDown'); r += d; }
  };
  await page.locator('#tab .sq[tabindex="0"]').focus();
  await walk(from); await page.keyboard.press('Enter');
  await walk(to); await page.keyboard.press('Enter');
  check('achar o castigo pelo teclado resolve', /^É esse/.test(await page.locator('#castigo-r').textContent()), await page.locator('#castigo-r').textContent());
  if (await page.locator('#castigo-outro').isVisible()) {
    await page.click('#castigo-outro');
    check('outra posição recomeça', await page.locator('#castigo-ver').isEnabled());
    await page.click('#castigo-ver');
    check('mostrar o castigo dá a resposta', /O castigo é/.test(await page.locator('#castigo-r').textContent()));
  }

  // Quem desligou as animações do sistema ainda tem o olho seguindo o próprio mouse; o que se mexe sozinho fica parado.
  const calmo = await browser.newContext({ viewport: { width: 1360, height: 900 }, reducedMotion: 'reduce' });
  const p3 = await calmo.newPage();
  await p3.goto(file('docs/index.html'));
  // Antes de mexer o mouse: depois disso o próprio script desliga a animação e a conferência não provaria nada.
  check('com menos movimento, o olho não espia sozinho', await p3.evaluate(() => getComputedStyle(document.querySelector('.gravura .olho')).animationName === 'none'));
  const pupila = () => p3.evaluate(() => document.querySelector('.gravura .olho').style.transform);
  await p3.mouse.move(40, 40); const esquerda = await pupila();
  await p3.mouse.move(1300, 700); const direita = await pupila();
  check('com menos movimento, o olho da abertura ainda segue o mouse', !!esquerda && esquerda !== direita, [esquerda, direita]);
  await calmo.close();

  // ---------- força ----------
  await page.goto(file('docs/forca.html'));
  const marks = await page.evaluate(() => [...document.querySelectorAll('.ic b')].every((b) => { const a = b.getBoundingClientRect(), c = b.parentElement.getBoundingClientRect(); return a.width > 0 && a.left >= c.left - 8 && a.right <= c.right + 8; }));
  check('todos os pontos dos gráficos caem dentro da escala', marks);

  check('nenhum erro no console', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${total} verificações, ${failures} falha(s).`);
  process.exit(failures ? 1 : 0);
})();
