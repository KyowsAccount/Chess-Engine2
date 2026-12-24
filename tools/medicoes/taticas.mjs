// Mede ataque e defesa táticos do motor DO SITE (o WebAssembly embutido em docs/jogar.html), por nível e por tema.
// Posições: problemas do Lichess (CC0). Juiz: Stockfish 19, programa externo.
//
//   node tools/medicoes/taticas.mjs preparar <lichess_db_puzzle.csv.zst>   amostra por tema -> taticas/posicoes.tsv
//   node tools/medicoes/taticas.mjs medir --minutos 20 [--niveis casual,medio,forte] [--conjunto ajuste] [--erros-de forte]
//   node tools/medicoes/taticas.mjs partidas --minutos 10                  Forte joga; o juiz marca os lances que entregam
//   node tools/medicoes/taticas.mjs resumo
//
// Ataque: o adversário faz o 1º lance do problema; acerta quem joga o 2º (ou dá mate na hora).
// Defesa: na posição ANTES do 1º lance, quem o motor agora controla é quem caiu na tática. Só conta quando o juiz diz que
// dava para evitar (o lance do problema perde >= 20 pontos de chance de vitória contra o melhor). Falha: o lance do motor
// também perde >= 20 pontos.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(RAIZ, 'tools', 'medicoes', 'taticas');
const POSICOES = path.join(DIR, 'posicoes.tsv');
const RESULTADOS = path.join(DIR, 'resultados.jsonl');
const PARTIDAS = path.join(DIR, 'partidas.jsonl');
const STOCKFISH = process.env.STOCKFISH
  || path.join(process.env.USERPROFILE || '', 'Tools', 'stockfish19', 'stockfish', 'stockfish-windows-x86-64-universal.exe');
const UHO = path.join(process.env.USERPROFILE || '', 'Tools', 'books', 'UHO_Lichess_4852_v1.epd');

export const GRUPOS = {
  'atacar duas coisas': ['fork', 'skewer', 'pin', 'xRayAttack', 'discoveredAttack', 'discoveredCheck', 'doubleCheck'],
  'tirar a defesa': ['capturingDefender', 'attraction', 'deflection', 'interference', 'clearance', 'intermezzo'],
  material: ['hangingPiece', 'trappedPiece', 'sacrifice'],
  'atacar o rei': ['attackingF2F7', 'kingsideAttack', 'exposedKing', 'backRankMate', 'smotheredMate', 'mateIn1', 'mateIn2', 'mateIn3'],
  outras: ['endgame', 'zugzwang', 'promotion', 'underPromotion', 'enPassant', 'defensiveMove', 'quietMove'],
};
const TEMAS = Object.values(GRUPOS).flat();
const POR_TEMA = 32;          // metade ajuste, metade conferência
const NOS_JUIZ = 200000;
const QUEDA = 0.20;           // perda de chance de vitória que conta como entregar
const SEMENTE = 20261224;

// Gerador pequeno e determinístico (mulberry32): a mesma semente dá a mesma amostra.
export function sorteio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Nota UCI (do ponto de vista de quem joga) em chance de vitória, com a mesma curva do app.
export const chance = (score) => (score.type === 'mate'
  ? (score.value > 0 ? 1 : 0)
  : 1 / (1 + 10 ** (-score.value / 400)));

function embaralhar(lista, rng) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}

async function preparar(arquivo) {
  const rng = sorteio(SEMENTE);
  const amostra = new Map(TEMAS.map((t) => [t, []]));
  const vistos = new Map(TEMAS.map((t) => [t, 0]));
  const entrada = fs.createReadStream(arquivo).pipe(zlib.createZstdDecompress());
  let cabecalho = null, total = 0, ultimo = '';
  const usar = (linha) => {
    const c = linha.split(',');
    if (!cabecalho) { cabecalho = c; return; }
    const p = Object.fromEntries(cabecalho.map((nome, i) => [nome, c[i]]));
    total++;
    ultimo = p.PuzzleId;
    // Só problemas bem avaliados por quem resolveu: menos solução duvidosa e menos tema errado.
    if (+p.Popularity < 85 || +p.NbPlays < 500 || +p.RatingDeviation > 90) return;
    for (const t of p.Themes.split(' ')) {
      const r = amostra.get(t);
      if (!r) continue;
      const n = vistos.get(t) + 1;  // amostragem por reservatório
      vistos.set(t, n);
      if (r.length < POR_TEMA) r.push(p);
      else { const j = Math.floor(rng() * n); if (j < POR_TEMA) r[j] = p; }
    }
  };
  // O banco vem ordenado pelo id, que é sorteado: um download interrompido ainda é uma amostra ao acaso.
  let anterior = null;
  try {
    for await (const linha of readline.createInterface({ input: entrada, crlfDelay: Infinity })) {
      if (anterior !== null) usar(anterior);
      anterior = linha;
    }
    usar(anterior);
  } catch (e) {
    if (!/unexpected end of file/.test(e.message)) throw e;
    console.log(`arquivo incompleto: li até o id ${ultimo} (a última linha, cortada, ficou de fora)`);
  }
  const usados = new Set(), linhas = [];
  for (const [tema, r] of amostra) {
    let k = 0;
    for (const p of r) {
      if (usados.has(p.PuzzleId)) continue;
      usados.add(p.PuzzleId);
      linhas.push([k++ % 2 ? 'conferencia' : 'ajuste', tema, p.PuzzleId, p.Rating, p.FEN, p.Moves, p.Themes].join('\t'));
    }
  }
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(POSICOES, ['conjunto\ttema_amostra\tid\trating\tfen\tlances\ttemas', ...linhas].join('\n') + '\n');
  console.log(`${total} problemas lidos; ${linhas.length} posições em ${path.relative(RAIZ, POSICOES)}`);
  for (const t of TEMAS) if (vistos.get(t) < POR_TEMA) console.log(`tema raro ou ausente: ${t} (${vistos.get(t)})`);
}

function lerPosicoes() {
  const [cab, ...linhas] = fs.readFileSync(POSICOES, 'utf8').trim().split('\n');
  const nomes = cab.split('\t');
  return linhas.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [nomes[i], v])));
}

// Stockfish por UCI: uma busca por vez, com a tabela limpa antes (mesma entrada, mesma resposta).
function abrirStockfish(opcoes = {}) {
  const p = spawn(STOCKFISH, [], { stdio: ['pipe', 'pipe', 'inherit'] });
  p.on('error', (e) => { console.error(`não consegui abrir o Stockfish em ${STOCKFISH}: ${e.message}`); process.exit(1); });
  let esperar = null, score = null;
  readline.createInterface({ input: p.stdout }).on('line', (l) => {
    const m = l.match(/ score (cp|mate) (-?\d+)/);
    if (m && !/(lowerbound|upperbound)/.test(l)) score = { type: m[1], value: +m[2] };
    if (esperar && l.startsWith(esperar.prefixo)) { const r = esperar; esperar = null; r.resolve(l); }
  });
  const enviar = (s) => p.stdin.write(s + '\n');
  const ate = (prefixo) => new Promise((resolve) => { esperar = { prefixo, resolve }; });
  enviar('uci');
  enviar('setoption name Threads value 1');
  for (const [k, v] of Object.entries(opcoes)) enviar(`setoption name ${k} value ${v}`);
  async function buscar(fen, go) {
    enviar('ucinewgame'); enviar('isready'); await ate('readyok');
    score = null;
    enviar(`position fen ${fen}`); enviar(go);
    const bm = await ate('bestmove');
    return { move: bm.split(' ')[1], score };
  }
  return {
    avaliar: async (fen, lance) => {
      const r = await buscar(fen, `go nodes ${NOS_JUIZ}${lance ? ` searchmoves ${lance}` : ''}`);
      return { lance: r.move, chance: chance(r.score || { type: 'cp', value: 0 }) };
    },
    jogar: async (fen, ms) => (await buscar(fen, `go movetime ${ms}`)).move,
    fechar: () => { enviar('quit'); p.stdin.end(); },
  };
}

// O motor do site: o mesmo WebAssembly que a página publicada carrega, e a mesma escolha de lance por nível.
function abrirMapinguari() {
  const html = fs.readFileSync(path.join(RAIZ, 'docs', 'jogar.html'), 'utf8');
  const b64 = html.match(/id="wasm-b64">([A-Za-z0-9+/=]+)</)[1];
  const { makeCore } = require(path.join(RAIZ, 'app', 'src', 'core.js'));
  const { LEVELS, chooseEngineMove } = require(path.join(RAIZ, 'app', 'src', 'levels.js'));
  const core = makeCore(b64);
  const rng = sorteio(SEMENTE + 1);
  async function jogar(nivel, fen, { history = null, keepTt = 0 } = {}) {
    const legal = core.legal(fen).moves;
    if (nivel === 'acaso') return legal[Math.floor(rng() * legal.length)];
    const analyze = (f, depth, movetime, multipv, h) => core.analyze(f, depth, movetime, multipv, h, keepTt);
    return chooseEngineMove({ fen, cfg: LEVELS[nivel], analyze, legal, rng, history });
  }
  return { core, jogar };
}

const lerJsonl = (arq) => (fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []);

async function medir({ minutos, niveis, conjunto, errosDe }) {
  const fim = Date.now() + minutos * 60000;
  const antes = lerJsonl(RESULTADOS);
  const feitos = new Set(antes.map((r) => `${r.id}|${r.nivel}`));
  const errados = new Set(antes.filter((r) => r.nivel === errosDe && (!r.atacou || r.defendeu === false)).map((r) => r.id));
  const posicoes = embaralhar(lerPosicoes().filter((p) => p.conjunto === conjunto && (!errosDe || errados.has(p.id))), sorteio(SEMENTE + 2));
  const juiz = abrirStockfish(), m = abrirMapinguari();
  let n = 0;
  for (const p of posicoes) {
    if (Date.now() >= fim) break;
    const [primeiro, solucao] = p.lances.split(' ');
    const depois = m.core.step(p.fen, primeiro).fen;
    let melhor = null, doProblema = null;  // o juiz só é chamado se algum nível ainda falta
    for (const nivel of niveis) {
      if (feitos.has(`${p.id}|${nivel}`)) continue;
      melhor ||= await juiz.avaliar(p.fen);
      doProblema ||= await juiz.avaliar(p.fen, primeiro);
      const lance = async (fen) => (nivel === 'sf' ? (await juiz.avaliar(fen)).lance : m.jogar(nivel, fen));
      const ataque = await lance(depois);
      const r = { id: p.id, nivel, conjunto, temas: p.temas, rating: +p.rating, ataque,
        atacou: ataque === solucao || m.core.step(depois, ataque).status === 2, defesa: null, defendeu: null };
      if (melhor.chance - doProblema.chance >= QUEDA) {
        r.defesa = await lance(p.fen);
        const meu = r.defesa === melhor.lance ? melhor : await juiz.avaliar(p.fen, r.defesa);
        r.queda = +(melhor.chance - meu.chance).toFixed(3);
        r.defendeu = r.queda < QUEDA;
      }
      fs.appendFileSync(RESULTADOS, JSON.stringify(r) + '\n');
    }
    n++;
    if (n % 25 === 0) console.log(`${n}/${posicoes.length} posições, faltam ${Math.round((fim - Date.now()) / 60000)} min`);
  }
  juiz.fechar();
  console.log(`fim: ${n}/${posicoes.length} posições percorridas`);
}

// O Forte joga partidas inteiras; o juiz marca cada lance dele que entrega >= QUEDA. A tabela não é zerada entre lances
// (keep_tt = 2), como no app quando o motor pensou na vez do adversário.
async function partidas({ minutos }) {
  const fim = Date.now() + minutos * 60000;
  const aberturas = embaralhar(fs.readFileSync(UHO, 'utf8').trim().split('\n'), sorteio(SEMENTE + 3));
  const juiz = abrirStockfish(), m = abrirMapinguari();
  const rival = abrirStockfish({ UCI_LimitStrength: 'true', UCI_Elo: 2700 });
  const { keyOf } = require(path.join(RAIZ, 'app', 'src', 'util.js'));
  for (let g = lerJsonl(PARTIDAS).length; Date.now() < fim; g++) {
    const inicio = aberturas[g % aberturas.length].split(' ').slice(0, 4).join(' ') + ' 0 1';
    const nosso = g % 2 ? 'b' : 'w';
    let fen = inicio, status = 0;
    const lances = [], vistas = new Map(), erros = [];
    let nossos = 0;
    while (lances.length < 160 && Date.now() < fim) {
      const chave = keyOf(fen);
      vistas.set(chave, (vistas.get(chave) || 0) + 1);
      if (vistas.get(chave) >= 3 || +fen.split(' ')[4] >= 100) break;
      let lance;
      if (fen.split(' ')[1] === nosso) {
        lance = await m.jogar('forte', fen, { history: { fen: inicio, moves: lances }, keepTt: 2 });
        const melhor = await juiz.avaliar(fen);
        const meu = lance === melhor.lance ? melhor : await juiz.avaliar(fen, lance);
        nossos++;
        if (melhor.chance - meu.chance >= QUEDA) {
          erros.push({ fen, lance, melhor: melhor.lance, antes: +melhor.chance.toFixed(3), depois: +meu.chance.toFixed(3) });
        }
      } else {
        lance = await rival.jogar(fen, 100);
      }
      const passo = m.core.step(fen, lance);
      lances.push(lance);
      fen = passo.fen; status = passo.status;
      if (status >= 2) break;
    }
    const r = { partida: g, inicio, nosso, lances: lances.join(' '), meios: lances.length, nossos, status, erros };
    fs.appendFileSync(PARTIDAS, JSON.stringify(r) + '\n');
    console.log(`partida ${g}: ${lances.length} meios-lances, ${erros.length} entregas em ${nossos} lances nossos`);
  }
  juiz.fechar(); rival.fechar();
}

export function taxa(acertos, n) {
  if (!n) return 'sem posições';
  // Intervalo de Wilson de 95%: não passa de 0 nem de 100, e vale com amostra pequena.
  const z = 1.96, p = acertos / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  const pct = (x) => Math.round(100 * Math.min(1, Math.max(0, x)));
  return `${pct(p)}% (${acertos}/${n}, IC ${pct(c - h)}-${pct(c + h)})`;
}

function resumo() {
  const rs = lerJsonl(RESULTADOS);
  const niveis = [...new Set(rs.map((r) => r.nivel))];
  const linha = (nome, filtro) => `- ${nome}: ataque ${taxa(filtro.filter((r) => r.atacou).length, filtro.length)}; defesa ${
    taxa(filtro.filter((r) => r.defendeu === true).length, filtro.filter((r) => r.defendeu !== null).length)}`;
  for (const nivel of niveis) {
    const doNivel = rs.filter((r) => r.nivel === nivel);
    const com = (temas) => doNivel.filter((r) => r.temas.split(' ').some((t) => temas.includes(t)));
    console.log(`\n## ${nivel}`);
    console.log(linha('tudo', doNivel));
    for (const [grupo, temas] of Object.entries(GRUPOS)) console.log(linha(`**${grupo}**`, com(temas)));
    for (const t of TEMAS) if (com([t]).length >= 8) console.log(linha(t, com([t])));
  }
  const ps = lerJsonl(PARTIDAS);
  if (ps.length) {
    const erros = ps.flatMap((p) => p.erros);
    console.log(`\n## partidas (Forte contra Stockfish 2700)\n- ${ps.length} partidas, ${erros.length} entregas em ${ps.reduce((s, p) => s + p.nossos, 0)} lances`);
    for (const e of erros) console.log(`- ${e.fen} | jogou ${e.lance}, melhor ${e.melhor} | ${Math.round(100 * e.antes)}% -> ${Math.round(100 * e.depois)}%`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  const opt = (nome, padrao) => { const i = args.indexOf(`--${nome}`); return i < 0 ? padrao : args[i + 1]; };
  const minutos = +opt('minutos', 20);
  if (cmd === 'preparar' && args[0]) await preparar(args[0]);
  else if (cmd === 'medir') await medir({ minutos, niveis: opt('niveis', 'casual,medio,forte').split(','), conjunto: opt('conjunto', 'ajuste'), errosDe: opt('erros-de') });
  else if (cmd === 'partidas') await partidas({ minutos });
  else if (cmd === 'resumo') resumo();
  else { console.log('uso: preparar <arquivo.csv.zst> | medir | partidas | resumo'); process.exit(2); }
}
