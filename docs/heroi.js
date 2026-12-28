// O quebra-cabeça da página inicial: um erro que muita gente comete numa posição de abertura, e o leitor acha o castigo.
// HEROIS vem de herois.js, gerado por tools/lichess/montar.mjs. Sem motor aqui: os lances legais já vêm prontos.
(function () {
  if (typeof HEROIS === 'undefined' || !HEROIS.herois.length) return;
  const $ = (id) => document.getElementById(id);
  const NOMES = { P: 'peão', N: 'cavalo', B: 'bispo', R: 'torre', Q: 'dama', K: 'rei' };
  const name = (i) => 'abcdefgh'[i % 8] + (Math.floor(i / 8) + 1);                        // i = fileira*8 + coluna, a1 = 0
  const index = (sq) => (sq.charCodeAt(1) - 49) * 8 + sq.charCodeAt(0) - 97;
  let at = 0, puzzle, board, side, selected, cursor, last, done;

  function parse(fen) {
    const out = new Array(64).fill('');
    fen.split(' ')[0].split('/').forEach((row, r) => {
      let file = 0;
      for (const ch of row) { if (ch >= '1' && ch <= '8') file += +ch; else out[(7 - r) * 8 + file++] = ch; }
    });
    return out;
  }

  function draw() {
    const hadFocus = $('tab').contains(document.activeElement);
    const targets = new Set(selected ? puzzle.legais.filter((m) => m.startsWith(selected)).map((m) => m.slice(2, 4)) : []);
    let html = '';
    for (let row = 0; row < 8; row++) {
      html += '<div class="fileira" role="row">';
      for (let col = 0; col < 8; col++) {
        const file = side === 'w' ? col : 7 - col, rank = side === 'w' ? 7 - row : row, i = rank * 8 + file, sq = name(i), ch = board[i];
        const cls = ['sq', (file + rank) % 2 ? 'light' : 'dark'];
        if (last.includes(sq)) cls.push('last');
        if (sq === selected) cls.push('sel');
        if (targets.has(sq)) cls.push('hint', ...(ch ? ['cap'] : []));
        const color = ch && (ch === ch.toUpperCase() ? 'branc' : 'pret') + (/[rq]/i.test(ch) ? 'a' : 'o');
        const label = (ch ? `${NOMES[ch.toUpperCase()]} ${color} em ${sq}` : `${sq}, vazia`) + (targets.has(sq) ? ', destino possível' : '');
        html += `<div class="${cls.join(' ')}" role="gridcell" data-sq="${sq}" tabindex="${sq === cursor ? 0 : -1}" aria-selected="${sq === selected}" aria-label="${label}">`
          + (col === 0 ? `<span class="co r" aria-hidden="true" data-c="${rank + 1}"></span>` : '')
          + (row === 7 ? `<span class="co f" aria-hidden="true" data-c="${'abcdefgh'[file]}"></span>` : '')
          + (ch ? `<svg class="piece ${ch === ch.toUpperCase() ? 'w' : 'b'}" viewBox="0 0 100 100" aria-hidden="true"><use href="#${ch.toUpperCase()}"/></svg>` : '')
          + '</div>';
      }
      html += '</div>';
    }
    $('tab').innerHTML = html;
    if (hadFocus) $('tab').querySelector(`[data-sq="${cursor}"]`).focus({ preventScroll: true });
  }

  function say(text, cls) { $('castigo-r').textContent = text; $('castigo-r').className = `resposta ${cls || ''}`; }
  const cost = () => (puzzle.mate ? 'O erro leva mate.' : `O erro custa o equivalente a ${(puzzle.perda / 100).toFixed(1).replace('.', ',')} peões.`);

  function solve(found) {
    done = true; selected = null;
    board = parse(puzzle.depois);
    last = [puzzle.castigo.slice(0, 2), puzzle.castigo.slice(2, 4)];
    say(`${found ? 'É esse' : 'O castigo é'}: ${puzzle.castigoSan}. ${cost()} A linha do motor: ${puzzle.linha.join(' ')}.`, found ? 'certo' : '');
    $('castigo-ver').disabled = true;
    draw();
  }

  function pick(sq) {
    if (done) return;
    if (selected && puzzle.legais.some((m) => m.startsWith(selected + sq))) {
      if (puzzle.castigo.startsWith(selected + sq)) return solve(true);
      selected = null;
      say('Esse não é o castigo que o motor achou. Tente outro lance.', 'errado');
      return draw();
    }
    selected = puzzle.legais.some((m) => m.startsWith(sq)) ? sq : null;
    draw();
  }

  function load(i) {
    at = i % HEROIS.herois.length;
    puzzle = HEROIS.herois[at];
    board = parse(puzzle.fen);
    side = puzzle.fen.split(' ')[1];
    selected = null; done = false;
    last = [puzzle.erro.uci.slice(0, 2), puzzle.erro.uci.slice(2, 4)];
    cursor = last[1];
    $('castigo-p').textContent = `O lance marcado foi ${puzzle.erro.san}. Nas partidas do Lichess com rating ${puzzle.faixa}, ele é jogado em ${puzzle.parte}% das vezes em que essa posição aparece, e é um erro. Você joga de ${side === 'w' ? 'brancas' : 'pretas'}: ache o castigo.`;
    say('Escolha a peça e depois a casa de destino.');
    $('castigo-ver').disabled = false;
    draw();
  }

  $('tab').addEventListener('click', (e) => { const el = e.target.closest('.sq'); if (el) { cursor = el.dataset.sq; pick(cursor); } });
  $('tab').addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (step) {
      e.preventDefault();
      const sign = side === 'w' ? 1 : -1, i = index(cursor);
      const file = Math.max(0, Math.min(7, (i % 8) + step[0] * sign)), rank = Math.max(0, Math.min(7, Math.floor(i / 8) + step[1] * sign));
      cursor = name(rank * 8 + file);
      draw();
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(cursor); } else if (e.key === 'Escape') { selected = null; draw(); }
  });
  $('castigo-ver').addEventListener('click', () => solve(false));
  $('castigo-outro').addEventListener('click', () => load(at + 1));
  $('castigo-outro').hidden = HEROIS.herois.length < 2;
  $('castigo-f').textContent = HEROIS.fonte;
  $('castigo').hidden = false;
  load(0);
}());

// O olho do bicho da abertura segue o ponteiro (parado, ele espia sozinho: site.css). Vale também com "menos movimento"
// (no Windows, "efeitos de animação" desligados): é a própria pessoa que o move; o que roda sozinho fica parado no CSS.
(() => {
  const gravura = document.querySelector('.gravura');
  if (!gravura) return;
  const olho = gravura.querySelector('.olho'), branco = gravura.querySelector('.palpebra');
  addEventListener('pointermove', (e) => {
    const r = branco.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1;
    gravura.classList.add('segue');
    olho.style.transform = `translate(${(dx / d * 15 - 5).toFixed(1)}px, ${(dy / d * 6).toFixed(1)}px)`;  // a pupila nasce 7 à direita do centro
  });
})();
