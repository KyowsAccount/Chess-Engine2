// Rótulos dos lances. Tudo aqui é função pura (testada no Node).
//
// Os limites são NOSSOS, escolhidos para este app; não copiam o de nenhum site.
// A "chance de vitória" é a curva de Elo de 400 pontos aplicada à avaliação em centipeões.
// Quem avalia é o motor deste projeto (≈ 2730 na escala do Stockfish 19 limitado, medido no PC com a rede g1: docs/elo.md),
// então os rótulos refletem a opinião DELE, não a do Stockfish.

const LABELS = {
  livro:         { nome: 'Livro',          cor: '#a67c52' },
  brilhante:     { nome: 'Brilhante',      cor: '#1fb7c9' },
  otimo:         { nome: 'Ótimo',          cor: '#4a7bd0' },
  melhor:        { nome: 'Melhor',         cor: '#2a9d8f' },
  excelente:     { nome: 'Excelente',      cor: '#3da35d' },
  bom:           { nome: 'Bom',            cor: '#86b855' },
  imprecisao:    { nome: 'Imprecisão',     cor: '#e0b12e' },
  chanceperdida: { nome: 'Chance perdida', cor: '#e0709a' },
  erro:          { nome: 'Erro',           cor: '#e6862b' },
  capivarada:    { nome: 'Capivarada',     cor: '#d6453d' },
};

// Perda de chance de vitória (0 a 1) até cada rótulo.
const LIMITS = { melhor: 0.005, excelente: 0.02, bom: 0.05, imprecisao: 0.10, erro: 0.20 };

// Ótimo: é o melhor lance E era o único bom (o 2º melhor lance perde pelo menos isto).
const GREAT = { minGap: 0.15 };

// Chance perdida: o adversário errou no lance anterior (perda acima de Imprecisão), você tinha vantagem
// de verdade e seu lance devolve parte dela (mais que Bom, mas ainda não uma Capivarada).
const MISS = { prevLoss: LIMITS.imprecisao, minAdvantage: 0.60 };

// Brilhante: lance quase ótimo que SACRIFICA material, claramente melhor que qualquer outro lance e sem a posição já estar
// ganha. Vale o sacrifício aceito na melhor linha e o OFERECIDO (o adversário pode tomar uma peça e não lhe convém).
const BRILLIANT = {
  maxLoss: 0.02,        // quase o melhor lance
  minGap: 0.03,         // e melhor que o melhor OUTRO lance: se um lance calmo dá o mesmo, não há brilho. Escolhido pelos
                        // dados (tools/medicoes/brilhantes.md): este motor vê folgas bem menores que um motor forte
  minSacrifice: 2,      // perda líquida de material (unidades de peão) depois da troca se resolver: peça por peão ou qualidade
  minPiece: 3,          // no sacrifício oferecido, o que o adversário pode tomar é ao menos uma peça menor
  maxAlreadyWon: 0.80,  // se outro lance já ganha com folga, não há mérito no sacrifício
  minPosition: 0.45,    // depois do lance o lado ainda tem de estar pelo menos equilibrado
};

const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// score = { type: 'cp' | 'mate', value } do ponto de vista de quem joga.
function scoreCp(score) {
  if (score.type === 'mate') return score.value > 0 ? 10000 - score.value : -10000 - score.value;
  return score.value;
}

function winChance(score) {
  const cp = Math.max(-10000, Math.min(10000, scoreCp(score)));
  return 1 / (1 + Math.pow(10, -cp / 400));
}

function negate(score) { return { type: score.type, value: -score.value }; }

// Perda de um lance: usada pelo rótulo do próprio lance e pela conta do "lance anterior do adversário",
// para as duas sempre darem o mesmo número. Mesmas entradas, mesma conta.
// Se o lance está entre as linhas da análise, a nota vem da linha; senão, da busca da posição seguinte.
function lossOf(before, after, uci, afterStatus) {
  const inLines = before.some((l) => l.pv[0] === uci);
  const line = before.find((l) => l.pv[0] === uci);
  // Depois de um lance que dá mate (ou afoga) não há análise da posição seguinte.
  const ended = afterStatus === 2 ? { type: 'cp', value: 10000 } : { type: 'cp', value: 0 };
  const played = line ? line.score : after.length ? negate(after[0].score) : ended;
  return { played, inLines, loss: Math.max(0, winChance(before[0].score) - winChance(played)) };
}

// O melhor lance da análise que NÃO é o jogado.
const otherThan = (before, uci) => before.find((l) => l.pv[0] !== uci);

// Os filtros do Brilhante que não olham material: lance quase ótimo que está entre as linhas da análise (fora delas a nota
// vem da posição seguinte e não se compara), melhor que o melhor outro lance, sem a posição já ganha sem ele e sem ficar pior.
function worthIt(before, uci, played, loss) {
  const other = otherThan(before, uci);
  return loss <= BRILLIANT.maxLoss && before.some((l) => l.pv[0] === uci) && !!other && winChance(other.score) <= BRILLIANT.maxAlreadyWon
    && winChance(played) >= BRILLIANT.minPosition && winChance(played) - winChance(other.score) >= BRILLIANT.minGap;
}

// Joga os `min` primeiros lances da linha e, depois, só as retomadas na mesma casa: assim uma troca longa não parece
// sacrifício, sem seguir a combinação até o material voltar. Se a linha acaba numa captura, pede à análise a retomada.
async function settle({ analyze, engine }, fen, pv, min) {
  let line = pv, taken = null;  // casa da captura no lance anterior
  for (let i = 0; i < 10; i++) {
    if (i >= line.length) {
      const more = taken ? (await analyze(fen))[0] : null;
      if (!more || !more.pv.length) break;
      line = line.concat(more.pv[0]);
    }
    const { board } = parseFen(fen), from = sq(line[i].slice(0, 2)), to = sq(line[i].slice(2, 4));
    const capture = !!board[to] || ((board[from] || '').toLowerCase() === 'p' && (from & 7) !== (to & 7));
    if (i >= min && !(capture && to === taken)) break;
    const next = await engine.step(fen, line[i]);
    if (!next) break;
    fen = next.fen;
    if (next.status >= 2) break;  // jogo encerrado: não há análise a pedir
    taken = capture ? to : null;
  }
  return fen;
}

// Quanto material o lance oferece: para cada captura de peça que ele pôs ou deixou ao alcance do adversário, aceita, joga
// a minha melhor continuação e mede. Só conta se aceitar não piorar a minha posição (senão é pendurar peça).
async function offeredSacrifice({ analyze, engine, fenBefore, fenAfter, uci, sign, materialBefore, inCheckBefore }) {
  const board = parseFen(fenAfter).board;
  // Casas que o adversário já podia tomar antes do lance (passando a vez). Em xeque não dá para passar: só a peça movida.
  const parts = fenBefore.split(' ');
  const passed = inCheckBefore ? null : await engine.legal(`${parts[0]} ${parts[1] === 'w' ? 'b' : 'w'} ${parts[2]} - 0 1`);
  const already = passed && new Set(passed.map((m) => m.slice(2, 4)));
  let most = 0;
  for (const capture of (await engine.legal(fenAfter)) || []) {
    const to = capture.slice(2, 4), victim = board[sq(to)];
    if (!victim || PIECE_VALUE[victim.toLowerCase()] < BRILLIANT.minPiece) continue;
    if (to !== uci.slice(2, 4) && (!already || already.has(to))) continue;
    const taken = await engine.step(fenAfter, capture);
    const reply = taken && taken.status < 2 && (await analyze(taken.fen))[0];
    if (!reply || winChance(reply.score) < BRILLIANT.minPosition) continue;
    const fen = await settle({ analyze, engine }, taken.fen, reply.pv, 3);  // minha resposta, a dele e a minha, e o resto da troca
    most = Math.max(most, materialBefore - sign * (await engine.material(fen)));
  }
  return most;
}

// before: linhas da análise da posição ANTES do lance (do ponto de vista de quem joga), ordenadas;
// after:  linhas da análise da posição DEPOIS do lance (do ponto de vista do adversário);
// ctx: { uci, legalCount, inBook, afterStatus, materialBefore, materialAfterLine, pieceLost, offered, noBrilliant,
//        prevLoss, prevUci }
// (material do ponto de vista de quem jogou; prevLoss/prevUci são do lance anterior do adversário, ou null).
function classify(before, after, ctx) {
  if (ctx.legalCount <= 1) return { id: null, loss: 0 };            // lance forçado: sem selo
  const best = before[0], second = before[1];
  const { played, inLines, loss } = lossOf(before, after, ctx.uci, ctx.afterStatus);
  const gap = second ? winChance(best.score) - winChance(second.score) : null;
  const detail = { loss, gap, bestScore: best.score, playedScore: played, prevLoss: ctx.prevLoss ?? null };

  if (ctx.inBook && ctx.afterStatus !== 2) return { id: 'livro', ...detail };  // mate não é "lance de abertura"

  // Só peão não é sacrifício: no aceito pela melhor linha, ao menos uma peça minha (menor, torre ou dama) tem de ter saído.
  const gavePiece = ctx.pieceLost === undefined || ctx.pieceLost >= BRILLIANT.minPiece;
  const accepted = gavePiece ? ctx.materialBefore - ctx.materialAfterLine : 0;
  const sacrifice = Math.max(accepted, ctx.offered || 0);
  if (!ctx.noBrilliant && sacrifice >= BRILLIANT.minSacrifice && worthIt(before, ctx.uci, played, loss)) {
    return { id: 'brilhante', ...detail, sacrifice, declined: accepted < BRILLIANT.minSacrifice };
  }
  if (loss > LIMITS.bom && loss <= LIMITS.erro && ctx.prevLoss > MISS.prevLoss && winChance(best.score) >= MISS.minAdvantage) {
    return { id: 'chanceperdida', ...detail };
  }
  if (inLines && loss <= LIMITS.melhor) {
    // Ótimo só para o melhor lance da análise, que não dá mate nem retoma na casa do lance anterior:
    // nesses casos o 2º melhor lance quase sempre perde muito, e isso não é mérito.
    const recapture = !!ctx.prevUci && ctx.uci.slice(2, 4) === ctx.prevUci.slice(2, 4);
    const great = ctx.uci === best.pv[0] && gap !== null && gap >= GREAT.minGap && ctx.afterStatus !== 2 && !recapture;
    return { id: great ? 'otimo' : 'melhor', ...detail };
  }
  const id = loss <= LIMITS.excelente ? 'excelente' : loss <= LIMITS.bom ? 'bom'
    : loss <= LIMITS.imprecisao ? 'imprecisao' : loss <= LIMITS.erro ? 'erro' : 'capivarada';
  return { id, ...detail };
}

// Avaliação do ponto de vista de quem jogou, em texto (vírgula decimal).
function fmtScore(score) {
  if (score.type === 'mate') return score.value > 0 ? `mate em ${score.value}` : `mate contra, em ${-score.value}`;
  const p = score.value / 100;
  return `${p >= 0 ? '+' : '-'}${Math.abs(p).toFixed(1).replace('.', ',')}`;
}
const pct = (x) => `${(x * 100).toFixed(1).replace(/\.0$/, '').replace('.', ',')}%`;

// O motivo do rótulo, em português. r = resultado de classify(); info = { bestSan, opening, afterStatus }.
function explain(r, info) {
  if (!r.id) return 'Só havia um lance legal, então este lance não recebe selo.';
  const best = info.bestSan ? `${info.bestSan} (${fmtScore(r.bestScore)})` : 'outro lance';
  const lost = pct(r.loss);
  switch (r.id) {
    case 'livro': return info.opening ? `Lance de abertura conhecido: ${info.opening}.` : 'Lance de abertura conhecido.';
    case 'brilhante':
      if (r.declined) return `Oferece o equivalente a ${Math.round(r.sacrifice)} peões de material: aceitar não compensa para o adversário, e este é um dos melhores lances do motor (${fmtScore(r.playedScore)}).`;
      return `Sacrifica o equivalente a ${Math.round(r.sacrifice)} peões de material e, mesmo assim, é um dos melhores lances do motor: depois da melhor defesa a avaliação fica em ${fmtScore(r.playedScore)}.`;
    case 'otimo':
      return `Era o único lance bom: o segundo melhor lance do motor perde ${pct(r.gap)} de chance de vitória. Depois dele, a avaliação é ${fmtScore(r.playedScore)}.`;
    case 'melhor':
      return info.afterStatus === 2 ? 'Dá xeque-mate.' : `É o melhor lance que o motor achou (${fmtScore(r.bestScore)}), ou um lance tão bom quanto ele.`;
    case 'excelente': return `Quase tão bom quanto o melhor lance, ${best}: perde só ${lost} de chance de vitória.`;
    case 'bom': return `Bom, mas ${best} era melhor: este lance perde ${lost} de chance de vitória.`;
    case 'imprecisao': return `Perde um pouco de vantagem: ${lost} de chance de vitória. O motor preferia ${best}.`;
    case 'chanceperdida':
      return `O adversário errou no lance anterior e você tinha vantagem (${fmtScore(r.bestScore)} no melhor lance), mas este lance devolve ${lost} de chance de vitória. O motor preferia ${best}.`;
    case 'erro': return `Perde bastante: ${lost} de chance de vitória. O motor preferia ${best}; depois do seu lance a avaliação cai para ${fmtScore(r.playedScore)}.`;
    default: {
      const after = r.playedScore.type === 'mate' && r.playedScore.value < 0 ? `o adversário dá mate em ${-r.playedScore.value}` : `a avaliação fica em ${fmtScore(r.playedScore)}`;
      return `Joga fora a partida: perde ${lost} de chance de vitória. O motor preferia ${best}; depois do seu lance ${after}.`;
    }
  }
}

// Precisão média (0 a 100) = 100 menos a perda média, em pontos percentuais, dos lances com selo.
function accuracy(losses) {
  if (!losses.length) return null;
  return Math.round((100 - (100 * losses.reduce((a, b) => a + b, 0)) / losses.length) * 10) / 10;
}

// Rotula um lance já jogado. `analyze(fen)` devolve as linhas (cacheadas por quem chama) e `engine`
// oferece material() e step(). O sacrifício é medido na melhor linha do adversário, depois que a troca se resolve.
// `confirm(fen)` (opcional) devolve linhas mais fundas: o Brilhante só sai se elas concordarem.
// `prev` é o lance anterior (do adversário): { fenBefore, uci, status, legalCount, inBook } ou null.
// A perda dele sai de lossOf() com as MESMAS análises do rótulo dele (todas em cache), então nunca discorda.
async function labelPly({ analyze, engine, fenBefore, fenAfter, uci, moverIsWhite, legalCount, inBook, afterStatus, prev = null, opening = '', deeper = null, confirm = null }) {
  const sign = moverIsWhite ? 1 : -1;
  const ended = afterStatus >= 2;
  // deeper (e prev.deeper): linhas mais fundas da posição anterior ao lance, só quando o lance jogado está entre elas, de
  // modo que a nota dele sai de lá. As contas que cruzam duas posições usam sempre as análises base.
  const [base, after] = await Promise.all([analyze(fenBefore), ended ? [] : analyze(fenAfter)]);
  const before = deeper || base;
  const countsPrev = prev && prev.legalCount > 1 && !prev.inBook;
  const prevLoss = countsPrev ? lossOf(prev.deeper || await analyze(prev.fenBefore), base, prev.uci, prev.status).loss : null;
  const ctx = { uci, legalCount, inBook, afterStatus, materialBefore: 0, materialAfterLine: 0, prevLoss, prevUci: prev ? prev.uci : null };
  let result = classify(before, after, ctx);
  // A conta de material custa mais análises: só quando o lance já passou nos outros filtros.
  if (!ended && result.id && result.id !== 'livro' && worthIt(before, uci, result.playedScore, result.loss)) {
    const material = async (f) => sign * (await engine.material(f));
    const fen = await settle({ analyze, engine }, fenAfter, after[0] ? after[0].pv : [], 2);  // resposta dele e meu segundo lance
    // Quanto em peças (sem peões) quem jogou perdeu na linha.
    const pieces = (f) => [...f.split(' ')[0]].reduce((sum, ch) => sum + (/[nbrq]/i.test(ch) && (ch === ch.toUpperCase()) === moverIsWhite ? PIECE_VALUE[ch.toLowerCase()] : 0), 0);
    ctx.materialBefore = await material(fenBefore);
    ctx.materialAfterLine = await material(fen);
    ctx.pieceLost = pieces(fenBefore) - pieces(fen);
    // Trocar até ninguém poder dar mate não é brilho: é liquidar para o empate.
    ctx.noBrilliant = insufficientMaterial(fen);
    result = classify(before, after, ctx);
    if (result.id !== 'brilhante') {
      const offered = await offeredSacrifice({ analyze, engine, fenBefore, fenAfter, uci, sign, materialBefore: ctx.materialBefore, inCheckBefore: !!prev && prev.status === 1 });
      result = classify(before, after, { ...ctx, offered });
    }
    // A análise base (quando `before` são as linhas fundas) e a de confirmação podem vetar, nunca criar, o Brilhante.
    const vetoes = (lines) => { const c = lossOf(lines, after, uci, afterStatus); return !c.inLines || !worthIt(lines, uci, c.played, c.loss); };
    // Uma análise só confirma se for mesmo mais funda que a base: com teto de tempo, num aparelho lento ela pode não passar.
    const funda = (lines) => lines[0].score.type === 'mate' || lines[0].depth > base[0].depth;
    if (result.id === 'brilhante') {
      let veto = !!deeper && vetoes(base);
      if (!veto && confirm) {
        const lines = await confirm(fenBefore);
        // Confirmação cortada pelo tempo não desfaz o que a análise funda (`deeper`) já confirmou.
        veto = funda(lines) ? vetoes(lines) : !(deeper && funda(deeper));
      }
      if (veto) result = classify(before, after, { ...ctx, noBrilliant: true });
    }
  }
  const best = before[0] ? before[0].pv[0] : null;
  const bestStep = best && best !== uci ? await engine.step(fenBefore, best) : null;
  const bestSan = bestStep ? bestStep.san : null;
  return { ...result, best, bestSan, reason: explain(result, { bestSan, opening, afterStatus }) };
}

if (typeof module !== 'undefined' && typeof parseFen === 'undefined') { var { parseFen, sq, insufficientMaterial } = require('./util.js'); }
if (typeof module !== 'undefined') module.exports = { LABELS, LIMITS, GREAT, MISS, BRILLIANT, scoreCp, winChance, lossOf, classify, explain, accuracy, labelPly, settle };
