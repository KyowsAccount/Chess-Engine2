// Fala com o motor por Web Workers (a busca nunca trava a tela). Há dois motores independentes:
//  - "regras": respostas rápidas (lances legais, aplicar lance);
//  - "análise": buscas demoradas, com fila e prioridade (a jogada do motor passa na frente dos rótulos).
// Se o navegador não deixar criar Workers, cai para o modo sem worker (a tela pode engasgar durante a busca).

class EngineClient {
  constructor(b64) {
    this.b64 = b64;
    this.start();
  }

  start() {
    this.queue = [];
    this.busy = false;
    this.generation = (this.generation || 0) + 1;
    try {
      const src = WORKER_SOURCE + '\nself.onmessage=(e)=>{const{id,fn,args}=e.data;try{' +
        'const r=fn==="init"?(core=makeCore(args[0]),true):core[fn](...args);self.postMessage({id,r});}' +
        'catch(err){self.postMessage({id,error:String(err&&err.stack||err)});}};let core=null;';
      this.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      this.worker = new Worker(this.url);
      this.worker.onmessage = (e) => this.done(e.data);
      this.worker.onerror = (e) => this.fail(e.message || 'erro no worker');
      this.inline = null;
    } catch (err) {
      this.worker = null;
      this.inline = null;  // criado sob demanda em run()
    }
    this.ready = this.call('init', [this.b64], 0);
  }

  // Descarta o que está na fila e recomeça com um motor novo (usado em "nova partida").
  restart() {
    for (const task of this.queue) task.resolve(null);
    if (this.current) this.current.resolve(null);
    if (this.worker) { this.worker.terminate(); URL.revokeObjectURL(this.url); }
    this.current = null;
    this.start();
  }

  // priority: 0 normal, 1 passa na frente.
  call(fn, args, priority = 0) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, args, priority, resolve, reject, generation: this.generation });
      this.pump();
    });
  }

  pump() {
    if (this.busy || !this.queue.length) return;
    let best = 0;
    this.queue.forEach((t, i) => { if (t.priority > this.queue[best].priority) best = i; });
    this.current = this.queue.splice(best, 1)[0];
    this.busy = true;
    const { fn, args } = this.current;
    if (this.worker) {
      this.worker.postMessage({ id: 1, fn, args });
    } else {
      setTimeout(() => {
        try {
          if (fn === 'init') this.inline = makeCore(args[0]);
          this.done({ id: 1, r: fn === 'init' ? true : this.inline[fn](...args) });
        } catch (err) { this.done({ id: 1, error: String(err) }); }
      }, 0);
    }
  }

  done(msg) {
    const task = this.current;
    this.current = null;
    this.busy = false;
    if (task) (msg.error ? task.reject(new Error(msg.error)) : task.resolve(msg.r));
    this.pump();
  }

  fail(message) {
    const task = this.current;
    this.current = null;
    this.busy = false;
    if (task) task.reject(new Error(message));
    this.pump();
  }

  async legal(fen) { await this.ready; return this.call('legal', [fen], 2); }
  async step(fen, uci) { await this.ready; return this.call('step', [fen, uci], 2); }
  async material(fen) { await this.ready; return this.call('material', [fen], 2); }
  async buildBook(lines, startFen) { await this.ready; return this.call('buildBook', [lines, startFen], 2); }
  async analyze(fen, depth, movetime, multipv, priority = 0) {
    await this.ready;
    return this.call('analyze', [fen, depth, movetime, multipv], priority);
  }
}
