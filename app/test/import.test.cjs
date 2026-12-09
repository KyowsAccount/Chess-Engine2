// Testes da busca de partidas no Lichess e no Chess.com, com um fetch falso (nunca chama as APIs de verdade).
const { check, finish } = require('./helpers.cjs');
const { ImportError, fetchLichess, fetchChesscom, summaryFromPgn } = require('../src/import.js');
const { parsePgn } = require('../src/pgn.js');

// fetch falso: `rotas` mapeia um trecho da URL para { status, body } (ou uma função que lança); registra as chamadas.
function fake(rotas) {
  const calls = [];
  const f = async (url, opts = {}) => {
    calls.push({ url, headers: opts.headers });
    const chave = Object.keys(rotas).find((k) => url.includes(k));
    if (!chave) return { ok: false, status: 404, text: async () => '' };
    const r = typeof rotas[chave] === 'function' ? rotas[chave]() : rotas[chave];
    return { ok: (r.status || 200) < 400, status: r.status || 200, text: async () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) };
  };
  f.calls = calls;
  return f;
}
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };

const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#';
const li = (o) => JSON.stringify({ id: 'abc12345', rated: true, variant: 'standard', speed: 'blitz', createdAt: 1795636441790, status: 'mate', winner: 'white',
  players: { white: { user: { name: 'Morphy', title: 'GM' }, rating: 2300 }, black: { user: { name: 'Duque' }, rating: 1800 } },
  opening: { eco: 'C41', name: 'Philidor Defense' }, moves: OPERA, clock: { initial: 180, increment: 2, totalTime: 260 }, ...o });

(async () => {
  // ---------- Lichess ----------
  const ndjson = [li({}), li({ id: 'v1', variant: 'chess960' }), li({ id: 'v2', initialFen: '8/8/8/8/8/8/8/K6k w - - 0 1' }), li({ id: 'ab', status: 'aborted', moves: '' }),
    li({ id: 'emp', status: 'draw', winner: undefined, players: { white: { aiLevel: 3 }, black: {} }, clock: { initial: 45, increment: 0 } }), 'linha quebrada'].join('\n') + '\n';
  let f = fake({ 'lichess.org/api/games/user/Ana': { body: ndjson } });
  let r = await fetchLichess(' Ana ', { count: 20, fetchImpl: f });
  check('Lichess: pede o JSON por linha (ndjson), com o usuário no caminho e só xadrez padrão',
    f.calls.length === 1 && f.calls[0].headers.Accept === 'application/x-ndjson' && /\/api\/games\/user\/Ana\?max=20&moves=true/.test(f.calls[0].url) && /perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence/.test(f.calls[0].url), f.calls);
  check('Lichess: variante, posição inicial própria, partida abortada e linha quebrada ficam de fora (e são contadas)', r.games.length === 2 && r.ignoradas === 3, [r.games.length, r.ignoradas]);
  const g = r.games[0];
  check('Lichess: nomes, Elo, título, resultado, término, abertura, ritmo e lances no formato comum',
    g.fonte === 'Lichess' && g.url === 'https://lichess.org/abc12345' && g.brancas.nome === 'Morphy' && g.brancas.elo === 2300 && g.brancas.titulo === 'GM' && g.pretas.nome === 'Duque'
    && g.resultado === '1-0' && g.termino === 'Xeque-mate' && g.abertura === 'Philidor Defense' && g.ritmo === 'blitz' && g.controle === '3+2' && g.quando === 1795636441790 && g.sans.length === 33 && g.sans[32] === 'Rd8#', g);
  const e = r.games[1];
  check('Lichess: empate, contra o computador e jogador anônimo; controle de segundos', e.resultado === '1/2-1/2' && e.termino === 'Empate' && e.brancas.nome === 'Stockfish (nível 3)' && e.pretas.nome === 'Anônimo' && e.controle === '45s+0', e);

  check('Lichess: usuário inexistente (404 nas partidas e no perfil) vira "não achou esse usuário"', (await rejects(fetchLichess('nao_existe', { fetchImpl: fake({}) }))).kind === 'naoEncontrado');
  f = fake({ 'api/games': { status: 404, body: { error: 'Not found' } }, 'api/user/Ana': { body: { id: 'ana' } } });
  const recusado = await rejects(fetchLichess('Ana', { fetchImpl: f }));
  check('Lichess: 404 nas partidas mas o perfil existe = pedido recusado (e a mensagem manda colar o PGN)', recusado.kind === 'bloqueado' && /recusou/.test(recusado.message) && /Baixar PGN/.test(recusado.message) && f.calls.length === 2 && /\/api\/user\/Ana$/.test(f.calls[1].url), recusado.message);
  check('Lichess: se nem o perfil responde, continua sendo "não achou" (sem mascarar com outro erro)', (await rejects(fetchLichess('Ana', { fetchImpl: async (u) => { if (/api\/user\//.test(u)) throw new TypeError('x'); return { ok: false, status: 404, text: async () => '' }; } }))).kind === 'naoEncontrado');
  const prib = await rejects(fetchChesscom('ana', { fetchImpl: fake({ '/games/archives': { status: 403, body: '' } }) }));
  check('Chess.com: 403 vira "recusou o pedido" e manda colar o PGN', prib.kind === 'bloqueado' && /403/.test(prib.message) && /PGN/.test(prib.message), prib.message);
  const lim = await rejects(fetchLichess('Ana', { fetchImpl: fake({ 'api/games': { status: 429, body: '' } }) }));
  check('Lichess: 429 pede para esperar', lim.kind === 'limite' && /um minuto/.test(lim.message), lim.message);
  check('Lichess: erro do servidor (500) é avisado com o código', /erro 500/.test((await rejects(fetchLichess('Ana', { fetchImpl: fake({ 'api/games': { status: 500, body: '' } }) }))).message));
  const rede = await rejects(fetchLichess('Ana', { fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }));
  check('Lichess: sem rede (fetch lança) vira mensagem de conexão ou bloqueio, com a saída do PGN, sem vazar o erro técnico', rede.kind === 'rede' && /conexão/.test(rede.message) && /bloqueio/.test(rede.message) && /PGN/.test(rede.message) && !/Failed to fetch/.test(rede.message), rede.message);
  check('Lichess: usuário sem nenhuma partida vira "não tem partidas"', (await rejects(fetchLichess('Ana', { fetchImpl: fake({ 'api/games': { body: '' } }) }))).kind === 'vazio');
  check('Lichess: só variantes não vira "vazio" (tem partidas, só que ignoradas)', (await fetchLichess('Ana', { fetchImpl: fake({ 'api/games': { body: li({ variant: 'crazyhouse' }) } }) })).ignoradas === 1);
  f = fake({});
  const mau = await rejects(fetchLichess('a/b?x=1', { fetchImpl: f }));
  check('nome de usuário esquisito é recusado antes de qualquer chamada de rede', mau.kind === 'usuario' && f.calls.length === 0 && (await rejects(fetchLichess('', { fetchImpl: f }))).kind === 'usuario');

  // ---------- Chess.com ----------
  const pgn = (extra = '', mv = '1. e4 e5 2. Nf3 d6 *') => `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "Ana"]\n[Black "Bia"]\n[Result "1-0"]\n${extra}\n${mv}`;
  const cc = (n, o = {}) => ({ url: `https://www.chess.com/game/live/${n}`, time_control: '180', end_time: 1796775942 + n, rated: true, time_class: 'blitz', rules: 'chess',
    white: { username: 'Ana', rating: 1500, result: 'win' }, black: { username: 'Bia', rating: 1480, result: 'resigned' }, pgn: pgn('', `1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:03:00]} 2. Nf3 d6 1-0`), ...o });
  const arq = ['https://api.chess.com/pub/player/ana/games/2026/09', 'https://api.chess.com/pub/player/ana/games/2026/10', 'https://api.chess.com/pub/player/ana/games/2026/11', 'https://api.chess.com/pub/player/ana/games/2026/12'];
  f = fake({
    '/games/archives': { body: { archives: arq } },
    '/games/2026/12': { body: { games: [cc(1), cc(2, { rules: 'chess960' }), cc(3, { time_control: '600+5', black: { username: 'Bia', rating: 1480, result: 'timeout' } })] } },
    '/games/2026/10': { body: { games: [] } },
    '/games/2026/11': { body: { games: [cc(4, { time_control: '1/86400', time_class: 'daily', pgn: pgn('[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]\n[SetUp "1"]') }), cc(5, { time_control: '45', black: { username: 'Bia', rating: 1480, result: 'checkmated' } })] } },
  });
  r = await fetchChesscom('ANA', { count: 4, fetchImpl: f });
  check('Chess.com: usuário em minúsculas na lista de arquivos; lê do mês mais novo para o mais velho, até 3 meses, enquanto faltar partida',
    f.calls[0].url === 'https://api.chess.com/pub/player/ana/games/archives' && f.calls[1].url.endsWith('/games/2026/12') && f.calls[2].url.endsWith('/games/2026/11') && f.calls[3].url.endsWith('/games/2026/10') && f.calls.length === 4 && f.calls[0].headers.Accept === 'application/json', f.calls.map((c) => c.url));
  check('Chess.com: variante e jogo com posição inicial própria ficam de fora; da mais nova para a mais velha',
    r.games.length === 3 && r.ignoradas === 2 && r.games.map((x) => x.id.split('/').pop()).join(',') === '3,1,5', [r.games.map((x) => x.id), r.ignoradas]);
  const c = r.games[0];
  check('Chess.com: nomes, Elo, resultado do PGN, motivo do fim, ritmo, controle e lances (sem os comentários de relógio)',
    c.fonte === 'Chess.com' && c.brancas.nome === 'Ana' && c.brancas.elo === 1500 && c.pretas.nome === 'Bia' && c.resultado === '1-0' && c.termino === 'Tempo esgotado' && c.ritmo === 'blitz' && c.controle === '10+5' && c.sans.join(' ') === 'e4 e5 Nf3 d6', c);
  check('Chess.com: motivo "xeque-mate" e controle em segundos', r.games[2].termino === 'Xeque-mate' && r.games[2].controle === '45s+0' && r.games[1].controle === '3+0', [r.games[2].termino, r.games[2].controle, r.games[1].controle]);
  f = fake({ '/games/archives': { body: { archives: arq } }, '/games/2026/12': { body: { games: Array.from({ length: 30 }, (_, i) => cc(i + 10)) } } });
  r = await fetchChesscom('ana', { count: 20, fetchImpl: f });
  check('Chess.com: para no limite pedido sem buscar mais meses', r.games.length === 20 && f.calls.length === 2, [r.games.length, f.calls.length]);
  f = fake({ '/games/archives': { body: { archives: arq } }, '/games/2026/': { body: { games: [] } } });
  const vazio = await rejects(fetchChesscom('ana', { count: 20, fetchImpl: f }));
  check('Chess.com: olha no máximo 3 meses (um mês de jogador ativo passa de 700 KB) e então diz que não tem partidas', vazio.kind === 'vazio' && f.calls.length === 4, f.calls.length);
  check('Chess.com: sem arquivos = sem partidas; 404 = usuário inexistente', (await rejects(fetchChesscom('ana', { fetchImpl: fake({ '/games/archives': { body: { archives: [] } } }) }))).kind === 'vazio' && (await rejects(fetchChesscom('xx', { fetchImpl: fake({}) }))).kind === 'naoEncontrado');
  check('Chess.com: resposta que não é JSON vira erro legível; 429 pede para esperar',
    /não consegui ler/.test((await rejects(fetchChesscom('ana', { fetchImpl: fake({ '/games/archives': { body: '<html>' } }) }))).message) && (await rejects(fetchChesscom('ana', { fetchImpl: fake({ '/games/archives': { status: 429, body: '' } }) }))).kind === 'limite');
  check('Chess.com: sem rede vira mensagem de conexão', (await rejects(fetchChesscom('ana', { fetchImpl: async () => { throw new TypeError('x'); } }))).kind === 'rede');

  // ---------- PGN colado ----------
  const [jogo] = parsePgn('[Event "Torneio"]\n[Site "https://lichess.org/xyz"]\n[White "Ana"]\n[Black "Bia"]\n[WhiteElo "1500"]\n[BlackElo "?"]\n[Result "0-1"]\n[UTCDate "2026.12.09"]\n[TimeControl "300+3"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
  const s = summaryFromPgn(jogo, 'PGN colado');
  check('PGN colado: resumo com nomes, Elo (o "?" some), resultado, data, controle e link', s.brancas.nome === 'Ana' && s.brancas.elo === 1500 && s.pretas.elo === null && s.resultado === '0-1' && s.quando === Date.parse('2026-12-09') && s.controle === '300+3' && s.url === 'https://lichess.org/xyz' && s.sans.join(' ') === 'f3 e5 g4 Qh4#', s);
  const [sem] = parsePgn('1. e4 e5');
  check('PGN sem cabeçalho: nomes padrão', summaryFromPgn(sem).brancas.nome === 'Brancas' && summaryFromPgn(sem).pretas.nome === 'Pretas' && summaryFromPgn(sem).url === null);
  check('ImportError é um Error com kind', new ImportError('rede', 'x') instanceof Error && new ImportError('rede', 'x').kind === 'rede');
  finish();
})();
