// Níveis do motor e a escolha do lance. UMA função (chooseEngineMove) serve o app e o adaptador UCI que mede o Elo
// dos níveis (app/test/levels_uci.cjs): assim o que é medido é exatamente o que o app joga. Tudo aqui é testado no Node.
//
// Um nível é uma configuração: { nome, desc, depth, movetime?, multipv, margin?, estilo?, book?, elo? }.
// `elo`: medido contra o Stockfish 19 limitado (tools/medicoes/niveis.md): { valor, margem } ou { abaixo }.
//   estilo 'nivel' (padrão): busca na profundidade/tempo do nível e sorteia entre os lances até `margin` cp do melhor;
//   estilo 'melhor': sempre o melhor lance da busca; 'pior': o lance de MENOR nota da busca; 'aleatorio': lance legal ao acaso.
// `book` (padrão true): na abertura, joga um lance do livro, sorteado.

const levelScoreCp = typeof scoreCp === 'function' ? scoreCp : require('./labels.js').scoreCp;

const LEVELS = {
  iniciante: { nome: 'Iniciante', desc: 'Joga rápido e comete erros', depth: 2, multipv: 5, margin: 250, elo: { abaixo: 1320 } },
  casual: { nome: 'Casual', desc: 'Vê as ameaças simples', depth: 3, multipv: 3, margin: 90, elo: { valor: 1370, margem: 120 } },
  medio: { nome: 'Intermediário', desc: 'Joga com cuidado', depth: 5, multipv: 1, elo: { valor: 1700, margem: 110 } },
  forte: { nome: 'Forte', desc: 'Pensa cerca de 1 segundo por lance', depth: 14, movetime: 900, multipv: 1, elo: { valor: 1980, margem: 120 } },
  maximo: { nome: 'Máximo', desc: 'Pensa até 3 segundos por lance', depth: 20, movetime: 2800, multipv: 1, elo: { valor: 1970, margem: 120 } },
};

const CUSTOM_STYLES = { melhor: 'Só os melhores lances', pior: 'Só os piores lances', aleatorio: 'Lances ao acaso' };
// "pior" pede a nota de TODOS os lances: fica raso de propósito (medido no WebAssembly com 48 lances: prof. 3 = 0,6 s, 5 = 2,5 s).
const CUSTOM_DEPTH = { min: 1, max: 10, maxPior: 5, melhor: 6, pior: 3 };

// Nível personalizado: sem livro de aberturas (o estilo vale desde o primeiro lance) e sem Elo (não foi medido).
function customConfig(estilo, depth) {
  if (!CUSTOM_STYLES[estilo]) throw new Error(`estilo desconhecido: ${estilo}`);
  const teto = estilo === 'pior' ? CUSTOM_DEPTH.maxPior : CUSTOM_DEPTH.max;
  const d = Math.max(CUSTOM_DEPTH.min, Math.min(teto, Math.round(depth || CUSTOM_DEPTH[estilo] || 4)));
  return { nome: 'Personalizado', desc: CUSTOM_STYLES[estilo], estilo, depth: d, multipv: 1, book: false, custom: true };
}

// Elo de um nível, em texto. cfg.elo = { valor, margem } (medido, com a margem de 95%) ou { abaixo } (abaixo do menor Elo que o
// Stockfish consegue ter, 1320: sem âncora para medir). O personalizado não foi medido.
function eloText(cfg) {
  if (cfg.elo && cfg.elo.abaixo) return `abaixo de ${cfg.elo.abaixo}`;
  if (cfg.elo) return `Elo ≈ ${cfg.elo.valor} ±${cfg.elo.margem}`;
  return cfg.custom ? 'Elo não medido' : '';
}

// lines: linhas da busca, da melhor para a pior; rng: () => número em [0, 1).
function pickMove(lines, cfg, rng = Math.random) {
  if (cfg.estilo === 'pior') return lines[lines.length - 1].pv[0];
  if (!cfg.margin) return lines[0].pv[0];
  const top = levelScoreCp(lines[0].score);
  const ok = lines.filter((l) => levelScoreCp(l.score) >= top - cfg.margin);
  return ok[Math.floor(rng() * ok.length)].pv[0];
}

// analyze(fen, depth, movetime, multipv) -> linhas; legal: lances legais em UCI; bookMoves: lances do livro nesta posição.
async function chooseEngineMove({ fen, cfg, analyze, legal, bookMoves = [], rng = Math.random }) {
  if (!legal.length) return null;
  const pick = (list) => list[Math.floor(rng() * list.length)];
  if (cfg.estilo === 'aleatorio') return pick(legal);
  if (cfg.book !== false && cfg.estilo !== 'pior' && bookMoves.length) return pick(bookMoves);
  const multipv = cfg.estilo === 'pior' ? Math.min(legal.length, 256) : (cfg.multipv || 1);
  const lines = await analyze(fen, cfg.depth, cfg.movetime || 0, multipv);
  if (!lines || !lines.length) return null;
  return pickMove(lines, cfg, rng);
}

if (typeof module !== 'undefined') module.exports = { LEVELS, CUSTOM_STYLES, CUSTOM_DEPTH, customConfig, eloText, pickMove, chooseEngineMove };
