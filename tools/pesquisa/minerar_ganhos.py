#!/usr/bin/env python3
"""Minera os ganhos de Elo MEDIDOS (SPRT) que as engines abertas gravam nas mensagens de commit.

Uso: minerar_ganhos.py <pasta-com-os-clones> <saida.tsv>
A pasta tem uma subpasta por engine (stockfish, berserk, ...), clonada com `git clone --filter=blob:none`.
Só lê `git log`; não compila nem executa nada dos repositórios.

Três formatos de medição entram:
  - OpenBench (Berserk, Obsidian, Ethereal, Caissa): "Elo | 3.11 +- 1.86 (95%)" e "LLR | 2.91 (-2.25, 2.89) [0.00, 2.00]".
  - Fishtest (Stockfish): "LLR: 2.95 (-2.94,2.94) <0.00,2.00> Total: N W: w L: l D: d". O Elo é recalculado de V/E/D aqui.
  - Texto livre do autor ("~20 Elo", "-1 +/- 12 Elo"): marcado como "estimativa".
"""
import math
import re
import subprocess
import sys
from pathlib import Path

REPOS = {
    "stockfish": "official-stockfish/Stockfish", "lc0": "LeelaChessZero/lc0", "berserk": "jhonnold/berserk",
    "obsidian": "gab8192/Obsidian", "viridithas": "cosmobobak/viridithas", "koivisto": "Luecx/Koivisto",
    "ethereal": "AndyGrant/Ethereal", "caissa": "Witek902/Caissa",
}

# Primeira regra que casar com o assunto do commit vence: as específicas vêm antes das genéricas.
TECNICAS = [
    ("singular", r"singular|multicut|multi-cut|double ext|negative ext"),
    ("probcut", r"prob ?cut"),
    ("null_move", r"null ?move|\bnmp\b|zugzwang"),
    ("rfp", r"reverse fut|\brfp\b|static null|beta prun|eval prun"),
    ("iir", r"\biir\b|internal iterative|\biid\b"),
    ("correcao_eval", r"correction hist|corr-?hist|eval correction|correct(ed)? (static )?eval"),
    ("lmr", r"lmr|late move red|reduction|\breduce"),
    ("lmp", r"\blmp\b|late move prun|move ?count prun"),
    ("futility", r"futility|\bfp\b"),
    ("razoring", r"razor"),
    ("historico", r"hist|killer|counter ?move|follow.?up|continuation|butterfly|stat.?bonus|malus|\bstats?\b"),
    ("see", r"\bsee\b|static exchange"),
    ("quiescencia", r"qsearch|quiescence|\bqs\b|delta prun"),
    ("aspiration", r"aspiration|\basp\b"),
    ("ordenacao", r"move ?order|\bmovepick|order"),
    ("tt", r"\btt\b|transposition|hash|tt bucket|replacement|\bage\b"),
    ("paralelismo", r"\bsmp\b|lazy smp|threads?\b(?!.*tun)|parallel"),
    ("tempo", r"time man|time ?control|\btm\b|node ?tm|soft ?limit|hard ?limit|\bbestmove stab"),
    ("extensao", r"extension|\bext\b|check ext"),
    ("nnue", r"king ?bucket|nnue|\bnet\b|network|accumulator|king bucket|halfk|screlu|crelu|output bucket|quantiz|\bavx|simd|vnni|datagen|\bftl?\b|threat|\bnn\b|\barch\b|neural|\bnets?\b"),
    ("avaliacao_classica", r"\beval\b|evaluation|pawn struct|mobility|king safety|psqt|material|imbalance|endgame"),
    ("busca_geral", r"search|prun|depth|\bpv\b|cutnode|improving|margin|stat ?score"),
]

# Medição por texto livre do autor.
RE_ELO_OB = re.compile(r"(?i)\bElo\b\s*\|?\s*(-?\d+(?:\.\d+)?)\s*\+-\s*(\d+(?:\.\d+)?)")
RE_LLR_OB = re.compile(r"(?i)LLR\s*\|?\s*(-?\d+\.\d+)\s*\((-?\d+\.\d+),\s*(-?\d+\.\d+)\)\s*\[(-?\d+\.\d+),\s*(-?\d+\.\d+)\]")
RE_TC_OB = re.compile(r"(?i)\b(?:TC|SPRT)\s*\|\s*([\d.]+\s*\+\s*[\d.]+)")
RE_JOGOS_OB = re.compile(r"(?i)Games\s*\|\s*N:\s*(\d+)")
RE_960 = re.compile(r"(?i)\bd?frc\b|chess ?960|fischer")
RE_FT = re.compile(r"LLR:\s*(-?[\d.]+)\s*\((-?[\d.]+),\s*(-?[\d.]+)\)\s*<(-?[\d.]+),\s*(-?[\d.]+)>\s*Total:\s*(\d+)\s*W:\s*(\d+)\s*L:\s*(\d+)\s*D:\s*(\d+)")
RE_FT_ROTULO = re.compile(r"(?i)(?:passed|failed)\s+([A-Za-z0-9 ]{2,20}?)\s*[:\n]")
RE_LIVRE = re.compile(r"(?i)(?:~\s*(-?\d+(?:\.\d+)?)\s*elo|(-?\d+(?:\.\d+)?)\s*\+/-\s*(\d+(?:\.\d+)?)\s*elo)")


def elo_de_ved(w, l, d):
    """Elo e margem de 95% (trinomial) a partir de vitórias, derrotas e empates."""
    n = w + l + d
    s = (w + d / 2) / n
    if not 0 < s < 1:
        return None
    var = (w * (1 - s) ** 2 + l * s ** 2 + d * (0.5 - s) ** 2) / n
    elo = 400 * math.log10(s / (1 - s))
    erro = 1.96 * math.sqrt(var / n) * (400 / math.log(10)) / (s * (1 - s))
    return elo, erro


def tecnica(assunto):
    a = assunto.lower()
    for nome, padrao in TECNICAS:
        if re.search(padrao, a):
            return nome
    return "outros"


def tipo(lo):
    # Teste de ganho tem o limite inferior >= 0; abaixo disso é teste de não regressão (simplificação).
    return "ganho" if lo >= 0 else "simplificacao"


def peso_tc(tc):
    """Quanto mais longo o controle de tempo, mais o teste vale (LTC > STC); sem informação, vale 0."""
    t = tc.upper()
    if "VLTC" in t:
        return 1000
    if "LTC" in t:
        return 100
    if "STC" in t:
        return 10
    m = re.match(r"([\d.]+)\+", tc)
    return float(m.group(1)) if m else 0


def medicoes(corpo):
    """Devolve UMA medição por commit, [(elo, erro, lo, hi, tc, tipo)]: a de controle de tempo mais longo (LTC), e,
    em empate, a última da mensagem. Assim um commit com STC e LTC não pesa duas vezes."""
    todas = _medicoes(corpo)
    if not todas:
        return []
    melhor = max(range(len(todas)), key=lambda i: (peso_tc(todas[i][4]), i))
    return [todas[melhor] + (len(todas),)]  # o último campo diz quantos testes o commit trazia


def _medicoes(corpo):
    achadas = []
    for m in RE_FT.finditer(corpo):
        lo, hi = float(m.group(4)), float(m.group(5))
        r = elo_de_ved(int(m.group(7)), int(m.group(8)), int(m.group(9)))
        if r:
            ant = corpo[max(0, m.start() - 120):m.start()]
            rot = RE_FT_ROTULO.findall(ant)
            achadas.append((r[0], r[1], lo, hi, rot[-1].strip() if rot else "", tipo(lo), int(m.group(6))))
    if achadas:
        return achadas
    llrs = list(RE_LLR_OB.finditer(corpo))
    for m in RE_ELO_OB.finditer(corpo):
        lo = hi = None
        prox = [x for x in llrs if x.start() >= m.start()]
        if prox:
            lo, hi = float(prox[0].group(4)), float(prox[0].group(5))
        tc = RE_TC_OB.findall(corpo[max(0, m.start() - 300):m.start()])
        jg = RE_JOGOS_OB.search(corpo, m.start(), m.start() + 250)
        achadas.append((float(m.group(1)), float(m.group(2)), lo, hi, tc[-1].replace(" ", "") if tc else "",
                        tipo(lo) if lo is not None else "sem_limites", int(jg.group(1)) if jg else None))
    if achadas:
        return achadas
    for m in RE_LIVRE.finditer(corpo):
        if m.group(1):
            achadas.append((float(m.group(1)), None, None, None, "", "estimativa", None))
        else:
            achadas.append((float(m.group(2)), float(m.group(3)), None, None, "", "estimativa", None))
    return achadas


def principal(pasta, saida):
    linhas = ["engine\tcommit\tdata\tassunto\ttecnica\ttipo\telo\tmargem95\tlimites\ttc_ou_rotulo\tjogos\tressalva\tfonte"]
    for eng, repo in REPOS.items():
        d = Path(pasta) / eng
        out = subprocess.run(["git", "-C", str(d), "log", "--date=short", "--format=%H%x1f%ad%x1f%s%x1f%b%x1e"],
                             capture_output=True, text=True, encoding="utf-8", errors="replace", check=True).stdout
        for reg in out.split("\x1e"):
            partes = reg.strip("\n").split("\x1f")
            if len(partes) < 4:
                continue
            h, data, assunto, corpo = partes[0].strip(), partes[1], partes[2], partes[3]
            for elo, erro, lo, hi, tc, tp, jogos, n_testes in medicoes(assunto + "\n" + corpo):
                lim = f"[{lo:g},{hi:g}]" if lo is not None else ""
                # Ressalva: a medição existe, mas não deve entrar em mediana nem em prioridade.
                res = []
                if RE_960.search(assunto + "\n" + corpo):
                    res.append("960")
                if jogos is not None and jogos < 2000:
                    res.append("poucos_jogos")
                if erro is not None and erro > 6:
                    res.append("margem_alta")
                # Vários testes no mesmo commit: só o rótulo STC/LTC do Fishtest garante qual é o geral. No formato OpenBench o outro
                # teste pode ser de finais, nós fixos ou DFRC (visto na Caissa), então a linha não entra em estatística.
                if n_testes > 1 and (eng != "stockfish" or not tc):
                    res.append("varios_testes")
                linhas.append("\t".join([
                    eng, h[:10], data, assunto[:110].replace("\t", " "), tecnica(assunto), tp, f"{elo:.2f}",
                    f"{erro:.2f}" if erro is not None else "", lim, tc, str(jogos or ""), ",".join(res),
                    f"https://github.com/{repo}/commit/{h}"]))
    Path(saida).write_text("\n".join(linhas) + "\n", encoding="utf-8")
    print(f"{len(linhas) - 1} medições gravadas em {saida}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    principal(sys.argv[1], sys.argv[2])
