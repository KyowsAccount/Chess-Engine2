"""Treinador e portão em dados minúsculos, na CPU (um minuto):  python tools/nnue/train_test.py MOTOR"""

import os
import random
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ENV = dict(os.environ, CUDA_VISIBLE_DEVICES="")  # na CPU o treino é repetível bit a bit
sys.path.insert(0, HERE)
failures = []


def check(name, ok, extra=""):
    print(f"OK    {name}" if ok else f"ERRO  {name} {extra}")
    if not ok:
        failures.append(name)


def positions(count, sign, seed):
    """Linhas "FEN | nota | resultado" em que a nota é o material vezes `sign`."""
    rng, lines = random.Random(seed), []
    for _ in range(count):
        squares = rng.sample(range(64), 8)
        board = ["1"] * 64
        board[squares[0]], board[squares[1]] = "K", "k"
        material = 0
        for square in squares[2:]:
            piece = rng.choice("QRBNPqrbnp")
            board[square] = piece
            value = {"p": 100, "n": 300, "b": 300, "r": 500, "q": 900}[piece.lower()]
            material += value if piece.isupper() else -value
        fen = "/".join("".join(board[i : i + 8]) for i in range(0, 64, 8))
        score = sign * material
        lines.append(f"{fen} w - - 0 1 | {score} | {'1.0' if score > 0 else '0.0' if score < 0 else '0.5'}")
    return "\n".join(lines) + "\n"


def run(*args):
    return subprocess.run([sys.executable, *args], capture_output=True, text=True, env=ENV, cwd=work, timeout=900)


def read(name):
    with open(os.path.join(work, name), "rb") as f:
        return f.read()


train = os.path.join(HERE, "train.py")
work = tempfile.mkdtemp(prefix="treino-")
for name, count, sign in (("a.txt", 4000, 1), ("b.txt", 1000, 1), ("v.txt", 500, -1)):
    with open(os.path.join(work, name), "w") as f:
        f.write(positions(count, sign, len(name) + count))
for npz, files in (("d.npz", ["a.txt", "b.txt"]), ("v.npz", ["v.txt"])):
    done = run(train, "prepare", npz, *files)
    check(f"prepare {npz}", done.returncode == 0, done.stderr[-300:])

fit = [train, "fit", "d.npz", "r.mnue", "--val", "v.npz", "--n", "4", "--epochs", "30", "--batch", "16"]
whole = run(*fit)
check("treino inteiro", whole.returncode == 0, whole.stderr[-300:])
check("diz com que dados e argumentos treinou", "dados=" in whole.stdout and "val=" in whole.stdout and "n=4" in whole.stdout)
check("fica com a melhor época, que aqui é a primeira", "melhor epoca 1/30" in whole.stdout, whole.stdout[-200:])
final = read("r.mnue")

again = run(*fit)
check("não grava por cima de uma rede pronta", again.returncode != 0 and read("r.mnue") == final)

# Morto depois da época 1: a rede no disco já é a melhor, e retomar chega ao mesmo arquivo.
part = [*fit[:3], "p.mnue", *fit[4:]]
child = subprocess.Popen([sys.executable, *part], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, env=ENV, cwd=work)
for line in child.stdout:
    if line.startswith("epoca 1/"):
        child.kill()
        break
child.wait()
check("parado no meio, a melhor rede já está no disco", os.path.exists(os.path.join(work, "p.mnue")) and read("p.mnue") == final)
resumed = run(*part, "--retomar")
check("retoma de onde parou", resumed.returncode == 0 and "retomando depois da epoca" in resumed.stdout, resumed.stderr[-300:])
check("retomado dá a mesma rede", os.path.exists(os.path.join(work, "p.mnue")) and read("p.mnue") == final)
last = [l for l in whole.stdout.splitlines() if l.startswith("epoca 30/")]
check("retomado dá o mesmo erro na última época",
      bool(last) and any(l.split(" ")[:4] == last[0].split(" ")[:4] for l in resumed.stdout.splitlines()), last)

import train as trainer  # noqa: E402

pick = trainer.sample(10000, 1000, 1)
check("--limit pega uma amostra de todas as fontes, não só do começo",
      len(pick) == 1000 and len(set(pick.tolist())) == 1000 and bool(np.all(np.diff(pick) > 0)) and 150 < int((pick >= 8000).sum()) < 250)

with open(os.path.join(work, "vazio.txt"), "w") as f:
    f.write("# so o cabecalho\n")
empty = run(os.path.join(HERE, "portao.py"), os.path.abspath(sys.argv[1]), "vazio.txt")
check("o portão não aprova validação vazia", empty.returncode != 0 and "nenhuma posicao" in empty.stderr, (empty.returncode, empty.stderr[-200:]))

print(f"\n{len(failures)} falha(s).")
sys.exit(1 if failures else 0)
