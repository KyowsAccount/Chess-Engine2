// Rótulos dos lances. Tudo aqui é função pura (testada no Node).
//
// Os limites são NOSSOS, escolhidos para este app; não copiam o de nenhum site.
// A "chance de vitória" é a curva de Elo de 400 pontos aplicada à avaliação em centipeões.
// Quem avalia é o motor deste projeto (perto do Stockfish 16 e 19 limitados a ~1750-1800),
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

// Brilhante: lance quase ótimo que SACRIFICA material sem a posição já estar ganha.
const BRILLIANT = {
  maxLoss: 0.02,        // quase o melhor lance
  minSacrifice: 3,      // perda líquida de material (unidades de peão) depois da troca se resolver, ao menos uma peça menor
  maxAlreadyWon: 0.80,  // se o 2º melhor lance já ganha com folga, não há mérito no sacrifício
  minPosition: 0.45,    // depois do lance o lado ainda tem de estar pelo menos equilibrado
};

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

// before: linhas da análise da posição ANTES do lance (do ponto de vista de quem joga), ordenadas;
// after:  linhas da análise da posição DEPOIS do lance (do ponto de vista do adversário);
// ctx: { uci, legalCount, inBook, afterStatus, materialBefore, materialAfterLine, prevLoss, prevUci }
// (material do ponto de vista de quem jogou; prevLoss/prevUci são do lance anterior do adversário, ou null).
function classify(before, after, ctx) {
  if (ctx.legalCount <= 1) return { id: null, loss: 0 };            // lance forçado: sem selo
  const best = before[0], second = before[1];
  const { played, inLines, loss } = lossOf(before, after, ctx.uci, ctx.afterStatus);
  const gap = second ? winChance(best.score) - winChance(second.score) : null;
  const detail = { loss, gap, bestScore: best.score, playedScore: played, prevLoss: ctx.prevLoss ?? null };

  if (ctx.inBook) return { id: 'livro', ...detail };

  const sacrifice = ctx.materialBefore - ctx.materialAfterLine;
  if (loss <= BRILLIANT.maxLoss && sacrifice >= BRILLIANT.minSacrifice && second
      && winChance(second.score) <= BRILLIANT.maxAlreadyWon && winChance(played) >= BRILLIANT.minPosition) {
    return { id: 'brilhante', ...detail, sacrifice };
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
// oferece material() e step(). O sacrifício é medido na melhor linha do adversário, DEPOIS do meu
// segundo lance, quando uma troca simples (ele captura, eu recapturo) já se resolveu.
// `prev` é o lance anterior (do adversário): { fenBefore, uci, status, legalCount, inBook } ou null.
// A perda dele sai de lossOf() com as MESMAS análises do rótulo dele (todas em cache), então nunca discorda.
async function labelPly({ analyze, engine, fenBefore, fenAfter, uci, moverIsWhite, legalCount, inBook, afterStatus, prev = null, opening = '' }) {
  const sign = moverIsWhite ? 1 : -1;
  const ended = afterStatus >= 2;
  const [before, after] = await Promise.all([analyze(fenBefore), ended ? [] : analyze(fenAfter)]);
  const countsPrev = prev && prev.legalCount > 1 && !prev.inBook;
  const prevLoss = countsPrev ? lossOf(await analyze(prev.fenBefore), before, prev.uci, prev.status).loss : null;
  const materialBefore = sign * (await engine.material(fenBefore));
  let fen = fenAfter;
  const line = after[0] ? after[0].pv.slice(0, 2) : [];  // resposta do adversário e meu segundo lance
  for (const move of line) {
    const next = await engine.step(fen, move);
    if (!next) break;
    fen = next.fen;
  }
  const materialAfterLine = sign * (await engine.material(fen));
  const result = classify(before, after, { uci, legalCount, inBook, afterStatus, materialBefore, materialAfterLine, prevLoss, prevUci: prev ? prev.uci : null });
  const best = before[0] ? before[0].pv[0] : null;
  const bestStep = best && best !== uci ? await engine.step(fenBefore, best) : null;
  const bestSan = bestStep ? bestStep.san : null;
  return { ...result, best, bestSan, reason: explain(result, { bestSan, opening, afterStatus }) };
}

if (typeof module !== 'undefined') module.exports = { LABELS, LIMITS, GREAT, MISS, BRILLIANT, scoreCp, winChance, lossOf, classify, explain, accuracy, labelPly };
