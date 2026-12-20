# Atalhos da engine. Rode no Git Bash (os testes e os comandos abaixo usam bash).
# No Windows o GNU make do MinGW se chama mingw32-make: digite `mingw32-make bench`. No Linux, `make bench`.
# Qualquer variável pode ser trocada na linha de comando, por exemplo: mingw32-make sprt OLD=versions/abc1234/chess_engine.exe ELO1=3
#
#   bench       compila e imprime o total de nós de uma busca fixa (a assinatura da busca)
#   test        todos os testes do motor (ctest)
#   perft-deep  perft até os maiores valores da Chess Programming Wiki que cabem em minutos
#   fuzz-10m    fuzzing em processo de 10 milhões de posições (semente fixa)
#   sprt        teste SPRT do motor atual contra OLD (binário da versão anterior): aceita ou rejeita a mudança
#   elo         partidas contra o Stockfish 19 limitado a SF_ELO: mede o Elo na escala UCI_Elo do Stockfish
#
# Programas externos (fastchess, Stockfish 19, aberturas) ficam FORA do repositório, em TOOLS.

ifeq ($(OS),Windows_NT)
  EXE   := .exe
  TOOLS ?= $(subst \,/,$(USERPROFILE))/Tools
  FASTCHESS ?= $(TOOLS)/fastchess/fastchess-windows-x86-64/fastchess.exe
  STOCKFISH ?= $(TOOLS)/stockfish19/stockfish/stockfish-windows-x86-64-universal.exe
  PY ?= py
else
  EXE   :=
  TOOLS ?= $(HOME)/Tools
  FASTCHESS ?= $(TOOLS)/fastchess/fastchess
  STOCKFISH ?= $(TOOLS)/stockfish19/stockfish
  PY ?= python3
endif

# Caminho absoluto: o Windows não cria o processo do fastchess a partir de "build/chess_engine.exe".
ENGINE  ?= $(CURDIR)/build/chess_engine$(EXE)
BOOK    ?= $(TOOLS)/books/UHO_Lichess_4852_v1.epd
BOOK_SF ?= $(TOOLS)/books/8moves_v3.pgn

# SPRT: elo0=0 e elo1=5 (ou 3 para mudanças pequenas), erro tipo I e II de 5%. "logistic" = Elo comum (o padrão do
# fastchess é "normalized", em outra unidade). ROUNDS é só o teto: o teste para sozinho quando decide.
OLD    ?=
TC     ?= 8+0.08
CONC   ?= 3
ELO0   ?= 0
ELO1   ?= 5
ROUNDS ?= 100000
SEED   ?= 1

# Elo contra o Stockfish: Move Overhead=20 é obrigatório (com 50 o Stockfish joga em profundidade 1 e a rodada não vale).
SF_ELO    ?= 2000
SF_TC     ?= 2+0.03
SF_ROUNDS ?= 50

.PHONY: build bench test perft-deep perft-diff fuzz-10m sprt elo

build:
	cmake -S engine -B build -G Ninja
	cmake --build build

bench: build
	$(ENGINE) bench

test: build
	ctest --test-dir build --output-on-failure

perft-deep: build
	bash engine/tests/perft.sh $(ENGINE) deep

# Juiz externo dos lances: perft por lance contra o Stockfish 19 em posições de partidas aleatórias (pula se não houver Stockfish).
perft-diff: build
	$(PY) engine/tests/perft_diff.py $(ENGINE) $(STOCKFISH) $(CURDIR)/build/fuzz$(EXE)

# Fuzzing de 10 milhões de posições (meta da Fase 5). Semente fixa: a rodada se repete em qualquer PC.
fuzz-10m: build
	$(CURDIR)/build/fuzz$(EXE) 10000000 1

sprt: build
	$(if $(OLD),,$(error uso: sprt OLD=<binario da versao anterior> [ELO1=3] [TC=8+0.08]))
	$(FASTCHESS) -engine cmd=$(ENGINE) name=novo -engine cmd=$(OLD) name=antigo \
	  -each tc=$(TC) option.Hash=16 \
	  -openings file=$(BOOK) format=epd order=random -srand $(SEED) \
	  -sprt elo0=$(ELO0) elo1=$(ELO1) alpha=0.05 beta=0.05 model=logistic \
	  -rounds $(ROUNDS) -repeat -concurrency $(CONC) -ratinginterval 10 \
	  -draw movenumber=60 movecount=10 score=15 -resign movecount=5 score=1000 \
	  -pgnout file=build/sprt.pgn

elo: build
	$(FASTCHESS) -engine cmd=$(ENGINE) name=mapinguari option.Hash=16 \
	  -engine cmd=$(STOCKFISH) name=stockfish19 option.Threads=1 option.Hash=16 "option.Move Overhead=20" \
	  option.UCI_LimitStrength=true option.UCI_Elo=$(SF_ELO) \
	  -each tc=$(SF_TC) \
	  -openings file=$(BOOK_SF) format=pgn order=random -srand $(SEED) \
	  -rounds $(SF_ROUNDS) -repeat -concurrency $(CONC) -ratinginterval 10 \
	  -pgnout file=build/elo-$(SF_ELO).pgn
