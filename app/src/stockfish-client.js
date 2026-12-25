// Stockfish 19 (versão lite, WebAssembly) em um Web Worker. Só existe no site: os arquivos ficam na pasta stockfish/ ao lado
// de jogar.html (licença GPL-3.0, ver stockfish/LEIAME.md). O xadrez.html baixado não os tem; aí o `ready` vira false, em
// silêncio, e o app simplesmente não oferece o Stockfish.
//
// Fala UCI por postMessage, uma busca por vez, em fila. Devolve as linhas no mesmo formato do EngineClient
// ({ multipv, depth, score: { type, value }, pv }), com a nota do ponto de vista de quem joga, como no UCI.
// Para jogar e analisar use DUAS instâncias: jogar liga UCI_LimitStrength, e isso não pode vazar para a análise.

const STOCKFISH_URL = 'stockfish/stockfish-19-lite-single.js';

// Uma linha "info ..." do UCI -> { multipv, depth, score, nodes, ms, pv }; null se não for uma linha de busca com lance.
function parseInfo(line) {
  const t = line.trim().split(/\s+/);
  if (t[0] !== 'info') return null;
  const r = { multipv: 1 };
  for (let i = 1; i < t.length; i++) {
    if (t[i] === 'depth') r.depth = +t[++i];
    else if (t[i] === 'multipv') r.multipv = +t[++i];
    else if (t[i] === 'score') { r.score = { type: t[++i], value: +t[++i] }; if (/^(lower|upper)bound$/.test(t[i + 1] || '')) i++; }
    else if (t[i] === 'nodes') r.nodes = +t[++i];
    else if (t[i] === 'time') r.ms = +t[++i];
    else if (t[i] === 'pv') { r.pv = t.slice(i + 1); break; }
  }
  return r.depth !== undefined && r.score && r.pv && r.pv.length ? r : null;
}

class StockfishClient {
  // handshakeMs: quanto esperar pelo "uciok" antes de desistir. Sem o .js ou em file:// a falha vem na hora (onerror ou
  // exceção); sem o .wasm só no fim do prazo. O prazo longo é para os 1,8 MB em rede lenta: com 8 s o Stockfish sumia.
  constructor(url = STOCKFISH_URL, handshakeMs = 90000) {
    this.url = url; this.handshakeMs = handshakeMs; this.generation = 0;
    this.start();
  }

  start() {
    this.generation++;
    this.onLine = null; this.cancel = null; this.queue = Promise.resolve();
    this.ready = new Promise((resolve) => {
      let w, ok = false;
      const finish = (v) => {
        if (ok) return;
        clearTimeout(timer);
        if (!v) { try { w && w.terminate(); } catch (e) { /* já morto */ } if (this.worker === w) this.worker = null; }
        ok = v; resolve(v);
      };
      const timer = setTimeout(() => finish(false), this.handshakeMs);
      try { w = new Worker(this.url); } catch (e) { return finish(false); }  // file:// ou sem Worker
      this.worker = w;
      w.onmessage = (e) => {
        if (this.worker !== w) return;
        const line = String(e.data);
        if (!ok && /^uciok/.test(line)) finish(true);
        else if (this.onLine) this.onLine(line);
      };
      // Morreu depois de pronto (falta de memória, por exemplo): recomeça, e a busca pendente volta como null.
      w.onerror = () => { if (!ok) finish(false); else if (this.worker === w) this.restart(); };
      w.postMessage('uci');
    });
  }

  // Encerra o Stockfish: o que estava na fila ou em andamento volta como null.
  close() {
    this.generation++;
    if (this.cancel) this.cancel();
    if (this.worker) { try { this.worker.terminate(); } catch (e) { /* já morto */ } this.worker = null; }
  }

  // Recomeça com um Stockfish novo (nova partida).
  restart() { this.close(); this.start(); }

  // setup: comandos UCI antes do "go". Resolve { lines, best } ou null (cancelada, ou Stockfish ausente).
  search(setup, go) {
    const gen = this.generation;
    const job = this.queue.then(async () => {
      if (gen !== this.generation || !(await this.ready) || gen !== this.generation || !this.worker) return null;
      return new Promise((resolve) => {
        const byPv = new Map();
        this.cancel = () => { this.onLine = null; this.cancel = null; resolve(null); };
        this.onLine = (line) => {
          const info = parseInfo(line);
          if (info) byPv.set(info.multipv, info);
          else if (/^bestmove/.test(line)) {
            this.onLine = null; this.cancel = null;
            resolve({ lines: [...byPv.values()].sort((a, b) => a.multipv - b.multipv), best: line.split(/\s+/)[1] });
          }
        };
        for (const c of setup) this.worker.postMessage(c);
        this.worker.postMessage(go);
      });
    });
    this.queue = job.catch(() => null);
    return job;
  }

  // Mesma assinatura do EngineClient.analyze (a prioridade não se aplica: a fila é só desta instância).
  async analyze(fen, depth, movetime, multipv, history = null) {
    const r = await this.search([`setoption name MultiPV value ${multipv || 1}`,
      history && history.moves.length ? `position fen ${history.fen} moves ${history.moves.join(' ')}` : `position fen ${fen}`],
      ['go', depth && `depth ${depth}`, movetime && `movetime ${movetime}`].filter(Boolean).join(' '));
    return r && r.lines.length ? r.lines : null;
  }

  // Jogar: com uciElo, o Stockfish limita a própria força a esse Elo; sem ele, joga sem limite.
  async play(fen, { uciElo, movetime }, history = null) {
    const limit = uciElo ? ['setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${uciElo}`]
      : ['setoption name UCI_LimitStrength value false'];
    const r = await this.search([...limit, 'setoption name MultiPV value 1',
      history && history.moves.length ? `position fen ${history.fen} moves ${history.moves.join(' ')}` : `position fen ${fen}`], `go movetime ${movetime}`);
    return r && r.best && r.best !== '(none)' ? r.best : null;
  }
}

if (typeof module !== 'undefined') module.exports = { parseInfo, StockfishClient, STOCKFISH_URL };
