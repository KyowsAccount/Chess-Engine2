// Fala com o motor por Web Workers (a busca nunca trava a tela). Há dois motores independentes:
//  - "regras": respostas rápidas (lances legais, aplicar lance);
//  - "análise": buscas demoradas, com fila e prioridade (a jogada do motor passa na frente dos rótulos).
// Se o navegador não deixar criar Workers, ou o Worker falhar ao carregar (por exemplo por file:// em
// alguns navegadores) ou não responder em 5 s, o motor passa a rodar na própria página: a tela pode
// engasgar durante uma busca longa, mas o app continua funcionando.

class EngineClient {
  constructor(b64) {
    this.b64 = b64;
    this.start();
  }

  start() {
    this.queue = [];
    this.busy = false;
    this.closed = false;
    this.generation = (this.generation || 0) + 1;
    this.inited = false;
    clearTimeout(this.watchdog);
    try {
      if (this.forceInline) throw new Error('sem worker');
      const src = WORKER_SOURCE + '\nself.onmessage=(e)=>{const{id,fn,args}=e.data;try{' +
        'const r=fn==="init"?(core=makeCore(args[0]),true):core[fn](...args);self.postMessage({id,r});}' +
        'catch(err){self.postMessage({id,error:String(err&&err.stack||err)});}};let core=null;';
      this.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(this.url);
      this.worker = w;
      // Eventos de um Worker que já foi abandonado (reinício ou queda para o modo sem worker) são ignorados.
      w.onmessage = (e) => { if (this.worker === w) this.done(e.data); };
      w.onerror = (e) => { if (this.worker === w) this.fail(e.message || 'erro no worker'); };
      this.inline = null;
      this.watchdog = setTimeout(() => { if (!this.inited && this.worker) this.toInline(); }, 5000);
    } catch (err) {
      this.worker = null;
      this.inline = null;  // criado sob demanda em pump()
    }
    this.ready = this.call('init', [this.b64], 0);
  }

  // Encerra o Worker: o que estava na fila ou em andamento volta como null.
  close() {
    for (const task of this.queue) task.resolve(null);
    if (this.current) this.current.resolve(null);
    clearTimeout(this.watchdog);
    if (this.worker) { this.worker.terminate(); URL.revokeObjectURL(this.url); }
    this.worker = null; this.current = null; this.queue = []; this.busy = false; this.closed = true;
  }

  // Descarta o que está na fila e recomeça com um motor novo (usado em "nova partida").
  restart() { this.close(); this.start(); }

  // Abandona o Worker e roda o motor na própria página; a tarefa em andamento recomeça nesse modo.
  toInline() {
    this.forceInline = true;
    clearTimeout(this.watchdog);
    if (this.worker) { try { this.worker.terminate(); URL.revokeObjectURL(this.url); } catch (e) { /* já morto */ } }
    this.worker = null;
    const task = this.current;
    this.current = null;
    this.busy = false;
    if (task) this.queue.unshift(task);
    this.pump();
  }

  // priority: 0 normal, 1 passa na frente.
  call(fn, args, priority = 0) {
    if (this.closed) return Promise.resolve(null);  // pedido atrasado para um motor já dispensado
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
      const task = this.current;
      setTimeout(() => {
        if (this.current !== task) return;  // o motor foi reiniciado enquanto o pedido esperava
        try {
          if (fn === 'init') this.inline = makeCore(args[0]);
          this.done({ id: 1, r: fn === 'init' ? true : this.inline[fn](...args) });
        } catch (err) { this.done({ id: 1, error: String(err) }); }
      }, 0);
    }
  }

  done(msg) {
    const task = this.current;
    if (task && task.fn === 'init' && this.worker && !this.inited && msg.error) return this.toInline();  // worker não conseguiu iniciar o motor
    if (task && task.fn === 'init' && !msg.error) { this.inited = true; clearTimeout(this.watchdog); }
    this.current = null;
    this.busy = false;
    if (task) (msg.error ? task.reject(new Error(msg.error)) : task.resolve(msg.r));
    this.pump();
  }

  fail(message) {
    if (this.worker && !this.inited) return this.toInline();  // falhou ao carregar: cai para o modo sem worker
    const task = this.current;
    this.current = null;
    this.busy = false;
    if (task) task.reject(new Error(message));
    this.pump();
  }

  async legal(fen) { await this.ready; return this.call('legal', [fen], 2); }
  async step(fen, uci) { await this.ready; return this.call('step', [fen, uci], 2); }
  async material(fen) { await this.ready; return this.call('material', [fen], 2); }
  async analyze(fen, depth, movetime, multipv, priority = 0, history = null, keepTt = false) {
    await this.ready;
    return this.call('analyze', [fen, depth, movetime, multipv, history, keepTt], priority);
  }
}
