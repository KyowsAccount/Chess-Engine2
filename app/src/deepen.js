// Aprofundamento em segundo plano: enquanto a posição na tela não muda (você está pensando, ou o motor), a análise sobe
// um degrau de profundidade por vez, de DEEP.base até DEEP.max. Cada degrau é uma chamada curta ao motor, que mantém a
// tabela de transposição: dá para largar a posição entre uma chamada e outra, e o que já foi calculado é aproveitado.
// O descanso entre as chamadas dura o mesmo que a chamada (meio núcleo, em média), e cada posição tem um teto de tempo.

// settle curto: no motor contra motor a posição dura cerca de 1 s nos níveis mais rápidos.
const DEEP = { base: 12, max: 18, slice: 2000, settle: 400, budget: 12000 };

// analyze(pos, depth, movetime) -> linhas (ou null). hidden() e busy() dizem se é hora de esperar.
function makeDeepener({ analyze, hidden, busy, found, setTimer = setTimeout, clearTimer = clearTimeout, now = () => performance.now() }) {
  let pos = null, timer = null, running = false;
  const later = (ms) => { clearTimer(timer); timer = setTimer(step, ms); };

  async function step() {
    const p = pos;
    if (!p || running || hidden() || p.depth >= DEEP.max || p.spent >= DEEP.budget) return;
    if (busy()) return later(DEEP.settle);
    const depth = p.depth + 1, t0 = now();
    let lines = null;
    running = true;
    try { lines = await analyze(p, depth, DEEP.slice); } catch (e) { console.warn('aprofundamento:', e); }  // para nesta posição
    running = false;
    if (p !== pos) return later(DEEP.settle);      // a posição mudou durante a chamada: resultado descartado
    const ms = now() - t0;
    p.spent += ms;
    if (!lines || !lines.length) return;           // sem Stockfish, sem Worker ou sem lance legal
    if (lines.every((l) => l.depth >= depth)) {    // chegou ao degrau (cortada pelo tempo não chega, e o degrau se repete)
      p.depth = lines[0].score.type === 'mate' ? DEEP.max : depth;
      found(p, lines);
    } else if (ms < DEEP.slice / 2) return;        // voltou cedo sem chegar: o motor parou sozinho (mate), repetir não adianta
    later(ms);
  }

  return {
    // p = { key, depth?, ... } ou null. A mesma chave não recomeça; depth retoma de onde a posição já tinha chegado.
    look(p) {
      if (p && pos && p.key === pos.key) return;
      clearTimer(timer);
      pos = p && { ...p, depth: Math.max(DEEP.base, p.depth || 0), spent: 0 };
      if (pos) later(DEEP.settle);
    },
    wake() { if (pos) later(DEEP.settle); },      // a aba voltou a ficar visível
  };
}

if (typeof module !== 'undefined') module.exports = { DEEP, makeDeepener };
