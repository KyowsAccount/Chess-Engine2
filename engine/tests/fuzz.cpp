// Fuzzing em processo (meta da Fase 5: zero violação em 10 milhões de posições).
// Uso: fuzz [posições = 1000000] [semente = 1]
//
// Joga partidas aleatórias, corrompe FENs e faz buscas curtas, conferindo invariantes da Position. O build Release define
// NDEBUG (assert desligado), então cada conferência é um `if`. Sai com 1 se alguma falhar. A semente fixa torna a rodada
// reproduzível em qualquer PC.
#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <utility>

#include "../src/bitboard.h"
#include "../src/eval.h"
#include "../src/movegen.h"
#include "../src/position.h"
#include "../src/search.h"

using namespace chess;

namespace {

struct Rng {  // xorshift64*: rápido e igual em todo PC
  uint64_t s;
  explicit Rng(uint64_t semente) : s(semente * 0x9E3779B97F4A7C15ull + 1) {}
  uint64_t next() {
    s ^= s >> 12;
    s ^= s << 25;
    s ^= s >> 27;
    return s * 0x2545F4914F6CDD1Dull;
  }
  uint32_t below(uint32_t n) { return n ? uint32_t(next() % n) : 0; }
};

uint64_t g_violacoes = 0;
int g_max_lances = 0;

void violacao(const char* o_que, const std::string& fen, const std::string& detalhe = "") {
  if (++g_violacoes <= 8) std::printf("VIOLACAO: %s | %s | %s\n", o_que, fen.c_str(), detalhe.c_str());
}

// Tudo o que a Position mostra por fora, para comparar antes e depois de fazer e desfazer um lance.
struct Foto {
  Piece casas[64];
  Bitboard ocupadas;
  int vez, roque, ep, meios;
  uint64_t chave;
  explicit Foto(const Position& p)
      : ocupadas(p.occupied()), vez(p.side_to_move()), roque(p.castling_rights()), ep(p.ep_square()), meios(p.halfmove()),
        chave(p.key()) {
    for (int s = 0; s < 64; ++s) casas[s] = p.piece_on(s);
  }
  bool operator==(const Foto& o) const {
    for (int s = 0; s < 64; ++s)
      if (casas[s] != o.casas[s]) return false;
    return ocupadas == o.ocupadas && vez == o.vez && roque == o.roque && ep == o.ep && meios == o.meios && chave == o.chave;
  }
};

// O que tem de valer em QUALQUER posição que a Position aceite ou alcance.
bool estrutura_ok(const Position& p, const char* contexto) {
  Bitboard vistas[2][7] = {};
  for (Square s = 0; s < 64; ++s) {
    const Piece pc = p.piece_on(s);
    if (pc == NO_PIECE) continue;
    if (!((pc >= 1 && pc <= 6) || (pc >= 9 && pc <= 14))) {
      violacao("peça inválida no tabuleiro", p.fen(), std::string(contexto) + " valor " + std::to_string(pc));
      return false;
    }
    vistas[color_of(pc)][type_of(pc)] |= Bitboard(1) << s;
    if (type_of(pc) == PAWN && (rank_of(s) == 0 || rank_of(s) == 7)) {
      violacao("peão na primeira ou na última fileira", p.fen(), contexto);
      return false;
    }
  }
  for (int c = 0; c < 2; ++c)
    for (int t = PAWN; t <= KING; ++t)
      if (vistas[c][t] != p.pieces(Color(c), PieceType(t))) {
        violacao("bitboard diferente do tabuleiro", p.fen(), contexto);
        return false;
      }
  if (popcount(p.pieces(WHITE, KING)) != 1 || popcount(p.pieces(BLACK, KING)) != 1) {
    violacao("não há exatamente um rei por lado", p.fen(), contexto);
    return false;
  }
  if (p.pieces(WHITE) & p.pieces(BLACK)) {
    violacao("casa ocupada pelas duas cores", p.fen(), contexto);
    return false;
  }
  const Color vez = p.side_to_move();
  if (p.attackers_to(p.king_square(~vez), p.occupied()) & p.pieces(vez)) {
    violacao("o lado que acabou de jogar deixou o rei em xeque", p.fen(), contexto);
    return false;
  }
  // F21: a casa de en passant só existe se o lado da vez tem um peão ao lado do peão que acabou de avançar.
  if (p.ep_square() != NO_SQUARE) {
    const Square avancou = p.ep_square() + (vez == WHITE ? -8 : 8);
    const Piece meu = make_piece(vez, PAWN);
    if (!((file_of(avancou) > 0 && p.piece_on(avancou - 1) == meu) || (file_of(avancou) < 7 && p.piece_on(avancou + 1) == meu))) {
      violacao("en passant sem peão para capturar", p.fen(), contexto);
      return false;
    }
  }
  return true;
}

// Lances legais da posição, conferindo o limite do vetor (movegen.h: 256).
bool lances_ok(const Position& p, MoveList& lista, const char* contexto) {
  generate_legal(p, lista);
  if (lista.count > g_max_lances) g_max_lances = lista.count;
  if (lista.count > 218) {  // o máximo conhecido numa posição legal
    violacao("mais de 218 lances legais", p.fen(), contexto);
    return false;
  }
  return true;
}

void conferir_chave(Position& p, const char* contexto) {
  if (p.key() != p.compute_key()) violacao("chave incremental diferente do recálculo", p.fen(), contexto);
}

uint64_t g_soma = 1469598103934665603ull;  // soma de verificação das chaves da rodada: igual em qualquer PC e compilador

// O número do lance completo só existe no FEN (a Position não o expõe).
int fullmove_de(const Position& p) {
  const std::string f = p.fen();
  return std::atoi(f.c_str() + f.rfind(' ') + 1);
}

// O que o regulamento diz de um lance, recalculado sem usar o gerador nem a Position: o fuzzer só provaria consistência
// interna se confiasse nos mesmos caminhos que testa. `antes` é a foto de antes do lance.
void pos_condicoes(const Position& p, const Foto& antes, Move m) {
  const Color eu = Color(antes.vez);
  const Square de = m.from(), para = m.to();
  const Piece movida = antes.casas[de];
  const bool captura = m.is_capture();
  const std::string lance = move_to_uci(m);
  if (p.side_to_move() != ~eu) violacao("a vez não trocou", p.fen(), lance);
  if (p.piece_on(de) != NO_PIECE) violacao("a casa de origem não ficou vazia", p.fen(), lance);
  const Piece esperada = m.is_promotion() ? make_piece(eu, m.promotion_type()) : movida;
  if (p.piece_on(para) != esperada) violacao("peça errada na casa de destino", p.fen(), lance);
  const int meios = (captura || type_of(movida) == PAWN) ? 0 : antes.meios + 1;
  if (p.halfmove() != meios) violacao("contador de meios-lances errado", p.fen(), lance);
  // F21: a casa de en passant só entra na posição se um peão adversário está ao lado do peão que avançou (olhando o
  // tabuleiro, sem usar PawnAttacks, que é o que a Position usa).
  bool peao_ao_lado = false;
  if (m.flags() == DOUBLE_PUSH) {
    const Piece inimigo = make_piece(~eu, PAWN);
    peao_ao_lado = (file_of(para) > 0 && p.piece_on(para - 1) == inimigo) || (file_of(para) < 7 && p.piece_on(para + 1) == inimigo);
  }
  const Square ep = peao_ao_lado ? Square((de + para) / 2) : NO_SQUARE;
  if (p.ep_square() != ep) violacao("casa de en passant errada", p.fen(), lance);
  if (p.castling_rights() & ~antes.roque) violacao("direito de roque apareceu do nada", p.fen(), lance);
  if (popcount(p.occupied()) != popcount(antes.ocupadas) - (captura ? 1 : 0)) violacao("quantidade de peças errada", p.fen(), lance);
}

// A busca tem de devolver um lance legal (ou nenhum, se não há) e deixar a posição como estava.
void busca_curta(Position& p) {
  const Foto antes(p);
  Limits limites;
  limites.max_depth = 2;
  std::atomic<bool> parar{false};
  const SearchResult r = search(p, limites, parar, InfoCallback());
  if (!(Foto(p) == antes)) violacao("a busca alterou a posição", p.fen());
  MoveList lista;
  generate_legal(p, lista);
  bool legal = lista.count == 0 && r.best.data == 0;
  for (const Move m : lista)
    if (m == r.best) legal = true;
  if (!legal) violacao("a busca devolveu um lance que não é legal", p.fen(), move_to_uci(r.best));
}

std::string corromper(Rng& rng, std::string fen) {
  const int vezes = 1 + int(rng.below(3));
  for (int i = 0; i < vezes && !fen.empty(); ++i) {
    switch (rng.below(5)) {
      case 0: fen[rng.below(uint32_t(fen.size()))] = char(rng.below(256)); break;  // qualquer byte, inclusive NUL
      case 1: fen.erase(rng.below(uint32_t(fen.size())), 1 + rng.below(3)); break;
      case 2: fen.insert(rng.below(uint32_t(fen.size()) + 1), 1, char(rng.below(256))); break;
      case 3: fen.resize(rng.below(uint32_t(fen.size()) + 1)); break;
      default: std::swap(fen[rng.below(uint32_t(fen.size()))], fen[rng.below(uint32_t(fen.size()))]); break;
    }
  }
  return fen;
}

// Uma FEN corrompida: recusada tem de deixar a posição como estava; aceita tem de ser uma posição sã.
void testar_fen(Position& p, const std::string& fen, Rng& rng) {
  const Foto antes(p);
  if (!p.set_fen(fen)) {
    if (!(Foto(p) == antes)) violacao("FEN recusada mudou a posição", p.fen(), fen);
    return;
  }
  if (!estrutura_ok(p, "FEN aceita")) return;
  conferir_chave(p, "FEN aceita");
  MoveList lista;
  if (!lances_ok(p, lista, "FEN aceita") || lista.count == 0) return;
  const Move m = lista.moves[rng.below(uint32_t(lista.count))];
  const Foto depois_do_fen(p);
  StateInfo st;
  p.do_move(m, st);
  conferir_chave(p, "lance depois de FEN aceita");
  p.undo_move(m, st);
  if (!(Foto(p) == depois_do_fen)) violacao("undo não restaurou depois de FEN aceita", p.fen(), fen);
}

const char* const INICIOS[] = {
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
    "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
    "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",
    "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8",
    "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10",
};
constexpr int N_INICIOS = int(sizeof(INICIOS) / sizeof(INICIOS[0]));

// Entradas que já derrubaram o motor (F1 e F12): têm de ser recusadas, ou aceitas como posição sã.
const char* const CONHECIDAS[] = {
    "kBQQQQQQ/BR5Q/Q6Q/Q6Q/Q6Q/Q6Q/Q6Q/QQQQQQQK w - - 0 1",         // F1: 271 lances legais
    "knQ1QQQQ/ppQ4Q/Q6Q/3Q3Q/Q6Q/Q6Q/1Q5Q/1QQQQQQK w - - 0 1",      // F1: 257 lances
};

}  // namespace

int main(int argc, char** argv) {
  const uint64_t alvo = argc > 1 ? std::strtoull(argv[1], nullptr, 10) : 1000000;
  const uint64_t semente = argc > 2 ? std::strtoull(argv[2], nullptr, 10) : 1;
  // `fuzz N semente dump K` também imprime K posições ("FEN ...") espaçadas pela rodada, para o perft diferencial
  // (engine/tests/perft_diff.py). Não consome números aleatórios: a soma de verificação não muda.
  const uint64_t quantas = (argc > 4 && std::string(argv[3]) == "dump") ? std::strtoull(argv[4], nullptr, 10) : 0;
  const uint64_t passo = quantas ? (alvo / quantas > 0 ? alvo / quantas : 1) : 0;
  uint64_t despejadas = 0;
  std::setvbuf(stdout, nullptr, _IONBF, 0);  // um trap do UBSan encerra o processo: sem isto a violação não chegaria a sair
#ifdef FUZZ_UBSAN
  std::printf("fuzz: UBSan trap e asserts da libstdc++ ligados\n");
#else
  std::printf("fuzz: SEM UBSan (o compilador não aceitou as flags)\n");
#endif
  init_bitboards();
  tt_resize(4);
  Rng rng(semente);
  Position p;
  uint64_t posicoes = 0, fens = 0, buscas = 0, partidas = 0;
  const auto inicio = std::chrono::steady_clock::now();

  // Entradas conhecidas e o byte NUL (F12) antes de tudo.
  for (const char* fen : CONHECIDAS) {
    if (p.set_fen(fen)) violacao("FEN com material impossível foi aceita", fen, "F1");
  }
  // F21: FEN com casa de en passant que ninguém pode capturar é aceito, e a casa é ignorada (estrutura_ok confere).
  const char* const ep_sem_peao = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
  if (!p.set_fen(ep_sem_peao)) violacao("FEN com en passant sem peão foi recusada", ep_sem_peao);
  else estrutura_ok(p, "FEN com en passant sem peão");
  // F9: as 10 posições de docs/research/fase-5/fide-empates.md (Lei 5.2.2 da FIDE), com a classificação do documento.
  struct Morta {
    const char* fen;
    bool morta;
  };
  static const Morta MORTAS[] = {
      {"8/8/8/4k3/8/8/8/4K3 w - - 0 1", true},     {"8/8/8/4k3/8/8/8/3BK3 w - - 0 1", true},
      {"8/8/8/4k3/8/8/8/3NK3 w - - 0 1", true},    {"5b2/8/8/4k3/8/8/8/2B1K3 w - - 0 1", true},
      {"8/5b2/8/4k3/8/8/8/2B1K3 w - - 0 1", false}, {"8/8/8/4k3/8/B7/8/2B1K3 w - - 0 1", true},
      {"8/8/8/4k3/8/8/8/2NNK3 w - - 0 1", false},  {"8/8/8/4kn2/8/8/8/3NK3 w - - 0 1", false},
      {"8/8/8/4k3/8/8/p7/2B1K3 w - - 0 1", false}, {"8/8/8/4k3/8/8/8/R3K3 w - - 0 1", false},
  };
  for (const Morta& m : MORTAS) {
    if (!p.set_fen(m.fen)) violacao("FEN de fide-empates.md recusada", m.fen);
    else if (p.insufficient_material() != m.morta)
      violacao("posição morta classificada errado", m.fen, m.morta ? "devia ser morta" : "não é morta");
  }
  std::string com_nul = INICIOS[0];
  com_nul[3] = '\0';
  testar_fen(p, com_nul, rng);

  while (posicoes + fens < alvo) {
    if (!p.set_fen(INICIOS[rng.below(N_INICIOS)])) {
      violacao("FEN do corpus recusada", INICIOS[0]);
      break;
    }
    ++partidas;
    for (int ply = 0; ply < 400 && posicoes + fens < alvo; ++ply) {
      MoveList lista;
      if (!lances_ok(p, lista, "partida") || lista.count == 0 || p.halfmove() >= 150) break;
      const Move m = lista.moves[rng.below(uint32_t(lista.count))];
      const Foto antes(p);
      const bool roque = m.flags() == KING_CASTLE || m.flags() == QUEEN_CASTLE;
      Position antes_do_roque;
      if (roque) {  // regulamento: o rei não roca em xeque, nem passa ou termina em casa atacada (olha a posição de ANTES)
        antes_do_roque = p;
        const Color eles = ~p.side_to_move();
        for (const Square s : {m.from(), Square((m.from() + m.to()) / 2), m.to()})
          if (antes_do_roque.attackers_to(s, antes_do_roque.occupied()) & antes_do_roque.pieces(eles))
            violacao("roque com rei ou casa de passagem atacados", p.fen(), move_to_uci(m));
      }
      const bool completo = ((posicoes + 1) & 7) == 0;  // a cada 8 lances: número do lance completo e desfazer
      const int fullmove_antes = completo ? fullmove_de(p) : 0;
      StateInfo st;
      p.do_move(m, st);
      ++posicoes;
      g_soma = (g_soma ^ p.key()) * 1099511628211ull;
      conferir_chave(p, "depois de do_move");
      if (!estrutura_ok(p, "depois de do_move")) break;
      pos_condicoes(p, antes, m);
      if (quantas && despejadas < quantas && posicoes % passo == 0) {
        std::printf("FEN %s\n", p.fen().c_str());
        ++despejadas;
      }
      if (completo) {
        if (fullmove_de(p) != fullmove_antes + (antes.vez == BLACK ? 1 : 0)) violacao("número do lance completo errado", p.fen(), move_to_uci(m));
        p.undo_move(m, st);  // desfaz e refaz: a posição de antes tem de voltar inteira
        if (!(Foto(p) == antes) || fullmove_de(p) != fullmove_antes) {
          violacao("undo_move não restaurou a posição", p.fen(), move_to_uci(m));
          break;
        }
        p.do_move(m, st);
      }
      if ((posicoes & 63) == 0) {  // FEN de ida e volta
        Position q;
        if (!q.set_fen(p.fen())) violacao("FEN gerada pela própria Position foi recusada", p.fen());
        else if (q.fen() != p.fen() || q.key() != p.key()) violacao("FEN de ida e volta diferente", p.fen(), q.fen());
      }
      if ((posicoes & 31) == 0) {  // um FEN corrompido a cada 32 lances
        Position outra = p;
        testar_fen(outra, corromper(rng, p.fen()), rng);
        ++fens;
      }
      if ((posicoes & 255) == 0 && evaluate(p) >= VALUE_MATE) violacao("avaliação estática fora da faixa", p.fen());
      if ((posicoes & 4095) == 0) {
        busca_curta(p);
        ++buscas;
      }
    }
  }

  const double segundos = std::chrono::duration<double>(std::chrono::steady_clock::now() - inicio).count();
  std::printf("fuzz: posicoes=%llu fens_corrompidos=%llu buscas=%llu partidas=%llu semente=%llu max_lances=%d tempo=%.1fs violacoes=%llu checksum=%016llx\n",
              (unsigned long long)posicoes, (unsigned long long)fens, (unsigned long long)buscas,
              (unsigned long long)partidas, (unsigned long long)semente, g_max_lances, segundos,
              (unsigned long long)g_violacoes, (unsigned long long)g_soma);
  return g_violacoes ? 1 : 0;
}
