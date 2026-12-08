// Rótulos dos lances. Tudo aqui é função pura (testada no Node).
//
// Os limites são NOSSOS, escolhidos para este app; não copiam o de nenhum site.
// A "chance de vitória" é a curva de Elo de 400 pontos aplicada à avaliação em centipeões.
// Quem avalia é o motor deste projeto (perto do Stockfish 16 e 19 limitados a ~1750-1800),
// então os rótulos refletem a opinião DELE, não a do Stockfish.

const LABELS = {
  livro:       { nome: 'Livro',       cor: '#a67c52' },
  brilhante:   { nome: 'Brilhante',   cor: '#1fb7c9' },
  excelente:   { nome: 'Excelente',   cor: '#3da35d' },
  bom:         { nome: 'Bom',         cor: '#86b855' },
  imprecisao:  { nome: 'Imprecisão',  cor: '#e0b12e' },
  erro:        { nome: 'Erro',        cor: '#e6862b' },
  capivarada:  { nome: 'Capivarada',  cor: '#d6453d' },
};

// Perda de chance de vitória (0 a 1) até cada rótulo.
const LIMITS = { excelente: 0.02, bom: 0.05, imprecisao: 0.10, erro: 0.20 };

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

// before: linhas da análise da posição ANTES do lance (do ponto de vista de quem joga), ordenadas;
// after:  linhas da análise da posição DEPOIS do lance (do ponto de vista do adversário);
// ctx: { uci, legalCount, inBook, afterStatus, materialBefore, materialAfterLine } (material do ponto de vista de quem jogou).
function classify(before, after, ctx) {
  if (ctx.legalCount <= 1) return { id: null, loss: 0 };            // lance forçado: sem selo
  const best = before[0];
  const inLines = before.find((l) => l.pv[0] === ctx.uci);
  // Depois de um lance que dá mate (ou afoga) não há análise da posição seguinte.
  const ended = ctx.afterStatus === 2 ? { type: 'cp', value: 10000 } : { type: 'cp', value: 0 };
  const played = inLines ? inLines.score : after.length ? negate(after[0].score) : ended;
  const loss = Math.max(0, winChance(best.score) - winChance(played));

  if (ctx.inBook) return { id: 'livro', loss };

  const second = before[1];
  const sacrifice = ctx.materialBefore - ctx.materialAfterLine;
  if (loss <= BRILLIANT.maxLoss && sacrifice >= BRILLIANT.minSacrifice && second
      && winChance(second.score) <= BRILLIANT.maxAlreadyWon && winChance(played) >= BRILLIANT.minPosition) {
    return { id: 'brilhante', loss };
  }
  const id = loss <= LIMITS.excelente ? 'excelente' : loss <= LIMITS.bom ? 'bom'
    : loss <= LIMITS.imprecisao ? 'imprecisao' : loss <= LIMITS.erro ? 'erro' : 'capivarada';
  return { id, loss };
}

// Precisão média (0 a 100) = 100 menos a perda média, em pontos percentuais, dos lances com selo.
function accuracy(losses) {
  if (!losses.length) return null;
  return Math.round((100 - (100 * losses.reduce((a, b) => a + b, 0)) / losses.length) * 10) / 10;
}

// Rotula um lance já jogado. `analyze(fen)` devolve as linhas (cacheadas por quem chama) e `engine`
// oferece material() e step(). O sacrifício é medido na melhor linha do adversário, DEPOIS do meu
// segundo lance, quando uma troca simples (ele captura, eu recapturo) já se resolveu.
async function labelPly({ analyze, engine, fenBefore, fenAfter, uci, moverIsWhite, legalCount, inBook, afterStatus }) {
  const sign = moverIsWhite ? 1 : -1;
  const ended = afterStatus >= 2;
  const [before, after] = await Promise.all([analyze(fenBefore), ended ? [] : analyze(fenAfter)]);
  const materialBefore = sign * (await engine.material(fenBefore));
  let fen = fenAfter;
  const line = after[0] ? after[0].pv.slice(0, 2) : [];  // resposta do adversário e meu segundo lance
  for (const move of line) {
    const next = await engine.step(fen, move);
    if (!next) break;
    fen = next.fen;
  }
  const materialAfterLine = sign * (await engine.material(fen));
  const result = classify(before, after, { uci, legalCount, inBook, afterStatus, materialBefore, materialAfterLine });
  return { ...result, best: before[0] ? before[0].pv[0] : null };
}

if (typeof module !== 'undefined') module.exports = { LABELS, LIMITS, BRILLIANT, scoreCp, winChance, classify, accuracy, labelPly };
