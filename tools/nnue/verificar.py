"""Confere que o motor calcula o mesmo inteiro que esta conta independente, feita a partir dos bytes do arquivo (ADR 0005).

    python verificar.py rede.mnue caminho/do/chess_engine [dados.txt]

Com um arquivo de dados, usa 500 posições dele além das fixas. Sai com 1 se alguma avaliação divergir.
"""

import os
import struct
import subprocess
import sys

import numpy as np

from train import features, fnv1a

FIXED = [
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
    "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
    "4k3/pppppppp/8/8/8/8/QQQQQ3/QQQQK3 w - - 0 1",  # muitas damas: testa a saturação
    "qqqqk3/qqqqq3/8/8/8/8/PPPPPPPP/4K3 b - - 0 1",
]


def load(path):
    data = open(path, "rb").read()
    magic, version, inputs, n, qa, qb, scale = struct.unpack_from("<4sIIIiii", data)
    assert magic == b"MNUE" and version == 1 and inputs == 768, "cabecalho"
    assert struct.unpack_from("<Q", data, len(data) - 8)[0] == fnv1a(data[:-8]), "soma de verificacao"
    weights = np.frombuffer(data, "<i2", 768 * n, 28).reshape(768, n).astype(np.int64)
    bias = np.frombuffer(data, "<i2", n, 28 + 2 * 768 * n).astype(np.int64)
    head = np.frombuffer(data, "<i2", 2 * n, 28 + 2 * 769 * n).astype(np.int64)
    out_bias = struct.unpack_from("<i", data, 28 + 2 * 771 * n)[0]
    return weights, bias, head, out_bias, qa, qb, scale


def trunc_div(a, b):  # divisão do C++: para zero; "//" do Python arredonda para baixo
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b > 0) else -q


def evaluate(net, fen):
    weights, bias, head, out_bias, qa, qb, scale = net
    board, side = fen.split(" ")[:2]
    white = features(board)
    black = [((f // 384) ^ 1) * 384 + ((f % 384) ^ 56) for f in white]
    acc_w, acc_b = bias + weights[white].sum(0), bias + weights[black].sum(0)
    us, them = (acc_w, acc_b) if side == "w" else (acc_b, acc_w)
    x = np.concatenate([us, them]).clip(0, qa)
    total = int((x * x * head).sum())
    out = trunc_div((trunc_div(total, qa) + out_bias) * scale, qa * qb)
    return max(-20000, min(20000, out))


def main():
    net_path, engine = sys.argv[1], os.path.abspath(sys.argv[2])  # o CreateProcess não aceita "build/x.exe"
    fens = list(FIXED)
    if len(sys.argv) > 3:
        lines = [l for l in open(sys.argv[3], encoding="ascii") if not l.startswith("#")]
        fens += [l.split(" | ")[0] for l in lines[:: max(1, len(lines) // 500)]][:500]
    net = load(net_path)
    script = f"setoption name EvalFile value {net_path}\n" + "".join(f"position fen {f}\neval\n" for f in fens) + "quit\n"
    out = subprocess.run([engine], input=script, capture_output=True, text=True, timeout=300).stdout
    errors = [l for l in out.splitlines() if l.startswith("info string erro")]
    got = [int(l.split()[2]) for l in out.splitlines() if l.startswith("eval static")]
    if errors or len(got) != len(fens):
        print("o motor nao respondeu como esperado:", errors[:3], len(got), "de", len(fens))
        return 1
    bad = [(f, evaluate(net, f), g) for f, g in zip(fens, got) if evaluate(net, f) != g]
    print(f"{len(fens)} posicoes, {len(bad)} divergencias")
    for fen, expected, seen in bad[:5]:
        print(f"  {fen}: python={expected} motor={seen}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
