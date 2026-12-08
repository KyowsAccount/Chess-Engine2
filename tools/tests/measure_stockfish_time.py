"""Mede, de fora, quanto tempo e que profundidade o Stockfish usa em UCI_Elo=1900 para cada
combinação de Move Overhead e relógio. Caixa-preta: só envia comandos UCI e cronometra.
Uso: python3 -I measure_stockfish_time.py [caminho-do-stockfish]   (padrão /usr/games/stockfish; ~2 min)
Deixe a máquina parada enquanto roda: o tempo medido depende da carga da CPU."""
import subprocess, time, statistics, sys

BINARY = sys.argv[1] if len(sys.argv) > 1 else "/usr/games/stockfish"

FENS = {
 "inicial": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
 "kiwipete": "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
 "pos6": "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10",
 "meio-jogo": "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9",
}
SETTINGS = [("overhead 10, 1000+20", 10, 1000, 20), ("overhead 50, 1000+20", 50, 1000, 20),
            ("overhead 20, 1000+20", 20, 1000, 20), ("overhead 20, 2000+30", 20, 2000, 30)]
REPS = 6

def run(overhead, base, inc, fen):
    p = subprocess.Popen([BINARY], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
    def send(s): p.stdin.write(s + "\n"); p.stdin.flush()
    send("uci")
    for l in p.stdout:
        if l.startswith("uciok"): break
    for o in (("Threads", 1), ("Hash", 16), ("Move Overhead", overhead), ("UCI_LimitStrength", "true"), ("UCI_Elo", 1900)):
        send(f"setoption name {o[0]} value {o[1]}")
    send("isready")
    for l in p.stdout:
        if l.startswith("readyok"): break
    send("ucinewgame"); send(f"position fen {fen}")
    t0 = time.perf_counter()
    send(f"go wtime {base} btime {base} winc {inc} binc {inc}")
    depth = 0
    for l in p.stdout:
        t = l.split()
        if t[:1] == ["info"] and "depth" in t and "score" in t: depth = int(t[t.index("depth") + 1])
        if l.startswith("bestmove"): break
    wall = (time.perf_counter() - t0) * 1000
    send("quit"); p.wait()
    return wall, depth

print(f"binário: {BINARY}")
print(f"{'configuração':<24} " + " ".join(f"{n:>22}" for n in FENS) + "   (mediana de %d: ms / profundidade final)" % REPS)
for name, ov, base, inc in SETTINGS:
    cells = []
    for fen in FENS.values():
        res = [run(ov, base, inc, fen) for _ in range(REPS)]
        cells.append(f"{statistics.median(w for w, _ in res):7.0f} ms / d{statistics.median(d for _, d in res):>4.0f}")
    print(f"{name:<24} " + " ".join(f"{c:>22}" for c in cells))
