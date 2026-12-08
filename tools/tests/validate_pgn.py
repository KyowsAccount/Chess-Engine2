"""Confere um PGN gerado pelo chess-tools com a biblioteca python-chess, que é independente do juiz em Rust.
Uso: python3 validate_pgn.py arquivo.pgn   (sai com 1 se algo estiver errado)

A python-chess é GPL e NÃO faz parte deste repositório: instale à parte, só para desenvolvimento
(por exemplo: python3 -m venv /tmp/venv && /tmp/venv/bin/pip install python-chess).
"""
import sys, chess, chess.pgn
path = sys.argv[1]
n = bad = 0
terminations = {}
with open(path, encoding="utf-8") as f:
    while True:
        game = chess.pgn.read_game(f)
        if game is None: break
        n += 1
        h = game.headers
        board = game.board(); plies = 0
        for mv in game.mainline_moves():
            if mv not in board.legal_moves:
                print(f"jogo {h['Round']}: lance ilegal {mv} no meio-lance {plies+1}"); bad += 1; break
            board.push(mv); plies += 1
        if game.errors:
            print(f"jogo {h['Round']}: erros de leitura {game.errors}"); bad += 1
        term = h["Termination"]; res = h["Result"]
        terminations[term] = terminations.get(term, 0) + 1
        # o resultado do cabeçalho tem que ser o do fim da partida
        ok = True
        if term == "xeque-mate":
            ok = board.is_checkmate() and res == ("1-0" if board.turn == chess.BLACK else "0-1")
        elif term == "afogamento": ok = board.is_stalemate() and res == "1/2-1/2"
        elif term == "material insuficiente": ok = board.is_insufficient_material() and res == "1/2-1/2"
        elif term == "regra dos 50 lances": ok = board.halfmove_clock >= 100 and res == "1/2-1/2"
        elif term == "tripla repetição": ok = board.is_repetition(3) and res == "1/2-1/2"
        elif term == "limite de lances": ok = res == "1/2-1/2"
        if not ok:
            print(f"jogo {h['Round']}: termination '{term}' não confere com o tabuleiro final (resultado {res})"); bad += 1
print(f"{n} partidas lidas, {bad} problema(s). Terminações: {terminations}")
sys.exit(1 if bad or n == 0 else 0)
