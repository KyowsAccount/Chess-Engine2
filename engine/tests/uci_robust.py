#!/usr/bin/env python3
"""Uso: uci_robust.py <binario-do-motor>

Testes do UCI com o stdin ABERTO. O uci_tactics.sh fecha o stdin ao fim de cada comando, e isso faz o motor terminar
buscas que, com uma interface de verdade, nunca terminariam (achados F2 e F3 do grill-report-2026-12-17.md).
Cada teste usa um processo novo. Só usa a biblioteca padrão; serve no Windows e no Linux.
"""
import os
import queue
import re
import struct
import subprocess
import sys
import tempfile
import threading
import time

START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
T = 4.0  # segundos para um "bestmove" aparecer (o processo leva até ~0,5 s só para subir no Windows)


class Engine:
    def __init__(self, path):
        self.p = subprocess.Popen([os.path.abspath(path)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  stderr=subprocess.DEVNULL, bufsize=0)
        self.q = queue.Queue()
        self.seen = []  # toda linha lida até agora
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        for raw in iter(self.p.stdout.readline, b""):
            self.q.put(raw.decode("utf-8", "replace").rstrip("\r\n"))
        self.q.put(None)

    def send(self, text):
        data = text if isinstance(text, bytes) else text.encode("utf-8")
        try:
            self.p.stdin.write(data + b"\n")
            self.p.stdin.flush()
        except OSError:
            pass  # o motor caiu: o teste percebe por alive()

    def read_until(self, pred, timeout):
        end = time.time() + timeout
        while True:
            left = end - time.time()
            if left <= 0:
                return None
            try:
                line = self.q.get(timeout=left)
            except queue.Empty:
                return None
            if line is None:
                return None
            self.seen.append(line)
            if pred(line):
                return line

    def bestmove(self, timeout=T):
        line = self.read_until(lambda l: l.startswith("bestmove"), timeout)
        return line.split()[1] if line else None

    def ready(self, timeout=T):
        self.send("isready")
        return self.read_until(lambda l: l == "readyok", timeout) is not None

    def alive(self):
        return self.p.poll() is None

    def mentions(self, text):
        return any(text in l for l in self.seen)

    def last_info(self):
        infos = [l for l in self.seen if l.startswith("info depth")]
        return infos[-1] if infos else ""

    def close(self):
        self.send("quit")
        try:
            self.p.wait(3)
        except subprocess.TimeoutExpired:
            self.p.kill()


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)


def nodes_of(info):
    parts = info.split()
    return int(parts[parts.index("nodes") + 1]) if "nodes" in parts else -1


def score_of(info):
    parts = info.split()
    i = parts.index("score")
    return parts[i + 1], int(parts[i + 2])


# ---------------------------------------------------------------- entrada que corrompia a memória (F1, F12)

def fen_com_excesso_de_pecas(e):
    for fen in ("kBQQQQQQ/BR5Q/Q6Q/Q6Q/Q6Q/Q6Q/Q6Q/QQQQQQQK w - - 0 1",   # 271 lances legais
                "knQ1QQQQ/ppQ4Q/Q6Q/3Q3Q/Q6Q/Q6Q/1Q5Q/1QQQQQQK w - - 0 1"):  # 257 lances
        e.send("position fen " + fen)
        e.send("go depth 2")
        e.bestmove()
        ok(e.alive(), "o motor morreu com a FEN " + fen)
        ok(e.mentions("FEN invalido"), "FEN com material impossível deveria ser recusada")
        e.send("position startpos")
        e.send("go depth 1")
        ok(e.bestmove() not in (None, "0000"), "depois da recusa, um position válido tem que voltar a funcionar")


def fen_com_byte_nulo(e):
    e.send(b"position fen 4k3/8/8/8/8/8/8/Q\x00K5 w - - 0 1")
    e.send("go depth 1")
    e.bestmove()
    ok(e.alive(), "o motor morreu")
    ok(e.mentions("FEN invalido"), "byte NUL na FEN deveria ser recusado")


# ---------------------------------------------------------------- "go" que nunca respondia (F2, F13)

def go_com_argumento_ruim(e):
    e.send("position startpos")
    for cmd in ("go wtime -50 btime -50", "go wtime -50 btime 1000", "go movetime 0", "go movetime -5",
                "go depth 0", "go depth abc", "go wtime"):
        e.send(cmd)
        ok(e.bestmove() not in (None, "0000"), "sem bestmove em %r" % cmd)


def go_nodes(e):
    e.send("position startpos")
    e.send("go nodes 5000")
    ok(e.bestmove() is not None, "go nodes 5000 não respondeu")
    n = nodes_of(e.last_info())
    ok(1 <= n <= 6200, "go nodes 5000 usou %d nós" % n)


def go_mate(e):
    e.send("position fen 6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1")
    e.send("go mate 1")
    ok(e.bestmove() == "a1a8", "go mate 1 deveria achar Ta8#")
    ok("score mate 1" in e.last_info(), "faltou 'score mate 1'")
    e.send("position startpos")
    e.send("go mate 2")  # não há mate: tem que responder mesmo assim
    ok(e.bestmove() not in (None, "0000"), "go mate 2 sem mate não respondeu")


def go_searchmoves(e):
    e.send("position startpos")
    e.send("go searchmoves a2a3 h2h3 depth 3")
    ok(e.bestmove() in ("a2a3", "h2h3"), "searchmoves ignorado")
    e.send("go searchmoves e2e4 depth 1")
    ok(e.bestmove() == "e2e4", "searchmoves com um lance só")
    e.send("go searchmoves e2e5 depth 2")  # lance ilegal: ignorado, a busca fica livre
    ok(e.bestmove() not in (None, "0000"), "searchmoves inválido deveria ser ignorado")


def go_movetime_enorme_nao_estoura(e):
    e.send("position startpos")
    e.send("go movetime 99999999999999999")
    ok(e.read_until(lambda l: l.startswith("bestmove"), 1.2) is None, "parou cedo: overflow no cálculo de tempo")
    e.send("stop")
    ok(e.bestmove() is not None, "stop não respondeu")
    ok(int(e.last_info().split()[2]) >= 4, "a busca deveria ter passado da profundidade 4 em 1 s")


# ---------------------------------------------------------------- relógio da busca (F10)

DAMAS = "2Q1q3/q3q1Q1/1QQ2q2/Q2q4/1q2k3/6QK/1qq2Q2/q4QQ1 w - - 0 1"  # 105 lances; a quiescência explode


def lances_legais(e, fen):
    """Lances legais pelo `go perft 1`, que é independente da busca."""
    e.send("position fen " + fen)
    antes = len(e.seen)
    e.send("go perft 1")
    ok(e.read_until(lambda l: l.startswith("Nodes:"), T) is not None, "go perft 1 não respondeu")
    return {l.split(":")[0] for l in e.seen[antes:] if re.match(r"^[a-h][1-8][a-h][1-8][qrbn]?: ", l)}


def movetime_curto_nao_estoura_com_muitas_damas(e):
    ok(e.ready(), "o motor não subiu")  # o tempo abaixo não pode incluir a subida do processo
    e.send("position fen " + DAMAS)
    t0 = time.time()
    e.send("go movetime 50")
    lance = e.bestmove(15)
    ms = (time.time() - t0) * 1000
    ok(lance is not None, "nenhum bestmove em 15 s")
    ok(ms <= 250, "go movetime 50 levou %.0f ms (limite 250 ms)" % ms)


def bom_antes_de_uci(e):
    # F24: quem alimenta o motor por arquivo UTF-8 manda os 3 bytes EF BB BF antes do primeiro comando; o motor tem de ignorá-los.
    e.send(b"\xef\xbb\xbfuci")
    ok(e.read_until(lambda l: l == "uciok", T) is not None, "BOM antes de 'uci' impediu o uciok")


def relogio_de_300_ms_responde_rapido(e):
    # Antes ficava em uci_tactics.sh e media o tempo do shell junto (183 a 980 ms só para subir o processo). Aqui o motor já
    # está de pé (readyok) e o relógio só conta a busca; o motor leva de 4 a 43 ms.
    ok(e.ready(), "o motor não subiu")
    e.send("position startpos")
    t0 = time.time()
    e.send("go wtime 300 btime 300")
    lance = e.bestmove(5)
    ms = (time.time() - t0) * 1000
    ok(lance not in (None, "0000"), "go wtime/btime 300 não devolveu lance")
    ok(ms < 150, "go wtime/btime 300 levou %.0f ms (limite 150 ms, bem antes dos 300 ms do relógio)" % ms)


def limite_minusculo_devolve_lance_legal(e):
    # Guarda contra a regressão do conserto do F10: se a profundidade 1 pode abortar, o plano B tem que ser legal.
    for fen in (DAMAS, START):
        legais = lances_legais(e, fen)
        ok(len(legais) > 0, "perft 1 não listou lances")
        for comando in ("go movetime 1", "go nodes 1"):
            e.send("position fen " + fen)
            e.send(comando)
            lance = e.bestmove(15)
            ok(lance in legais, "%s devolveu %r, que não é legal em %s" % (comando, lance, fen.split()[0]))


def go_ponder(e):
    e.send("position startpos")
    e.send("go ponder wtime 2000 btime 2000")
    ok(e.read_until(lambda l: l.startswith("bestmove"), 0.8) is None, "bestmove antes do ponderhit")
    e.send("ponderhit")
    ok(e.bestmove() is not None, "ponderhit não levou a um bestmove")
    e.send("go ponder wtime 2000 btime 2000")
    time.sleep(0.3)
    e.send("stop")
    ok(e.bestmove(2) is not None, "stop durante ponder não respondeu")


def bestmove_leva_o_lance_de_ponder_so_com_a_opcao(e):
    e.send("position startpos")
    e.send("go depth 6")
    e.read_until(lambda l: l.startswith("bestmove"), T)
    ok(not any(" ponder " in l for l in e.seen if l.startswith("bestmove")), "sem a opção Ponder o bestmove não leva ponder")
    e.send("setoption name Ponder value true")
    e.send("go depth 6")
    line = e.read_until(lambda l: l.startswith("bestmove"), T)
    ok(line is not None and len(line.split()) == 4 and line.split()[2] == "ponder", "com Ponder ligada: %r" % line)


# ---------------------------------------------------------------- position e setoption (F3, F4, F15)

def position_invalido(e):
    e.send("position startpos moves e2e4")
    e.send("position startpos moves e2e4 e2e4")
    e.send("go depth 1")
    ok(e.bestmove() == "0000", "go depois de position inválido tem que responder 0000, não jogar na posição antiga")
    ok(e.mentions("info string erro"), "faltou a mensagem de erro")
    e.send("position banana")
    e.send("go depth 1")
    ok(e.bestmove() == "0000", "subcomando desconhecido tem que invalidar a posição")
    e.send("position startpos")
    e.send("go depth 1")
    ok(e.bestmove() not in (None, "0000"), "um position válido deveria destravar")


def position_com_lance_em_maiusculas(e):
    e.send("position startpos moves e2e4 e7e5 g1f3 B8C6")
    e.send("go depth 1")
    ok(e.bestmove() not in (None, "0000") and not e.mentions("info string erro"), "B8C6 deveria valer como b8c6")


def setoption_hash_durante_busca(e):
    e.send("position startpos")
    e.send("go infinite")
    time.sleep(0.3)
    for mb in (64, 1, 256, 16):
        e.send("setoption name Hash value %d" % mb)
    e.send("stop")
    ok(e.bestmove() is not None, "sem bestmove")
    ok(e.alive() and e.ready(), "o motor não respondeu depois de mexer no Hash durante a busca")


def memoria_mb(pid):
    """Memória residente do processo, em MB; None onde não há como medir."""
    if os.name != "nt":
        try:
            with open("/proc/%d/statm" % pid) as f:
                return int(f.read().split()[1]) * os.sysconf("SC_PAGE_SIZE") / 2**20
        except OSError:
            return None
    import ctypes
    from ctypes import wintypes
    campos = (ctypes.c_size_t * 10)()  # PROCESS_MEMORY_COUNTERS: o 3º campo de 8 bytes é o WorkingSetSize
    k = ctypes.WinDLL("kernel32")
    k.OpenProcess.restype = wintypes.HANDLE
    k.K32GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD]
    h = k.OpenProcess(0x1000, False, pid)
    feito = k.K32GetProcessMemoryInfo(h, campos, 72)
    k.CloseHandle(wintypes.HANDLE(h))
    return campos[2] / 2**20 if feito else None


def hash_menor_devolve_a_memoria(e):
    # Trocar a tabela não pode percorrer a memória toda (era o que atrasava o readyok), nem guardar a tabela antiga.
    for mb in (256, 16):
        e.send("setoption name Hash value %d" % mb)
    ok(e.ready(), "sem readyok")
    usado = memoria_mb(e.p.pid)
    ok(usado is None or usado < 100, "com Hash 16 o motor ocupa %s MB" % usado)


def setoption_invalido(e):
    for cmd in ("setoption name Hash value abc", "setoption name Hash", "setoption name MultiPV value x",
                "setoption name Foo value 1"):
        before = len([l for l in e.seen if "info string erro" in l])
        e.send(cmd)
        e.send("isready")
        e.read_until(lambda l: l == "readyok", T)
        after = len([l for l in e.seen if "info string erro" in l])
        ok(after == before + 1, "sem mensagem de erro para %r" % cmd)


def opcoes_anunciadas(e):
    e.send("uci")
    e.read_until(lambda l: l == "uciok", T)
    for opt in ("option name Hash type spin", "option name Clear Hash type button",
                "option name Ponder type check default false",
                "option name Move Overhead type spin default 30 min 0 max 5000",
                "option name EvalFile type string default <embutida>"):
        ok(e.mentions(opt), "uci não anuncia: " + opt)
    e.send("setoption name Clear Hash")
    e.send("setoption name Move Overhead value 100")
    e.send("setoption name Ponder value true")
    ok(e.ready() and not e.mentions("info string erro"), "opção anunciada foi recusada")


def perft_com_limite(e):
    e.send("go perft 1000000")
    ok(e.ready() and e.alive(), "go perft enorme derrubou ou travou o motor")
    ok(e.mentions("info string erro"), "faltou o erro do perft enorme")
    e.send("position startpos")
    e.send("go perft 3")
    ok(e.read_until(lambda l: l == "Nodes: 8902", T) is not None, "perft 3 da posição inicial")


# ---------------------------------------------------------------- bench

def bench_determinista(e):
    totals = []
    for engine in (e, Engine(sys.argv[1])):
        engine.send("bench")
        line = engine.read_until(lambda l: l.endswith(" nps"), 40)
        ok(line is not None, "bench não terminou em 40 s")
        totals.append(int(line.split()[0]))
        if engine is not e:
            engine.close()
    ok(totals[0] > 10000, "bench com poucos nós: %d" % totals[0])
    ok(totals[0] == totals[1], "bench não é determinista: %d contra %d" % tuple(totals))


# ---------------------------------------------------------------- regras que nenhum outro teste protegia (F5)

def regra_mate_no_lance_100(e):
    e.send("position fen 6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 99 60")
    e.send("go depth 3")
    ok(e.bestmove() == "a1a8", "o mate no lance 100 vale mais que o empate")


def regra_peao_zera_o_relogio(e):
    e.send("position fen 4k3/8/8/8/8/8/P7/3QK3 w - - 98 90")
    e.send("go depth 4")
    e.bestmove()
    kind, value = score_of(e.last_info())
    ok(kind == "cp" and value >= 100, "um lance de peão zera o relógio: a nota não pode ser empate (%s %d)" % (kind, value))


def usar_g2(e):
    arquivo = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "nets", "mapinguari-g2.mnue")
    e.send("setoption name EvalFile value %s" % arquivo)
    ok(e.ready() and not e.mentions("info string erro"), "não carregou a G2")


def regressao_g2_peoes(e):
    # Preferência histórica da G2. A tabela KPvKP dá empate para os seis lances.
    usar_g2(e)
    e.send("position fen 7k/7p/5K1P/8/8/8/8/8 w - - 0 1")
    e.send("go depth 4")
    ok(e.bestmove() != "f6f7", "mudou a preferência histórica da G2 por evitar o afogamento")
    ok(score_of(e.last_info())[0] == "cp", "afogamento não vale mate")


def regra_afogamento_nao_e_mate(e):
    # Prove que a busca reconhece o afogamento, inclusive com a rede padrão.
    e.send("position fen 7k/7p/5K1P/8/8/8/8/8 w - - 0 1")
    e.send("go searchmoves f6f7 depth 4")
    ok(e.bestmove() == "f6f7" and score_of(e.last_info()) == ("cp", 0), "afogamento deve valer zero")

    # Aqui Dg6 e Df5 afogam, mas existem cinco mates imediatos (KQvK).
    e.send("position fen 7k/5K2/8/6Q1/8/8/8/8 w - - 0 1")
    e.send("go depth 4")
    mates = ("g5g8", "g5g7", "g5h6", "g5h5", "g5h4")
    ok(e.bestmove() in mates and score_of(e.last_info()) == ("mate", 1), "perdeu o mate em um")


def regra_mate_vindo_da_tt(e):
    e.send("position fen 2R5/8/1K6/8/8/8/k7/8 w - - 0 1")
    e.send("go depth 10")
    e.bestmove(20)
    ok(score_of(e.last_info())[0] == "cp", "as pretas se defendem com a2b1: não há mate forçado")


def regra_bispo_sozinho_empata(e):
    # F9: rei e bispo contra rei é posição morta (nenhum mate é possível). Antes da correção a nota era ≈ +372.
    kind, value = nota_de(e, "8/8/8/4k3/8/8/3K4/6B1 w - - 0 1")
    ok(kind == "cp" and value == 0, "K+B contra K é empate por material insuficiente (%s %d)" % (kind, value))


def regra_bispos_da_mesma_cor_empatam(e):
    # F9: dois bispos em casas escuras (c1 e g1) não dão mate contra rei nu: posição morta.
    kind, value = nota_de(e, "8/8/8/4k3/8/8/3K4/2B3B1 w - - 0 1")
    ok(kind == "cp" and value == 0, "K+B+B (mesma cor) contra K é empate (%s %d)" % (kind, value))


def nota_de(e, fen, depth=6):
    e.send("position fen " + fen)
    e.send("go depth %d" % depth)
    e.bestmove()
    return score_of(e.last_info())


def regra_cavalo_sozinho_empata(e):
    # Guarda (já nasceu verde: a regra generalizada de F9 cobre o cavalo).
    kind, value = nota_de(e, "8/8/8/4k3/8/8/3K4/6N1 w - - 0 1")
    ok(kind == "cp" and value == 0, "K+C contra K é empate (%s %d)" % (kind, value))


def regra_material_que_da_mate_nao_empata(e):
    # Bispos de cores opostas. O tratamento especial de final deve reconhecer a vantagem.
    kind, value = nota_de(e, "8/8/8/4k3/8/8/3K4/2BB4 w - - 0 1")
    ok(kind == "cp" and value > 300, "não reconheceu a vitória dos dois bispos")

    # Dois cavalos admitem mate, mas não forçam a vitória na posição aberta.
    # Nesta posição KNNvK, só Cg6 dá mate. Se marcar o material como morto, não acha.
    e.send("position fen 7k/5K2/5N2/4N3/8/8/8/8 w - - 0 1")
    e.send("go depth 4")
    ok(e.bestmove() == "e5g6" and score_of(e.last_info()) == ("mate", 1), "perdeu o mate dos cavalos")

    # A posição do teste histórico é empate teórico. A busca não deve anunciar mate.
    kind, _ = nota_de(e, "8/8/8/4k3/8/8/3K4/1N4N1 w - - 0 1")
    ok(kind == "cp", "anunciou mate onde os dois cavalos não forçam vitória")


def regressao_g2_material(e):
    # Guarde a referência numérica da G2 sem impor a mesma calibração às demais redes.
    usar_g2(e)
    for fen in ("8/8/8/4k3/8/8/3K4/2BB4 w - - 0 1", "8/8/8/4k3/8/8/3K4/1N4N1 w - - 0 1"):
        kind, value = nota_de(e, fen)
        ok(kind == "cp" and value > 300, "mudou a referência de material da G2 em %s (%s %d)" % (fen, kind, value))


def regra_cinquenta_lances_no_horizonte(e):
    # F16: com 98 meios-lances, a posição dois lances adiante já tem 100 e é empate. Ela é o nó de profundidade 0 de
    # "go depth 2", que antes ia direto para a quiescência sem olhar a regra. Torre e rei contra rei: nenhuma captura
    # possível zera o relógio.
    kind, value = nota_de(e, "8/8/8/4k3/8/8/3K4/R7 w - - 98 80", depth=2)
    ok(kind == "cp" and value == 0, "a regra dos 50 lances vale no nó de profundidade 0 (%s %d)" % (kind, value))


def fen_de(e, comando_position):
    e.send(comando_position)
    e.send("d")
    linha = e.read_until(lambda l: l.startswith("FEN:"), T)
    return linha[5:] if linha else ""


def regra_ep_so_conta_com_peao_para_capturar(e):
    # F21: depois de e2e4 não há peão preto em d4 nem f4. A casa e3 não pode entrar na posição (nem na chave Zobrist),
    # senão e2e4 g8f6 d2d3 e d2d3 g8f6 e2e4 dão chaves diferentes para o mesmo tabuleiro.
    fen = fen_de(e, "position startpos moves e2e4")
    ok(fen.split()[3] == "-", "sem peão para capturar, o en passant não conta: %s" % fen)


def regra_ep_continua_valendo_com_peao_para_capturar(e):
    # Guarda de F21 (nasceu verde): com o peão branco em e5, d7d5 deixa d6 capturável, e o lance e5d6 tem que existir.
    fen = fen_de(e, "position startpos moves e2e4 a7a6 e4e5 d7d5")
    ok(fen.split()[3] == "d6", "com peão para capturar, o en passant vale: %s" % fen)
    e.send("go perft 1")
    ok(e.read_until(lambda l: l.startswith("e5d6"), T) is not None, "e5d6 (en passant) tem que ser um lance legal")


def regra_ep_do_fen_sem_peao_e_ignorado(e):
    # Guarda de F21 (nasceu verde): um FEN com e3 mas sem peão preto em d4 ou f4 vira "-", como depois de e2e4.
    fen = fen_de(e, "position fen rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1")
    ok(fen.split()[3] == "-", "FEN com en passant sem peão para capturar: %s" % fen)


def regra_lance_nulo_poda_nos(e):
    # Lance nulo: o Kiwipete em profundidade 6 gastava 379.674 nós sem ele (search_baseline.txt). A poda tem que cortar
    # pelo menos 25% (limite folgado de propósito: o valor exato muda a cada ideia nova da busca).
    e.send("position fen r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1")
    e.send("go depth 6")
    e.bestmove(30)
    nos = nodes_of(e.last_info())
    ok(0 < nos < 0.75 * 379674, "o lance nulo deveria cortar nós em Kiwipete d6 (obtido %d, limite %d)" % (nos, 0.75 * 379674))


def regra_ordenacao_dos_quietos_poda_nos(e):
    # Killers, countermove e histórico: neste meio-jogo a profundidade 8 gastava 3.040.041 nós só com capturas ordenadas.
    # Ordenar bem os lances quietos tem que cortar pelo menos 25% (limite folgado: o valor muda a cada ideia da busca).
    e.send("position fen r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9")
    e.send("go depth 8")
    e.bestmove(60)
    nos = nodes_of(e.last_info())
    ok(0 < nos < 0.75 * 3040041, "a ordenação deveria cortar nós (obtido %d, limite %d)" % (nos, 0.75 * 3040041))


def regra_reducao_dos_lances_tardios(e):
    # LMR: neste meio-jogo a profundidade 8 gastava 1.477.073 nós com killers e histórico e sem redução. Buscar mais raso
    # os lances quietos tardios tem que cortar pelo menos 40% (limite folgado: o valor muda a cada ideia da busca).
    e.send("position fen r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9")
    e.send("go depth 8")
    e.bestmove(60)
    nos = nodes_of(e.last_info())
    ok(0 < nos < 0.6 * 1477073, "a redução deveria cortar nós (obtido %d, limite %d)" % (nos, 0.6 * 1477073))


def regra_mate_com_primeiro_lance_quieto(e):
    # Mate em 2 de Morphy: 1.Ra6! (quieto, entrega a torre) bxa6 2.b7#. Reduzir ou podar quietos não pode esconder isso.
    e.send("position fen kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1")
    e.send("go depth 6")
    lance = e.bestmove(30)
    ok(lance == "a1a6", "mate em 2 com lance quieto: esperado a1a6, obtido %s" % lance)
    ok("score mate 2" in e.last_info(), "a nota deveria ser mate 2: %s" % e.last_info()[:120])


def regra_poda_dos_quietos_do_fim_da_fila(e):
    # LMP: neste meio-jogo a profundidade 10 gastava 829.533 nós só com a redução. Não buscar os quietos do fim da fila
    # perto das folhas tem que cortar pelo menos 25% (limite folgado: o valor muda a cada ideia da busca).
    e.send("position fen r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9")
    e.send("go depth 10")
    e.bestmove(60)
    nos = nodes_of(e.last_info())
    ok(0 < nos < 0.75 * 829533, "a poda deveria cortar nós (obtido %d, limite %d)" % (nos, 0.75 * 829533))


def regra_corte_pela_avaliacao_parada(e):
    # Reverse futility: neste meio-jogo a profundidade 10 gastava 229.134 nós com LMR e LMP. Cortar o nó que já passa de
    # beta com folga tem que poupar pelo menos 15% (limite folgado: o valor muda a cada ideia da busca).
    e.send("position fen r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9")
    e.send("go depth 10")
    e.bestmove(60)
    nos = nodes_of(e.last_info())
    ok(0 < nos < 0.85 * 229134, "o corte deveria poupar nós (obtido %d, limite %d)" % (nos, 0.85 * 229134))


def regra_trocas_ruins_fora_da_quiescencia(e):
    # SEE: no Kiwipete em profundidade 9, sem pular as capturas que perdem material na quiescência o motor gasta 141.775 nós
    # (medido desligando o filtro, com as extensões de xeque). Pulando-as tem que poupar pelo menos 15%.
    e.send("position fen r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1")
    e.send("go depth 9")
    e.bestmove(60)
    nos = nodes_of(e.last_info())
    ok(0 < nos < 0.85 * 141775, "a SEE deveria poupar nós (obtido %d, limite %d)" % (nos, 0.85 * 141775))


def rede_do_evalfile_entra_na_avaliacao(e):
    # Rede só com viés: dá 400 em qualquer posição, o que a clássica nunca faria. Prova que o EvalFile chega à avaliação.
    def nota(fen):
        e.send("position fen %s" % fen)
        e.send("eval")
        linha = e.read_until(lambda l: l.startswith("eval static"), T)
        ok(linha is not None, "sem resposta ao eval")
        return int(linha.split()[2])

    sem_dama = "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    e.send("setoption name EvalFile value <empty>")
    classica = nota(sem_dama)
    n = 16
    corpo = struct.pack("<4sIIIiii", b"MNUE", 1, 768, n, 255, 64, 400) + bytes(2 * 771 * n) + struct.pack("<i", 255 * 64)
    soma = 0xCBF29CE484222325
    for byte in corpo:
        soma = ((soma ^ byte) * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    with tempfile.TemporaryDirectory() as pasta:
        rede = os.path.join(pasta, "vies.mnue")
        with open(rede, "wb") as f:
            f.write(corpo + struct.pack("<Q", soma))
        e.send("setoption name EvalFile value %s" % rede)
        com_rede = nota(START), nota(sem_dama)
        e.send("setoption name EvalFile value <empty>")
        ok(com_rede == (400, 400), "com a rede, esperava 400 nas duas posições; veio %s" % (com_rede,))
        ok(nota(sem_dama) == classica, "EvalFile <empty> não voltou à avaliação clássica")


def rede_embutida_e_o_padrao(e):
    # Sem nenhum setoption, o motor avalia com a rede que vai dentro do executável: a mesma de engine/nets/.
    fen = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"
    arquivo = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "nets", "mapinguari-g3.mnue")

    def nota(*comandos):
        for comando in comandos:
            e.send(comando)
        e.send("eval")
        linha = e.read_until(lambda l: l.startswith("eval static"), T)
        ok(linha is not None, "sem resposta ao eval")
        return int(linha.split()[2])

    inicial = nota()  # antes de qualquer "position"
    padrao = nota("position fen %s" % fen)
    classica = nota("setoption name EvalFile value <empty>")
    do_arquivo = nota("setoption name EvalFile value %s" % arquivo)
    de_volta = nota("setoption name EvalFile value <empty>", "setoption name EvalFile value <embutida>")
    partida_nova = nota("ucinewgame")
    ok(padrao == do_arquivo, "o padrão deu %d e o arquivo da rede dá %d" % (padrao, do_arquivo))
    ok(padrao != classica, "o padrão é igual à clássica (%d)" % classica)
    ok(de_volta == padrao, "EvalFile <embutida> não voltou à rede (%d contra %d)" % (de_volta, padrao))
    ok(partida_nova == inicial, "ucinewgame mudou a avaliação inicial (%d contra %d)" % (partida_nova, inicial))
    ok(not e.mentions("info string erro"), "o motor reclamou da rede")


TESTS = [regressao_g2_peoes, regressao_g2_material, rede_embutida_e_o_padrao, rede_do_evalfile_entra_na_avaliacao, fen_com_excesso_de_pecas, fen_com_byte_nulo, bom_antes_de_uci, go_com_argumento_ruim, go_nodes, go_mate, go_searchmoves,
         go_movetime_enorme_nao_estoura, movetime_curto_nao_estoura_com_muitas_damas, relogio_de_300_ms_responde_rapido, limite_minusculo_devolve_lance_legal, go_ponder, bestmove_leva_o_lance_de_ponder_so_com_a_opcao, position_invalido, position_com_lance_em_maiusculas,
         setoption_hash_durante_busca, hash_menor_devolve_a_memoria, setoption_invalido, opcoes_anunciadas, perft_com_limite, bench_determinista,
         regra_mate_no_lance_100, regra_peao_zera_o_relogio, regra_afogamento_nao_e_mate, regra_mate_vindo_da_tt,
         regra_bispo_sozinho_empata, regra_bispos_da_mesma_cor_empatam, regra_cavalo_sozinho_empata,
         regra_material_que_da_mate_nao_empata, regra_cinquenta_lances_no_horizonte,
         regra_ep_so_conta_com_peao_para_capturar, regra_ep_continua_valendo_com_peao_para_capturar,
         regra_ep_do_fen_sem_peao_e_ignorado, regra_lance_nulo_poda_nos,
         regra_ordenacao_dos_quietos_poda_nos, regra_reducao_dos_lances_tardios, regra_mate_com_primeiro_lance_quieto,
         regra_poda_dos_quietos_do_fim_da_fila, regra_corte_pela_avaliacao_parada,
         regra_trocas_ruins_fora_da_quiescencia]


# Calibrados (lances e contagens de nós) na avaliação clássica. Os outros, inclusive os de regras de empate e de mate, rodam com a
# rede embutida, como o motor sai. Com a rede g1 o mate em 2 de Morphy sumia (zugzwang cortado pelo lance nulo), por isso ele está nesta lista.
CALIBRADOS_NA_CLASSICA = {
    regra_lance_nulo_poda_nos, regra_ordenacao_dos_quietos_poda_nos, regra_reducao_dos_lances_tardios,
    regra_mate_com_primeiro_lance_quieto, regra_poda_dos_quietos_do_fim_da_fila, regra_corte_pela_avaliacao_parada,
    regra_trocas_ruins_fora_da_quiescencia,
}


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    failures = 0
    for test in TESTS:
        e = Engine(sys.argv[1])
        if test in CALIBRADOS_NA_CLASSICA:
            e.send("setoption name EvalFile value <empty>")
        try:
            test(e)
            print("OK    " + test.__name__)
        except AssertionError as err:
            failures += 1
            print("ERRO  %s: %s" % (test.__name__, err))
            for line in e.seen[-3:]:
                print("      | " + line[:150])
        finally:
            e.close()
    print("%d testes, %d falha(s)." % (len(TESTS), failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
