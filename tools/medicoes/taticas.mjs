// Mede ataque e defesa táticos do motor DO SITE (o WebAssembly embutido em docs/jogar.html), por nível e por tema.
// Posições: problemas do Lichess (CC0). Juiz: Stockfish 19, programa externo.
//
//   node tools/medicoes/taticas.mjs preparar <lichess_db_puzzle.csv.zst>   amostra por tema -> taticas/posicoes.tsv
//   node tools/medicoes/taticas.mjs medir --minutos 20 [--niveis casual,medio,forte] [--conjunto ajuste] [--erros-de forte]
//   node tools/medicoes/taticas.mjs exemplos <lichess_db_puzzle.csv.zst>   táticas sem tema no Lichess -> taticas/exemplos.tsv
//   node tools/medicoes/taticas.mjs medir --motor <exe> --nos 50000 --rotulo base   o programa do PC, com nós fixos
//   node tools/medicoes/taticas.mjs partidas --minutos 10                  Forte joga; o juiz marca os lances que entregam
//   node tools/medicoes/taticas.mjs mates --motor <exe> --nos 20000         dá mate com rei e dama / torre / dois bispos?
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
import { RAIZ, carregarCore, motivos } from './motivos.mjs';

const require = createRequire(import.meta.url);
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
// Do artigo, o que o Lichess não marca (motivos.mjs) e os temas que ficaram fora da primeira amostra.
// Sobrecarga não tem regra própria: o Lichess a conta em "deflection" e "interference".
const SEM_TEMA = ['moinho', 'sacrifício de dama', 'sacrifício de troca', 'desesperado', 'simplificação',
  'mate apoiado', 'mate coordenado', 'afogamento', 'xeque perpétuo'];
const EXTRAS = ['mateIn4', 'mateIn5', 'queensideAttack'];
const EXEMPLOS = path.join(DIR, 'exemplos.tsv');
const COMPOSTAS = path.join(DIR, 'compostas.tsv');  // afogamento e perpétuo (compostas.mjs); lances "- m"
const CACHE_JUIZ = path.join(RAIZ, 'build', 'juiz-taticas.jsonl');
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

// Lê o banco e entrega cada problema bem avaliado (menos solução duvidosa e menos tema errado). `usar` devolve true
// quando já tem o que queria. O banco vem ordenado pelo id, que é sorteado: um download interrompido ainda é uma
// amostra ao acaso.
async function lerBanco(arquivo, usar) {
  const entrada = fs.createReadStream(arquivo).pipe(zlib.createZstdDecompress());
  let cabecalho = null, total = 0, ultimo = '', anterior = null, chega = false;
  const linha = (l) => {
    const c = l.split(',');
    if (!cabecalho) { cabecalho = c; return; }
    const p = Object.fromEntries(cabecalho.map((nome, i) => [nome, c[i]]));
    total++;
    ultimo = p.PuzzleId;
    if (+p.Popularity >= 85 && +p.NbPlays >= 500 && +p.RatingDeviation <= 90) chega = usar(p) === true;
  };
  try {
    for await (const l of readline.createInterface({ input: entrada, crlfDelay: Infinity })) {
      if (anterior !== null) linha(anterior);
      anterior = l;
      if (chega) return total;
    }
    linha(anterior);
  } catch (e) {
    if (!/unexpected end of file/.test(e.message)) throw e;
    console.log(`arquivo incompleto: li até o id ${ultimo} (a última linha, cortada, ficou de fora)`);
  }
  return total;
}

// Táticas que o Lichess não marca: os primeiros problemas em que a regra de motivos.mjs reconhece o padrão.
async function exemplos(arquivo) {
  const core = carregarCore();
  const achados = new Map([...SEM_TEMA, ...EXTRAS].map((t) => [t, []]));
  // Só roda a regra onde ela pode dar verdadeiro, para não narrar 300 mil soluções.
  const candidato = {
    moinho: (t, n) => t.includes('discoveredCheck') && n >= 5,
    'sacrifício de dama': (t) => t.includes('sacrifice'), 'sacrifício de troca': (t) => t.includes('sacrifice'),
    desesperado: (t, n) => n >= 3, 'simplificação': (t, n) => t.includes('endgame') && n >= 3,
    'mate apoiado': (t) => t.includes('mate'), 'mate coordenado': (t) => t.includes('mate'),
    afogamento: (t) => t.includes('equality'), 'xeque perpétuo': (t, n) => t.includes('equality') && n >= 5,
  };
  const usados = new Set();
  const total = await lerBanco(arquivo, (p) => {
    const temas = p.Themes.split(' '), lances = p.Moves.split(' ');
    const falta = [...achados].filter(([, r]) => r.length < POR_TEMA).map(([t]) => t);
    if (!falta.length) return true;
    const quero = falta.filter((t) => (candidato[t] ? candidato[t](temas, lances.length - 1) : temas.includes(t)));
    if (!quero.length || usados.has(p.PuzzleId)) return false;
    let vistos = [];
    if (quero.some((t) => candidato[t])) {
      const passo = core.step(p.FEN, lances[0]);
      vistos = passo ? motivos(passo.fen, lances.slice(1)) : [];
    }
    const meus = quero.filter((t) => (candidato[t] ? vistos.includes(t) : true));
    if (!meus.length) return false;
    usados.add(p.PuzzleId);
    for (const t of meus) achados.get(t).push({ p, temas: [...new Set([...temas, ...vistos])] });
    return false;
  });
  const linhas = [], ja = new Set();
  for (const [tema, r] of achados) {
    let k = 0;
    for (const { p, temas } of r) {
      if (ja.has(p.PuzzleId)) continue;
      ja.add(p.PuzzleId);
      linhas.push([k++ % 2 ? 'conferencia' : 'ajuste', tema, p.PuzzleId, p.Rating, p.FEN, p.Moves, temas.join('|')].join('\t'));
    }
    console.log(`${tema}: ${r.length}`);
  }
  fs.writeFileSync(EXEMPLOS, ['conjunto\ttema_amostra\tid\trating\tfen\tlances\ttemas', ...linhas].join('\n') + '\n');
  console.log(`${total} problemas lidos; ${linhas.length} exemplos em ${path.relative(RAIZ, EXEMPLOS)}`);
}

async function preparar(arquivo) {
  const rng = sorteio(SEMENTE);
  const amostra = new Map(TEMAS.map((t) => [t, []]));
  const vistos = new Map(TEMAS.map((t) => [t, 0]));
  const total = await lerBanco(arquivo, (p) => {
    for (const t of p.Themes.split(' ')) {
      const r = amostra.get(t);
      if (!r) continue;
      const n = vistos.get(t) + 1;  // amostragem por reservatório
      vistos.set(t, n);
      if (r.length < POR_TEMA) r.push(p);
      else { const j = Math.floor(rng() * n); if (j < POR_TEMA) r[j] = p; }
    }
  });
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
  // posicoes.tsv separa os temas por espaço (como o Lichess); os outros por |, porque há nomes com espaço.
  const ler = (arq, separador) => {
    if (!fs.existsSync(arq)) return [];
    const [cab, ...linhas] = fs.readFileSync(arq, 'utf8').trim().split('\n');
    const nomes = cab.split('\t');
    return linhas.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [nomes[i], v])))
      .map((p) => ({ ...p, temas: p.temas.split(separador) }));
  };
  const todas = new Map();
  for (const p of [...ler(POSICOES, ' '), ...ler(EXEMPLOS, '|'), ...ler(COMPOSTAS, '|')]) {
    const { temas } = p;
    const antiga = todas.get(p.id);
    if (antiga) antiga.temas = [...new Set([...antiga.temas, ...temas])];
    else todas.set(p.id, { ...p, temas });
  }
  return [...todas.values()];
}

// Um motor por UCI (o Stockfish juiz ou o Mapinguari do PC): uma busca por vez, com a tabela limpa antes.
function abrirUci(caminho, opcoes = {}) {
  const p = spawn(caminho, [], { stdio: ['pipe', 'pipe', 'inherit'] });
  p.on('error', (e) => { console.error(`não consegui abrir ${caminho}: ${e.message}`); process.exit(1); });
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
    buscar,
    jogar: async (fen, ms) => (await buscar(fen, `go movetime ${ms}`)).move,
    fechar: () => { enviar('quit'); p.stdin.end(); },
  };
}

// O juiz guarda o que já julgou (em build/, fora do git): medir outra versão do motor não repete o trabalho.
function abrirJuiz() {
  const sf = abrirUci(STOCKFISH);
  const cache = new Map(lerJsonl(CACHE_JUIZ).map((r) => [r.k, r.v]));
  fs.mkdirSync(path.dirname(CACHE_JUIZ), { recursive: true });
  return {
    avaliar: async (fen, lance) => {
      const k = `${NOS_JUIZ}|${fen}|${lance || ''}`;
      if (cache.has(k)) return cache.get(k);
      const r = await sf.buscar(fen, `go nodes ${NOS_JUIZ}${lance ? ` searchmoves ${lance}` : ''}`);
      const v = { lance: r.move, chance: chance(r.score || { type: 'cp', value: 0 }) };
      cache.set(k, v);
      fs.appendFileSync(CACHE_JUIZ, JSON.stringify({ k, v }) + '\n');
      return v;
    },
    fechar: sf.fechar,
  };
}

// O motor do site: o mesmo WebAssembly que a página publicada carrega, e a mesma escolha de lance por nível.
function abrirMapinguari() {
  const { LEVELS, chooseEngineMove } = require(path.join(RAIZ, 'app', 'src', 'levels.js'));
  const core = carregarCore();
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

async function medir({ minutos, niveis, conjunto, errosDe, motor, nos, rotulo, saida }) {
  const fim = Date.now() + minutos * 60000;
  const RESULTADOS_AQUI = saida || RESULTADOS;
  const antes = lerJsonl(RESULTADOS_AQUI);
  const feitos = new Set(antes.map((r) => `${r.id}|${r.nivel}`));
  const errados = new Set(antes.filter((r) => r.nivel === errosDe && (!r.atacou || r.defendeu === false)).map((r) => r.id));
  const posicoes = embaralhar(lerPosicoes().filter((p) => p.conjunto === conjunto && (!errosDe || errados.has(p.id))), sorteio(SEMENTE + 2));
  const juiz = abrirJuiz(), m = abrirMapinguari();
  const pc = motor ? abrirUci(path.resolve(motor)) : null;
  if (pc) niveis = [rotulo];
  let n = 0;
  for (const p of posicoes) {
    if (Date.now() >= fim) break;
    const [primeiro, solucao] = p.lances.split(' ');
    const composta = primeiro === '-';  // sem lance anterior do adversário: só há ataque
    const depois = composta ? p.fen : m.core.step(p.fen, primeiro).fen;
    let melhor = null, doProblema = null;  // o juiz só é chamado se algum nível ainda falta
    for (const nivel of niveis) {
      if (feitos.has(`${p.id}|${nivel}`)) continue;
      if (!composta) {
        melhor ||= await juiz.avaliar(p.fen);
        doProblema ||= await juiz.avaliar(p.fen, primeiro);
      }
      const lance = async (fen) => {
        if (pc) return (await pc.buscar(fen, `go nodes ${nos}`)).move;
        return nivel === 'sf' ? (await juiz.avaliar(fen)).lance : m.jogar(nivel, fen);
      };
      const ataque = await lance(depois);
      // A sequência inteira: a cada vez de quem resolve, o lance da solução (ou um mate na hora).
      let completou = true, fen = depois, jogado = ataque;
      const linha = p.lances.split(' ').slice(1);
      for (let i = 0; completou && i < linha.length; i += 2) {
        if (i > 0) jogado = await lance(fen);
        const deuMate = m.core.step(fen, jogado)?.status === 2;
        completou = jogado === linha[i] || deuMate;
        if (!completou || deuMate) break;
        fen = m.core.step(fen, linha[i]).fen;
        if (i + 1 < linha.length) fen = m.core.step(fen, linha[i + 1]).fen;
      }
      const r = { id: p.id, nivel, conjunto, temas: p.temas, rating: +p.rating, ataque, completou,
        atacou: ataque === solucao || m.core.step(depois, ataque).status === 2, defesa: null, defendeu: null };
      if (!composta && melhor.chance - doProblema.chance >= QUEDA) {
        r.defesa = await lance(p.fen);
        const meu = r.defesa === melhor.lance ? melhor : await juiz.avaliar(p.fen, r.defesa);
        r.queda = +(melhor.chance - meu.chance).toFixed(3);
        r.defendeu = r.queda < QUEDA;
      }
      fs.appendFileSync(RESULTADOS_AQUI, JSON.stringify(r) + '\n');
    }
    n++;
    if (n % 100 === 0) console.log(`${n}/${posicoes.length} posições, faltam ${Math.round((fim - Date.now()) / 60000)} min`);
  }
  juiz.fechar(); pc?.fechar();
  console.log(`fim: ${n}/${posicoes.length} posições percorridas`);
}

// O Forte joga partidas inteiras; o juiz marca cada lance dele que entrega >= QUEDA. A tabela não é zerada entre lances
// (keep_tt = 2), como no app quando o motor pensou na vez do adversário.
async function partidas({ minutos }) {
  const fim = Date.now() + minutos * 60000;
  const aberturas = embaralhar(fs.readFileSync(UHO, 'utf8').trim().split('\n'), sorteio(SEMENTE + 3));
  const juiz = abrirJuiz(), m = abrirMapinguari();
  const rival = abrirUci(STOCKFISH, { UCI_LimitStrength: 'true', UCI_Elo: 2700 });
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

// Mates básicos do artigo (rei e dama, torre ou dois bispos contra o rei): o motor joga contra o Stockfish, que
// defende. Vale se der mate antes dos 50 lances e sem repetir a posição três vezes.
async function mates({ motor, nos }) {
  const rng = sorteio(SEMENTE + 4), core = carregarCore();
  const pc = abrirUci(path.resolve(motor)), sf = abrirUci(STOCKFISH);
  const { keyOf } = require(path.join(RAIZ, 'app', 'src', 'util.js'));
  const casa = () => Math.floor(rng() * 64);
  const claro = (q) => (q % 8 + (q >> 3)) % 2;
  const fenDe = (pecas) => {
    const filas = [];
    for (let y = 7; y >= 0; y--) {
      let f = '', vazias = 0;
      for (let x = 0; x < 8; x++) {
        const c = pecas.get(8 * y + x);
        if (!c) vazias++;
        else { f += (vazias || '') + c; vazias = 0; }
      }
      filas.push(f + (vazias || ''));
    }
    return `${filas.join('/')} w - - 0 1`;
  };
  for (const [nome, minhas] of [['rei e dama', ['Q']], ['rei e torre', ['R']], ['rei e dois bispos', ['B', 'B']]]) {
    let feitos = 0, total = 0, lancesSomados = 0;
    const falhas = {};
    while (total < 20) {
      const casas = [casa(), casa(), ...minhas.map(casa)];
      const bisposDaMesmaCor = minhas[1] === 'B' && claro(casas[2]) === claro(casas[3]);
      if (new Set(casas).size < casas.length || bisposDaMesmaCor) continue;
      let fen = fenDe(new Map(casas.map((q, i) => [q, ['K', 'k', ...minhas][i]])));
      const inicio = core.legal(fen);
      if (!inicio || !inicio.moves.length) continue;
      total++;
      const vistas = new Map(), primeira = fen, lances = [];
      let motivo = '50 lances';
      for (let i = 0; i < 100; i++) {
        const brancas = fen.split(' ')[1] === 'w';
        // Com os lances anteriores: sem eles o motor não vê que está repetindo.
        const posicao = lances.length ? `${primeira} moves ${lances.join(' ')}` : primeira;
        const lance = (await (brancas ? pc : sf).buscar(posicao, `go nodes ${nos}`)).move;
        const passo = core.step(fen, lance);
        if (!passo) { motivo = 'sem lance'; break; }
        lances.push(lance);
        fen = passo.fen;
        if (passo.status === 2 && brancas) { feitos++; lancesSomados += Math.ceil((i + 1) / 2); motivo = ''; break; }
        if (passo.status >= 2) { motivo = passo.status === 3 ? 'afogou' : 'material insuficiente'; break; }
        const k = keyOf(fen);
        vistas.set(k, (vistas.get(k) || 0) + 1);
        if (vistas.get(k) >= 3) { motivo = 'repetiu'; break; }
      }
      if (motivo) falhas[motivo] = (falhas[motivo] || 0) + 1;
    }
    console.log(`${nome}: deu mate em ${feitos} de ${total}${feitos ? `, em média ${(lancesSomados / feitos).toFixed(0)} lances` : ''} ${JSON.stringify(falhas)}`);
  }
  pc.fechar(); sf.fechar();
}

export function taxa(acertos, n) {
  if (!n) return 'sem posições';
  // Intervalo de Wilson de 95%: não passa de 0 nem de 100, e vale com amostra pequena.
  const z = 1.96, p = acertos / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  const pct = (x) => Math.round(100 * Math.min(1, Math.max(0, x)));
  return `${pct(p)}% (${acertos}/${n}, IC ${pct(c - h)}-${pct(c + h)})`;
}

function resumo(arquivo) {
  const rs = lerJsonl(arquivo || RESULTADOS).map((r) => ({ ...r, temas: Array.isArray(r.temas) ? r.temas : r.temas.split(' ') }));
  const niveis = [...new Set(rs.map((r) => r.nivel))];
  const linha = (nome, filtro) => {
    const inteiras = filtro.filter((r) => r.completou !== undefined);
    return `- ${nome}: ataque ${taxa(filtro.filter((r) => r.atacou).length, filtro.length)}; defesa ${
      taxa(filtro.filter((r) => r.defendeu === true).length, filtro.filter((r) => r.defendeu !== null).length)}${
      inteiras.length ? `; sequência inteira ${taxa(inteiras.filter((r) => r.completou).length, inteiras.length)}` : ''}`;
  };
  for (const nivel of niveis) {
    const doNivel = rs.filter((r) => r.nivel === nivel);
    const com = (temas) => doNivel.filter((r) => r.temas.some((t) => temas.includes(t)));
    console.log(`\n## ${nivel}`);
    console.log(linha('tudo', doNivel));
    for (const [grupo, temas] of Object.entries(GRUPOS)) console.log(linha(`**${grupo}**`, com(temas)));
    for (const t of [...TEMAS, ...SEM_TEMA, ...EXTRAS]) if (com([t]).length >= 4) console.log(linha(t, com([t])));
  }
  const ps = arquivo ? [] : lerJsonl(PARTIDAS);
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
  else if (cmd === 'exemplos' && args[0]) await exemplos(args[0]);
  else if (cmd === 'medir') {
    await medir({ minutos, niveis: opt('niveis', 'casual,medio,forte').split(','), conjunto: opt('conjunto', 'ajuste'),
      errosDe: opt('erros-de'), motor: opt('motor'), nos: +opt('nos', 50000), rotulo: opt('rotulo', 'pc'), saida: opt('saida') });
  }
  else if (cmd === 'partidas') await partidas({ minutos });
  else if (cmd === 'mates') await mates({ motor: opt('motor'), nos: +opt('nos', 20000) });
  else if (cmd === 'resumo') resumo(opt('saida'));
  else { console.log('uso: preparar <arquivo.csv.zst> | exemplos <arquivo.csv.zst> | medir | partidas | resumo'); process.exit(2); }
}
