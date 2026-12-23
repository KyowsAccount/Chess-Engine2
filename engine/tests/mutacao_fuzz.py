"""Teste de mutação do fuzzer: reintroduz defeitos de regras e de estado numa CÓPIA do motor e confere se o fuzzer os pega.
Uso: py engine/tests/mutacao_fuzz.py [posições]  (precisa de g++ no PATH; leva alguns minutos). Não altera nada do repositório.
Um mutante que sobrevive é uma classe de bug que o fuzzer não enxerga: ver docs/regressao.md e docs/matematica.md.
"""
import pathlib
import shutil
import subprocess
import sys
import tempfile

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FONTES = ["tests/fuzz.cpp", "src/bitboard.cpp", "src/position.cpp", "src/movegen.cpp", "src/eval.cpp", "src/search.cpp", "src/nnue.cpp"]

# (nome, arquivo, trecho original, trecho com defeito)
MUTANTES = [
    ("F12: byte nulo vira peca fantasma", "src/position.cpp", "(c == ' ' || c == '\\0') ? nullptr :", "(c == ' ') ? nullptr :"),
    ("F1: sem limite de material", "src/position.cpp", "if (popcount(p.pieces(c, PAWN)) + promoted > 8) return false;", "(void)promoted;"),
    ("Zobrist: roque novo fora da chave", "src/position.cpp", "^ ZobristCastle[old_castling] ^ ZobristCastle[castling_];", "^ ZobristCastle[old_castling];"),
    ("Zobrist: en passant novo fora da chave", "src/position.cpp", "  if (ep_ != NO_SQUARE) key_ ^= ZobristEp[file_of(ep_)];\n}", "}"),
    ("undo: nao restaura o contador de meios-lances", "src/position.cpp", "  halfmove_ = st.halfmove;\n  key_ = st.key;  // desfazer", "  key_ = st.key;  // desfazer"),
    ("undo: torre do roque grande volta errada", "src/position.cpp", "else if (flags == QUEEN_CASTLE) move_piece(to + 1, to - 2);", "else if (flags == QUEEN_CASTLE) move_piece(to + 1, to - 1);"),
    ("en passant: remove o peao na casa errada", "src/position.cpp", "const Square capsq = to + (us == WHITE ? -8 : 8);\n    st.captured = board_[capsq];", "const Square capsq = to + (us == WHITE ? 8 : -8);\n    st.captured = board_[capsq];"),
    # Os quatro que um revisor adversarial achou passando pelo primeiro fuzzer (só consistência interna):
    ("A: undo nao devolve o numero do lance completo", "src/position.cpp", "  if (us == BLACK) --fullmove_;\n", ""),
    ("C: roque sem checar a casa de passagem f1/f8", "src/movegen.cpp", "&& !attacked(base + 5) &&", "&&"),
    ("D: promocao a cavalo vira dama", "src/position.cpp", "    put_piece(make_piece(us, m.promotion_type()), to);", "    put_piece(make_piece(us, QUEEN), to);"),
    ("F21: en passant gravado depois de todo avanco duplo", "src/position.cpp", "if (PawnAttacks[us][eps] & pieces(~us, PAWN)) ep_ = eps;", "ep_ = eps;"),
    ("F21: set_fen guarda en passant sem peao para capturar", "src/position.cpp", "(PawnAttacks[them][eps] & p.pieces(p.side_, PAWN)))", "true)"),
    ("F9: qualquer bispo-so e posicao morta", "src/position.cpp", "return !(bishops & DARK) || !(bishops & ~DARK);", "return true;"),
    ("F9: dois cavalos sao posicao morta", "src/position.cpp", "if (knights) return !bishops && !more_than_one(knights);", "if (knights) return !bishops;"),
    ("G: lance de peao nao zera o contador de meios-lances", "src/position.cpp", "if (st.captured != NO_PIECE || type_of(moving) == PAWN) halfmove_ = 0;", "if (st.captured != NO_PIECE) halfmove_ = 0;"),
]


def main():
    posicoes = sys.argv[1] if len(sys.argv) > 1 else "300000"
    sobreviveram = []
    # o primeiro é o controle, sem defeito: se ele falhar, "detectado" não quer dizer nada
    for nome, arquivo, velho, novo in [("controle", "src/position.cpp", "", "")] + MUTANTES:
        with tempfile.TemporaryDirectory() as pasta:
            pasta = pathlib.Path(pasta)
            shutil.copytree(RAIZ / "src", pasta / "src")
            (pasta / "tests").mkdir()
            shutil.copy(RAIZ / "tests/fuzz.cpp", pasta / "tests/fuzz.cpp")
            alvo = pasta / arquivo
            texto = alvo.read_text(encoding="utf-8")
            if velho and texto.count(velho) != 1:
                print("ERRO DO SCRIPT: trecho de '%s' aparece %d vezes (precisa ser 1)" % (nome, texto.count(velho)))
                return 2
            if velho:
                alvo.write_text(texto.replace(velho, novo), encoding="utf-8")
            c = subprocess.run(["g++", "-std=c++17", "-O2", "-DNDEBUG", "-static", *FONTES, "-o", "fuzz.exe"], cwd=pasta, capture_output=True)
            if c.returncode:
                print("NAO COMPILOU: " + nome)
                return 2
            try:
                r = subprocess.run([str(pasta / "fuzz.exe"), posicoes, "1"], cwd=pasta, capture_output=True, timeout=300)
                saida, codigo = r.stdout.decode("utf-8", "replace"), r.returncode
            except subprocess.TimeoutExpired:
                saida, codigo = "TIMEOUT", -999
        morreu = codigo != 0
        if not velho:
            if morreu:
                print("ERRO DO SCRIPT: o motor sem defeito falhou no fuzzer [codigo %d]" % codigo)
                return 2
            continue
        if not morreu:
            sobreviveram.append(nome)
        primeira = next((l for l in saida.splitlines() if l.startswith("VIOLACAO")), "")
        print("%-10s %s  [codigo %d]" % ("DETECTADO" if morreu else "SOBREVIVEU", nome, codigo))
        if primeira:
            print("           " + primeira[:120].encode("ascii", "replace").decode())
    print("%d de %d mutantes detectados" % (len(MUTANTES) - len(sobreviveram), len(MUTANTES)))
    return 1 if sobreviveram else 0


if __name__ == "__main__":
    sys.exit(main())
