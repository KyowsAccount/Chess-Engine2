// Níveis do motor e a escolha do lance. UMA função (chooseEngineMove) serve o app e o adaptador UCI que mede o Elo
// dos níveis (app/test/levels_uci.cjs): assim o que é medido é exatamente o que o app joga. Tudo aqui é testado no Node.
//
// Um nível é uma configuração: { nome, desc, depth, movetime?, multipv, margin?, erro?, estilo?, book?, elo?, motor?, grupo? }.
// `elo`: medido (tools/medicoes/niveis.md): { valor, margem } contra o Stockfish 19 limitado, { valor, margem, estimado: true }
// para estimativas na arena interna, inclusive comparações entre os bots, ou { abaixo }.
// `anterior: true`: medido numa versão anterior do motor e não refeito depois que o nível mudou.
// `erro`: chance de, em vez de buscar, jogar um lance legal ao acaso (é o que faz o nível errar como um iniciante).
// `motor: 'stockfish'`: o lance vem do Stockfish do site (cfg.uciElo limita a força; sem uciElo, joga sem limite).
//   estilo 'nivel' (padrão): busca na profundidade/tempo do nível e sorteia entre os lances até `margin` cp do melhor;
//   estilo 'melhor': sempre o melhor lance da busca; 'pior': o lance de MENOR nota da busca; 'aleatorio': lance legal ao acaso.
// `book` (padrão true): na abertura, joga um lance do livro, sorteado entre os melhores da posição.
// `bookPlies`: até que meio-lance o nível segue o livro (sem o campo, até o livro acabar).

const levelScoreCp = typeof scoreCp === 'function' ? scoreCp : require('./labels.js').scoreCp;

// Os degraus abaixo do Casual são o próprio Casual (profundidade 3, com livro) que, em parte dos lances, joga um lance legal ao
// acaso (`erro`). Não dá para usar o Stockfish de régua abaixo de 1320; o Elo deles vem de partidas entre
// níveis próximos, a partir do Casual (tools/medicoes/niveis.md).
// Os níveis abaixo do Forte param o livro cedo: seguir teoria de 20 lances os deixaria fortes demais na abertura.
const CASUAL = { depth: 3, multipv: 3, margin: 90, bookPlies: 12 };
// No Forte e no Máximo quem limita é o tempo: `depth` fica alto para não parar a busca antes.

const LEVELS = {
  passos: { nome: 'Primeiros Passos', desc: 'Quando há escolha, joga ao acaso em 74% dos lances. Nos demais, joga como o Casual.', ...CASUAL, erro: 0.74, elo: { valor: 90, margem: 90, estimado: true } },
  aprendiz: { nome: 'Aprendiz', desc: 'Quando há escolha, joga ao acaso em 60% dos lances. Nos demais, joga como o Casual.', ...CASUAL, erro: 0.60, elo: { valor: 310, margem: 80, estimado: true } },
  ini1: { nome: 'Iniciante I', desc: 'Joga ao acaso em 46% dos lances; nos outros, como o Casual', ...CASUAL, erro: 0.46, elo: { valor: 530, margem: 80, estimado: true } },
  ini2: { nome: 'Iniciante II', desc: 'Joga ao acaso em 32% dos lances; nos outros, como o Casual', ...CASUAL, erro: 0.32, elo: { valor: 770, margem: 70, estimado: true } },
  int1: { nome: 'Intermediário I', desc: 'Joga ao acaso em 22% dos lances; nos outros, como o Casual', ...CASUAL, erro: 0.22, elo: { valor: 960, margem: 70, estimado: true } },
  int2: { nome: 'Intermediário II', desc: 'Joga ao acaso em 12% dos lances; nos outros, como o Casual', ...CASUAL, erro: 0.12, elo: { valor: 1190, margem: 60, estimado: true } },
  int3: { nome: 'Intermediário III', desc: 'Joga ao acaso em 8,5% dos lances; nos outros, como o Casual', ...CASUAL, erro: 0.085, elo: { valor: 1290, margem: 60, estimado: true } },
  amador: { nome: 'Amador', desc: 'Joga ao acaso em 5,5% dos lances; nos outros, como o Casual', ...CASUAL, erro: 0.055, elo: { valor: 1390, margem: 60, estimado: true } },
  casual: { nome: 'Casual', desc: 'Vê as ameaças simples', ...CASUAL, elo: { valor: 1680, margem: 40, estimado: true } },
  medio: { nome: 'Avançado', desc: 'Joga com cuidado', depth: 6, multipv: 1, bookPlies: 16, elo: { valor: 2620, margem: 60, estimado: true } },
  forte: { nome: 'Forte', desc: 'Pensa até 0,9 segundo por lance', depth: 40, movetime: 900, multipv: 1, elo: { valor: 2940, margem: 90, estimado: true } },
  maximo: { nome: 'Máximo', desc: 'Pensa até 2,8 segundos por lance', depth: 40, movetime: 2800, multipv: 1, elo: { valor: 3050, margem: 90, estimado: true } },
  // Stockfish 19 lite do site (WebAssembly), limitado pelo UCI_Elo dele, 0,5 s por lance. O lite joga uns 95 Elo abaixo do número
  // do UCI_Elo (medido em 2200, 2800 e 3190: tools/medicoes/niveis.md), então cada nível usa o UCI_Elo do alvo + 95. O teto do
  // Stockfish é 3190, onde não dá para compensar: o Monstro vale o que o lite mede ali (≈3070). Os nomes são só referência aos
  // títulos do xadrez; o Elo é o da escala do Stockfish, que não é a da FIDE nem a do chess.com.
  sf2000: { nome: 'Especialista', desc: 'Stockfish lite, 0,5 s por lance', motor: 'stockfish', grupo: 'stockfish', book: false, uciElo: 2095, movetime: 500, elo: { valor: 2000, margem: 100, estimado: true } },
  sf2200: { nome: 'Mestre Nacional', desc: 'Stockfish lite, 0,5 s por lance', motor: 'stockfish', grupo: 'stockfish', book: false, uciElo: 2295, movetime: 500, elo: { valor: 2200, margem: 100, estimado: true } },
  sf2400: { nome: 'Mestre Internacional', desc: 'Stockfish lite, 0,5 s por lance', motor: 'stockfish', grupo: 'stockfish', book: false, uciElo: 2495, movetime: 500, elo: { valor: 2400, margem: 100, estimado: true } },
  sf2600: { nome: 'Grande Mestre', desc: 'Stockfish lite, 0,5 s por lance', motor: 'stockfish', grupo: 'stockfish', book: false, uciElo: 2695, movetime: 500, elo: { valor: 2600, margem: 100, estimado: true } },
  sf2800: { nome: 'Super Grande Mestre', desc: 'Stockfish lite, 0,5 s por lance', motor: 'stockfish', grupo: 'stockfish', book: false, uciElo: 2895, movetime: 500, elo: { valor: 2800, margem: 100, estimado: true } },
  sf3070: { nome: 'Monstro', desc: 'O máximo que o Stockfish deixa limitar (3190)', motor: 'stockfish', grupo: 'stockfish', book: false, uciElo: 3190, movetime: 500, elo: { valor: 3070, margem: 90 } },
  sflivre: { nome: 'Stockfish sem limite', desc: 'Sem limite de força: acima de 3190. Depende do aparelho', motor: 'stockfish', grupo: 'stockfish', book: false, movetime: 500 },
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
  if (cfg.elo) return `Elo ≈ ${cfg.elo.valor} ±${cfg.elo.margem}${cfg.elo.estimado ? ' (estimado)' : ''}${cfg.elo.anterior ? ' (versão anterior)' : ''}`;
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
// stockfishMove(fen, cfg, history) -> lance em UCI; só é chamado nos níveis com motor 'stockfish'. history: ver historyFrom (util.js).
async function chooseEngineMove({ fen, cfg, analyze, legal, bookMoves = [], rng = Math.random, stockfishMove, history = null }) {
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];  // lance único: não gasta tempo
  const pick = (list) => list[Math.floor(rng() * list.length)];
  if (cfg.motor === 'stockfish') return stockfishMove ? stockfishMove(fen, cfg, history) : null;
  if (cfg.estilo === 'aleatorio') return pick(legal);
  if (cfg.erro && rng() < cfg.erro) return pick(legal);
  const [, side, , , , full] = fen.split(' ');
  const inReach = 2 * (full - 1) + (side === 'b' ? 1 : 0) < (cfg.bookPlies ?? Infinity);
  const known = inReach ? bookMoves.filter((m) => legal.includes(m)) : [];
  if (cfg.book !== false && cfg.estilo !== 'pior' && known.length) return pick(known);
  const multipv = cfg.estilo === 'pior' ? Math.min(legal.length, 256) : (cfg.multipv || 1);
  const lines = await analyze(fen, cfg.depth, cfg.movetime || 0, multipv, history);
  if (!lines || !lines.length) return null;
  return pickMove(lines, cfg, rng);
}

if (typeof module !== 'undefined') module.exports = { LEVELS, CUSTOM_STYLES, CUSTOM_DEPTH, customConfig, eloText, pickMove, chooseEngineMove };
