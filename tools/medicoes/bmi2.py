#!/usr/bin/env python3
"""Compara a velocidade de vários executáveis do motor que têm que fazer exatamente a mesma busca (ADR 0009).

  py tools/medicoes/bmi2.py medir <fens.json> <profundidade> <saida.csv> <nome>=<exe> <nome>=<exe> ...
  py tools/medicoes/bmi2.py resumo <saida.csv> [referencia]
  py tools/medicoes/bmi2.py blocos <referencia> <saida.csv> [<saida.csv> ...]
  py tools/medicoes/bmi2.py inicio <nome>=<exe> <nome>=<exe> ...

Método da Astra: Hash 16, uma thread, ucinewgame antes de cada busca, ordem balanceada (5 blocos ou mais),
motores reabertos a cada bloco, mediana por posição, ganho = soma(referência) / soma(variante) - 1, intervalo de 95% por bootstrap pareado dentro de cada fase.
Reabrir importa: o lugar da memória que cada processo recebe vale alguns por cento, e o intervalo de 95%, que só sorteia posições,
não enxerga isso. Por isso o resumo mostra também o ganho de cada bloco.
Qualquer diferença de lance, nota, linha, profundidade ou nós para a medição.

No Windows mede também os ciclos que o processo gastou de verdade (QueryProcessCycleTime). O relógio conta o tempo em que outro
programa ocupou o núcleo; os ciclos, não. No Linux a coluna `ciclos` traz o tempo de CPU do processo, em nanossegundos, e o
núcleo se fixa por fora: `taskset -c 2 python3 ...`. Os dois só valem com a máquina parada: outro programa ainda disputa o cache.
"""
import csv
import ctypes
import json
import os
import random
import statistics
import subprocess
import sys
import time

CAMPOS = "id fase bloco ordem modo ms ciclos depth nodes score move pv".split()


class Motor:
    def __init__(self, exe):
        self.inicio = time.perf_counter_ns()
        self.p = subprocess.Popen([os.path.abspath(exe)], text=True, bufsize=1, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.envia("uci")
        self.espera("uciok")
        self.inicio = (time.perf_counter_ns() - self.inicio) / 1e6
        self.envia("setoption name Hash value 16\nisready")
        self.espera("readyok")

    def envia(self, texto):
        self.p.stdin.write(texto + "\n")
        self.p.stdin.flush()

    def espera(self, inicio):
        for linha in self.p.stdout:
            if linha.startswith(inicio):
                return linha
        raise RuntimeError("o motor fechou")

    def ciclos(self):
        if os.name != "nt":  # Linux: relógio de CPU do processo, com todas as threads (clock_getcpuclockid), em ns
            return time.clock_gettime_ns((~self.p.pid << 3) | 2)
        n = ctypes.c_ulonglong()
        ctypes.windll.kernel32.QueryProcessCycleTime(ctypes.c_void_p(int(self.p._handle)), ctypes.byref(n))
        return n.value

    def busca(self, fen, profundidade):
        self.envia(f"ucinewgame\nposition fen {fen}\nisready")
        self.espera("readyok")
        c0, t0 = self.ciclos(), time.perf_counter_ns()
        self.envia(f"go depth {profundidade}")
        for linha in self.p.stdout:
            if linha.startswith("info depth "):
                info = linha.split()
            elif linha.startswith("bestmove "):
                break
        else:
            raise RuntimeError("o motor fechou no meio da busca")
        ms, ciclos = (time.perf_counter_ns() - t0) / 1e6, self.ciclos() - c0
        campo = lambda nome: info[info.index(nome) + 1]
        i = info.index("score")
        return ms, ciclos, (campo("depth"), campo("nodes"), " ".join(info[i + 1:i + 3]), linha.split()[1],
                            " ".join(info[info.index("pv") + 1:]))

    def fecha(self):
        self.envia("quit")
        self.p.wait(timeout=10)


def fixa_nucleo():
    if os.name == "nt":  # os motores herdam: tudo no núcleo 2, sem pular de um para outro
        ctypes.windll.kernel32.SetProcessAffinityMask(ctypes.c_void_p(-1), ctypes.c_size_t(4))


def executaveis(args):
    return dict(a.split("=", 1) for a in args)


def medir(fens, profundidade, saida, *args):
    fixa_nucleo()
    posicoes = json.load(open(fens, encoding="utf8"))
    exes = executaveis(args)
    sorteio = random.Random(311010)
    ids = list(range(len(posicoes)))
    ordens = {i: sorteio.sample(list(exes), len(exes)) for i in ids}
    esperado = {}
    with open(saida, "w", newline="", encoding="utf8") as f:
        w = csv.writer(f)
        w.writerow(CAMPOS)
        for bloco in range(-(-5 // len(exes)) * len(exes)):  # 5 ou mais, em rodízio completo
            motores = {nome: Motor(exe) for nome, exe in exes.items()}
            for m in motores.values():  # aquecimento, fora da conta
                for p in posicoes[:4]:
                    m.busca(p["fen"], int(profundidade))
            sorteio.shuffle(ids)
            for i in ids:
                for ordem, nome in enumerate(ordens[i][bloco % len(exes):] + ordens[i][:bloco % len(exes)]):
                    ms, ciclos, resultado = motores[nome].busca(posicoes[i]["fen"], int(profundidade))
                    if esperado.setdefault(i, resultado) != resultado:
                        sys.exit(f"DIVERGENCIA em {nome}, posicao {i} {posicoes[i]['fen']}\n{esperado[i]}\n{resultado}")
                    w.writerow([i, posicoes[i]["fase"], bloco, ordem, nome, f"{ms:.4f}", ciclos, *resultado])
            for m in motores.values():
                m.fecha()
    print(f"{len(ids)} posicoes, profundidade {profundidade}: mesmos lances, notas, linhas, profundidades e nos")


def resumo(arquivo, referencia=None):
    linhas = list(csv.DictReader(open(arquivo, encoding="utf8")))
    modos = list(dict.fromkeys(l["modo"] for l in sorted(linhas, key=lambda l: l["modo"])))
    referencia = referencia or "magic"
    fase = {l["id"]: l["fase"] for l in linhas}
    ids = sorted(fase, key=lambda i: (fase[i], int(i)))
    grupos = [[k for k, i in enumerate(ids) if fase[i] == g] for g in sorted(set(fase.values()))]
    nos = sum(int(n) for n in {l["id"]: l["nodes"] for l in linhas}.values())
    sorteio = random.Random(7833)
    amostras = [[k for g in grupos for k in sorteio.choices(g, k=len(g))] for _ in range(20000)]
    print(f"{arquivo}: {len(ids)} posicoes, {nos} nos, referencia {referencia}")
    for medida in ("ms", "ciclos"):
        valores = {}
        for l in linhas:
            valores.setdefault((l["modo"], l["id"]), []).append(float(l[medida]))
        if not any(map(any, valores.values())):
            continue
        blocos = {}
        for l in linhas:
            blocos.setdefault(l["bloco"], dict.fromkeys(modos, 0))[l["modo"]] += float(l[medida])
        t = {m: [statistics.median(valores[m, i]) for i in ids] for m in modos}
        base = t[referencia]
        for m in modos:
            if m == referencia:
                continue
            v = t[m]
            razoes = sorted(sum(map(base.__getitem__, a)) / sum(map(v.__getitem__, a)) for a in amostras)
            por_fase = " ".join(f"{fase[ids[g[0]]]} {100 * (sum(base[k] for k in g) / sum(v[k] for k in g) - 1):+.2f}%" for g in grupos)
            print(f"  {medida:6} {m:10} {100 * (sum(base) / sum(v) - 1):+6.2f}% [{100 * (razoes[500] - 1):+.2f}; "
                  f"{100 * (razoes[19499] - 1):+.2f}]  ({por_fase})  blocos "
                  + " ".join(f"{100 * (b[referencia] / b[m] - 1):+.1f}" for b in blocos.values()))
        if medida == "ms":
            print("  nos/s  " + "  ".join(f"{m} {1000 * nos / sum(t[m]):,.0f}" for m in modos))


def blocos(referencia, *arquivos):
    """Junta as séries tratando cada bloco (um processo novo de cada motor) como uma medida só, em ciclos."""
    soma = {}
    for a in arquivos:
        for l in csv.DictReader(open(a, encoding="utf8")):
            b = soma.setdefault((a, l["bloco"]), {})
            b[l["modo"]] = b.get(l["modo"], 0) + int(l["ciclos"])
    sorteio = random.Random(7833)
    for m in sorted(next(iter(soma.values()))):
        if m == referencia:
            continue
        r = [100 * (b[referencia] / b[m] - 1) for b in soma.values()]
        medias = sorted(statistics.fmean(sorteio.choices(r, k=len(r))) for _ in range(20000))
        print(f"  {m:10} contra {referencia}: {statistics.fmean(r):+.2f}% [{medias[500]:+.2f}; {medias[19499]:+.2f}]  "
              f"{sum(x > 0 for x in r)} de {len(r)} blocos a favor, de {min(r):+.1f} a {max(r):+.1f}")


def inicio(*args):
    fixa_nucleo()
    exes = executaveis(args)
    tempos, memoria = {n: [] for n in exes}, {}
    for volta in range(31):
        for nome in sorted(exes, key=lambda _: random.random()):
            m = Motor(exes[nome])
            if volta:  # a primeira carrega o arquivo do disco
                tempos[nome].append(m.inicio)
            if os.name == "nt":
                dados = (ctypes.c_size_t * 10)()  # PROCESS_MEMORY_COUNTERS: o 3o campo (com o cb e o PageFaultCount no 1o) é o WorkingSet
                ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.c_void_p(int(m.p._handle)), ctypes.byref(dados), 72)
                memoria.setdefault(nome, []).append(dados[2] / 1024)
            m.fecha()
    for nome, exe in exes.items():
        print(f"{nome:10} pronto em {statistics.median(tempos[nome]):.2f} ms  memoria "
              f"{statistics.median(memoria.get(nome, [0])):.0f} KiB  executavel {os.path.getsize(exe)} bytes")


if __name__ == "__main__":
    {"medir": medir, "resumo": resumo, "blocos": blocos, "inicio": inicio}[sys.argv[1]](*sys.argv[2:])
