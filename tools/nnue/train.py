"""Treina a rede (768 -> N)x2 -> 1 e grava no formato do ADR 0005.

    python train.py prepare dados.npz autojogo1.txt [mais.txt ...]
    python train.py fit dados.npz rede.mnue [--n 128] [--epochs 30] [--wdl 0.4] [--seed 1] [--val fixo.npz] [--limit N]

Entrada: linhas "FEN | centipeões | resultado" (ADR 0003), do ponto de vista das brancas; resultado "?" = desconhecido.
"""

import argparse
import hashlib
import math
import struct
import time
from multiprocessing import Pool

import numpy as np

QA, QB = 255, 64
PAD = 768  # característica "nenhuma peça"
TYPES = {c: i for i, c in enumerate("PNBRQK")}
RESULTS = {"0.0": 0, "0.5": 1, "1.0": 2, "?": 3}
CLIP = 127 / QB  # pesos presos aqui cabem na quantização (ADR 0005)


def features(board):
    """Características ativas vistas pelas brancas: cor relativa*384 + tipo*64 + casa (a1 = 0)."""
    out = []
    square = 56
    for ch in board:
        if ch == "/":
            square -= 16
        elif ch.isdigit():
            square += int(ch)
        else:
            upper = ch.upper()
            out.append((0 if ch == upper else 384) + TYPES[upper] * 64 + square)
            square += 1
    return out


def parse_chunk(lines):
    n = len(lines)
    feats = np.full((n, 32), PAD, np.int16)
    stm = np.zeros(n, np.uint8)
    score = np.zeros(n, np.int16)
    result = np.zeros(n, np.uint8)
    key = np.zeros(n, np.uint64)
    count = 0
    for line in lines:
        if line.startswith("#"):
            continue
        fen, cp, res = line.rstrip("\n").split(" | ")
        board, side, castling, ep = fen.split(" ")[:4]
        active = features(board)
        feats[count, : len(active)] = active
        stm[count] = side == "b"
        score[count] = int(cp)
        result[count] = RESULTS[res]
        # determinístico: a chave é comparada entre arquivos preparados em execuções diferentes (--val)
        key[count] = int.from_bytes(hashlib.blake2b(f"{board} {side} {castling} {ep}".encode(), digest_size=8).digest(), "little")
        count += 1
    return feats[:count], stm[:count], score[:count], result[:count], key[:count]


def chunks(paths, size=100_000):
    for path in paths:
        with open(path, encoding="ascii") as f:
            block = []
            for line in f:
                if not line.endswith("\n"):
                    break  # última linha cortada por um processo interrompido
                block.append(line)
                if len(block) == size:
                    yield block
                    block = []
            if block:
                yield block


def prepare(out_path, paths):
    start = time.time()
    parts = []
    with Pool(6) as pool:
        for path in paths:  # a contagem por arquivo mostra geração interrompida ou mistura fora da cota
            done = list(pool.imap(parse_chunk, chunks([path])))
            print(f"{path}: {sum(len(p[1]) for p in done)} posicoes", flush=True)
            parts += done
    feats, stm, score, result, key = (np.concatenate([p[i] for p in parts]) for i in range(5))
    _, first = np.unique(key, return_index=True)
    keep = np.sort(first)  # mantém a ordem original: a validação é um trecho contínuo de partidas
    np.savez(out_path, feats=feats[keep], stm=stm[keep], score=score[keep], result=result[keep], key=key[keep])
    print(f"lidas={len(key)} unicas={len(keep)} em {time.time() - start:.0f}s -> {out_path}")


def fit_scale(score, result):
    """K que melhor prevê o resultado: p = 1 / (1 + 10^(-K*cp/400)). Devolve (K, SCALE) com p = sigmoid(cp/SCALE)."""
    known = result != 3
    x = score[known].astype(np.float64)
    y = result[known].astype(np.float64) / 2
    lo, hi = 0.1, 5.0
    for _ in range(60):
        a, b = lo + (hi - lo) / 3, hi - (hi - lo) / 3
        err = [np.mean((y - 1 / (1 + 10 ** (-k * x / 400))) ** 2) for k in (a, b)]
        lo, hi = (lo, b) if err[0] < err[1] else (a, hi)
    k = (lo + hi) / 2
    return k, round(400 / (k * math.log(10)))


def fnv1a(data):
    h = 0xCBF29CE484222325
    for byte in data:
        h = ((h ^ byte) * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return h


def export(path, weights, bias, out_weights, out_bias, scale):
    q = lambda a, s: np.round(a * s).astype("<i2")
    body = struct.pack("<4sIIIiii", b"MNUE", 1, 768, weights.shape[1], QA, QB, scale)
    body += q(weights, QA).tobytes() + q(bias, QA).tobytes() + q(out_weights, QB).tobytes()
    body += struct.pack("<i", round(out_bias * QA * QB))
    with open(path, "wb") as f:
        f.write(body + struct.pack("<Q", fnv1a(body)))


def fit(data_path, out_path, hidden, epochs, wdl, seed, batch, val_path=None, limit=None):
    import torch

    torch.manual_seed(seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    data = np.load(data_path)
    names = ("feats", "stm", "score", "result")
    arrays = {name: data[name][:limit] for name in names}
    if val_path:  # validação fixa, a mesma nos treinos que se quer comparar
        val = np.load(val_path)
        fresh = ~np.isin(data["key"][:limit], val["key"])  # posição de validação não entra no treino
        arrays = {name: arrays[name][fresh] for name in names}
        n_val = len(val["score"])
        arrays = {name: np.concatenate([arrays[name], val[name]]) for name in names}
    else:
        n_val = max(1, min(len(arrays["score"]) // 20, 500_000))
    total = len(arrays["score"])
    n_train = total - n_val
    score_np, result_np = arrays["score"], arrays["result"]
    k, scale = fit_scale(score_np[:n_train], result_np[:n_train])
    print(f"posicoes={total} treino={n_train} validacao={n_val} K={k:.3f} SCALE={scale} dispositivo={device}")

    # Na placa se couber (20 milhões de posições ocupam perto de 1,4 GB); numa placa pequena os dados ficam na memória do
    # computador e sobem um lote por vez.
    tamanho = sum(a.nbytes for a in arrays.values())
    onde = device if device == "cpu" or tamanho < 0.6 * torch.cuda.mem_get_info()[0] else "cpu"
    print(f"dados: {tamanho / 1e9:.2f} GB em {onde}")
    feats = torch.from_numpy(arrays["feats"]).to(onde)
    stm = torch.from_numpy(arrays["stm"]).to(onde).bool()
    score = torch.from_numpy(score_np).to(onde)
    result = torch.from_numpy(result_np).to(onde)

    # A mesma peça vista pelas pretas: troca a cor relativa e espelha a casa.
    mirror = torch.arange(769, device=device)
    mirror[:768] = ((mirror[:768] // 384) ^ 1) * 384 + ((mirror[:768] % 384) ^ 56)

    table = torch.nn.EmbeddingBag(769, hidden, mode="sum", padding_idx=PAD).to(device)
    torch.nn.init.uniform_(table.weight, -0.1, 0.1)
    with torch.no_grad():
        table.weight[PAD].zero_()
    bias = torch.nn.Parameter(torch.zeros(hidden, device=device))
    head = torch.nn.Linear(2 * hidden, 1).to(device)
    params = [table.weight, bias, head.weight, head.bias]
    opt = torch.optim.AdamW(params, lr=1e-3, weight_decay=0.01)
    sched = torch.optim.lr_scheduler.MultiStepLR(opt, [int(epochs * 0.6), int(epochs * 0.85)], gamma=0.1)

    def loss_of(idx):
        white = feats[idx].to(device).long()
        black_to_move = stm[idx].to(device)
        acc_w = table(white) + bias
        acc_b = table(mirror[white]) + bias
        flip = black_to_move.unsqueeze(1)
        x = torch.cat([torch.where(flip, acc_b, acc_w), torch.where(flip, acc_w, acc_b)], 1)
        y = head(x.clamp(0, 1).square()).squeeze(1)
        sign = 1.0 - 2.0 * black_to_move.float()
        target = torch.sigmoid(score[idx].to(device).float() * sign / scale)
        res = result[idx].to(device)
        outcome = res.float() / 2
        outcome = torch.where(black_to_move, 1 - outcome, outcome)
        target = torch.where(res == 3, target, (1 - wdl) * target + wdl * outcome)
        return ((torch.sigmoid(y) - target) ** 2).mean()

    val_idx = torch.arange(n_train, total, device=onde)
    for epoch in range(epochs):
        start = time.time()
        order = torch.randperm(n_train, device=onde)
        running = torch.zeros((), device=device)
        steps = max(1, n_train // batch)
        for step in range(steps):
            loss = loss_of(order[step * batch : (step + 1) * batch])
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            with torch.no_grad():
                for p in (table.weight, bias, head.weight):
                    p.clamp_(-CLIP, CLIP)
                table.weight[PAD].zero_()
            running += loss.detach()
        sched.step()
        with torch.no_grad():
            val = sum(loss_of(part).item() * len(part) for part in val_idx.split(batch)) / n_val
        print(f"epoca {epoch + 1}/{epochs} treino={running.item() / steps:.6f} validacao={val:.6f} "
              f"{time.time() - start:.1f}s", flush=True)

    with torch.no_grad():
        export(out_path, table.weight[:768].cpu().numpy(), bias.cpu().numpy(), head.weight[0].cpu().numpy(),
               head.bias.item(), scale)
    print(f"rede gravada em {out_path}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    pp = sub.add_parser("prepare")
    pp.add_argument("out")
    pp.add_argument("inputs", nargs="+")
    fp = sub.add_parser("fit")
    fp.add_argument("data")
    fp.add_argument("out")
    fp.add_argument("--n", type=int, default=128)
    fp.add_argument("--epochs", type=int, default=30)
    fp.add_argument("--wdl", type=float, default=0.4, help="peso do resultado da partida no alvo (0 a 1)")
    fp.add_argument("--seed", type=int, default=1)
    fp.add_argument("--batch", type=int, default=16384)
    fp.add_argument("--val", help="npz de validação fixa; sem ele, separa o fim dos dados")
    fp.add_argument("--limit", type=int, help="treina só com as primeiras N posições")
    args = ap.parse_args()
    if args.cmd == "prepare":
        prepare(args.out, args.inputs)
    else:
        fit(args.data, args.out, args.n, args.epochs, args.wdl, args.seed, args.batch, args.val, args.limit)
