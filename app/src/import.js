// Busca partidas públicas no Lichess e no Chess.com, direto do navegador (as duas APIs aceitam chamadas de qualquer origem;
// nada passa por servidor nosso). `fetchImpl` é injetável: os testes usam um falso e nunca chamam as APIs de verdade.
//
// Toda busca devolve { games, ignoradas }, com cada partida no mesmo formato ("resumo"):
//   { fonte, id, url, brancas: { nome, elo }, pretas: { nome, elo }, resultado: '1-0' | '0-1' | '1/2-1/2' | '*',
//     termino, ritmo, controle, quando (ms), abertura, sans: [...], fen }
// Erros viram ImportError, com `kind` e uma mensagem em português que a tela pode mostrar como está.

const importPgn = typeof parsePgn === 'function' ? { parsePgn } : require('./pgn.js');

class ImportError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

const USER = /^[A-Za-z0-9_-]{2,40}$/;
const TIMEOUT_MS = 45000;

async function getText(url, headers, fetchImpl, fonte) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetchImpl(url, { headers, signal: ctl && ctl.signal });
  } catch (e) {
    // O navegador não diz o motivo (conexão caída, site fora do ar ou CORS recusado por um bloqueio do site): todos chegam aqui.
    throw new ImportError('rede', `Não consegui falar com o ${fonte}. Pode ser a conexão, o ${fonte} fora do ar ou um bloqueio dele ao pedido do navegador. Se continuar, cole o PGN da partida.`);
  } finally { if (timer) clearTimeout(timer); }
  if (res.status === 403) throw new ImportError('bloqueado', `O ${fonte} recusou o pedido (erro 403), o que acontece com alguns navegadores e redes. Cole o PGN da partida.`);
  if (res.status === 404) throw new ImportError('naoEncontrado', `O ${fonte} não achou esse usuário.`);
  if (res.status === 429) throw new ImportError('limite', `O ${fonte} pediu para esperar: muitas requisições. Tente de novo em um minuto.`);
  if (!res.ok) throw new ImportError('http', `O ${fonte} respondeu com erro ${res.status}.`);
  return res.text();
}

function checkUser(user) {
  const u = (user || '').trim();
  if (!USER.test(u)) throw new ImportError('usuario', 'Escreva o nome de usuário (letras, números, _ e -).');
  return u;
}

// Controle de tempo em minutos+acréscimo: 180 s e 2 s de acréscimo viram "3+2"; 45 s viram "45s+0".
const control = (seconds, inc) => `${seconds % 60 === 0 ? seconds / 60 : seconds + 's'}+${inc}`;

const LICHESS_STATUS = {
  mate: 'Xeque-mate', resign: 'Abandono', stalemate: 'Afogamento', timeout: 'Tempo esgotado', outoftime: 'Tempo esgotado',
  draw: 'Empate', cheat: 'Fim por trapaça', variantEnd: 'Fim da variante', unknownFinish: 'Fim desconhecido',
};

async function perfilLichessExiste(user, fetchImpl) {
  try {
    const res = await fetchImpl(`https://lichess.org/api/user/${encodeURIComponent(user)}`, { headers: { Accept: 'application/json' } });
    return res.ok;
  } catch (e) { return false; }
}

// Partidas recentes de um usuário do Lichess (a API devolve uma partida em JSON por linha, as mais novas primeiro).
async function fetchLichess(user, { count = 20, fetchImpl = fetch } = {}) {
  const u = checkUser(user);
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${count}&moves=true&tags=true&opening=true&clocks=false&evals=false`
    + '&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence';   // só xadrez padrão (as variantes têm outras categorias)
  let text;
  try {
    text = await getText(url, { Accept: 'application/x-ndjson' }, fetchImpl, 'Lichess');
  } catch (e) {
    // O Lichess também responde 404 quando recusa o pedido (alguns navegadores e redes): o perfil mostra qual dos dois foi.
    if (e.kind === 'naoEncontrado' && await perfilLichessExiste(u, fetchImpl)) {
      throw new ImportError('bloqueado', 'O Lichess recusou o pedido das partidas desse usuário, o que acontece com alguns navegadores e redes. Cole o PGN: na página da partida no Lichess, use "Baixar PGN".');
    }
    throw e;
  }
  const games = [];
  let ignoradas = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let g;
    try { g = JSON.parse(line); } catch (e) { continue; }
    if ((g.variant && g.variant !== 'standard') || g.initialFen || !g.moves || g.status === 'aborted' || g.status === 'noStart') { ignoradas++; continue; }
    const side = (c) => {
      const p = g.players && g.players[c] || {};
      return { nome: p.user ? p.user.name : p.aiLevel ? `Stockfish (nível ${p.aiLevel})` : 'Anônimo', elo: p.rating || null, titulo: p.user && p.user.title || null };
    };
    games.push({
      fonte: 'Lichess', id: g.id, url: `https://lichess.org/${g.id}`, brancas: side('white'), pretas: side('black'),
      resultado: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2',
      termino: LICHESS_STATUS[g.status] || g.status, ritmo: g.speed,
      controle: g.clock ? control(g.clock.initial, g.clock.increment) : null,
      quando: g.createdAt, abertura: g.opening && g.opening.name || null, sans: g.moves.split(' ').filter(Boolean), fen: null,
    });
  }
  if (!games.length && !ignoradas) throw new ImportError('vazio', 'Esse usuário não tem partidas por aqui.');
  return { games, ignoradas };
}

const CHESSCOM_RESULT = {
  checkmated: 'Xeque-mate', resigned: 'Abandono', timeout: 'Tempo esgotado', abandoned: 'Partida abandonada', agreed: 'Empate por acordo',
  repetition: 'Empate por repetição', stalemate: 'Afogamento', insufficient: 'Material insuficiente', '50move': 'Regra dos 50 lances',
  timevsinsufficient: 'Tempo esgotado contra material insuficiente',
};

// Partidas recentes de um usuário do Chess.com: lista os arquivos mensais e lê do mais novo para o mais antigo,
// até juntar `count` partidas (no máximo `maxMeses` meses: um mês de jogador ativo passa de 700 KB).
async function fetchChesscom(user, { count = 20, maxMeses = 3, fetchImpl = fetch } = {}) {
  const u = checkUser(user).toLowerCase();
  const json = async (url) => {
    const t = await getText(url, { Accept: 'application/json' }, fetchImpl, 'Chess.com');
    try { return JSON.parse(t); } catch (e) { throw new ImportError('http', 'O Chess.com respondeu algo que não consegui ler.'); }
  };
  const arquivos = (await json(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`)).archives || [];
  if (!arquivos.length) throw new ImportError('vazio', 'Esse usuário não tem partidas por aqui.');
  const games = [];
  let ignoradas = 0;
  for (const mes of arquivos.slice(-maxMeses).reverse()) {
    const doMes = ((await json(mes)).games || []).slice().reverse();     // o arquivo vem do mais velho para o mais novo
    for (const g of doMes) {
      if (games.length >= count) break;
      const [p] = g.pgn ? importPgn.parsePgn(g.pgn) : [];
      if (g.rules !== 'chess' || !p || !p.sans.length || p.tags.FEN) { ignoradas++; continue; }
      const motivo = [g.white.result, g.black.result].find((r) => r !== 'win');
      games.push({
        fonte: 'Chess.com', id: g.url, url: g.url,
        brancas: { nome: g.white.username, elo: g.white.rating || null, titulo: null }, pretas: { nome: g.black.username, elo: g.black.rating || null, titulo: null },
        resultado: p.result, termino: CHESSCOM_RESULT[motivo] || motivo, ritmo: g.time_class,
        controle: (() => { const m = /^(\d+)(?:\+(\d+))?$/.exec(g.time_control || ''); return m ? control(+m[1], +(m[2] || 0)) : g.time_control || null; })(),
        quando: (g.end_time || 0) * 1000, abertura: null, sans: p.sans, fen: null,
      });
    }
    if (games.length >= count) break;
  }
  if (!games.length && !ignoradas) throw new ImportError('vazio', 'Esse usuário não tem partidas por aqui.');
  return { games, ignoradas };
}

// Resumo de um jogo lido de um PGN colado ou de um arquivo.
function summaryFromPgn(game, fonte = 'PGN') {
  const t = game.tags, elo = (v) => (+v > 0 ? +v : null);
  return {
    fonte, id: t.Site || t.Event || fonte, url: /^https?:/.test(t.Site || '') ? t.Site : null,
    brancas: { nome: t.White || 'Brancas', elo: elo(t.WhiteElo), titulo: null }, pretas: { nome: t.Black || 'Pretas', elo: elo(t.BlackElo), titulo: null },
    resultado: game.result, termino: t.Termination || null, ritmo: null, controle: t.TimeControl || null,
    quando: Date.parse((t.UTCDate || t.Date || '').replace(/\./g, '-')) || null, abertura: t.Opening || null, sans: game.sans, fen: t.FEN || null,
  };
}

if (typeof module !== 'undefined') module.exports = { ImportError, fetchLichess, fetchChesscom, summaryFromPgn };
