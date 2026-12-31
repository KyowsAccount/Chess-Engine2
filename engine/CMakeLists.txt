cmake_minimum_required(VERSION 3.16)
project(chess_engine CXX)

# Sem tipo de build escolhido, usa Release: perft com 119 milhões de nós
# fica lento demais em Debug.
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release CACHE STRING "Tipo de build" FORCE)
endif()

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_compile_options(-Wall -Wextra)
find_package(Threads REQUIRED)
set(CMAKE_CXX_FLAGS_RELEASE "-O3 -DNDEBUG")

# MinGW: as bibliotecas vão dentro do executável. Sem isso ele carrega a libstdc++ que estiver primeiro no PATH (a do Git,
# por exemplo) e cai ao abrir um arquivo, como o do EvalFile.
if(MINGW)
  add_link_options(-static)
endif()

# A rede (ADR 0005) usa AVX2 quando ligado; sem ele o mesmo código calcula os mesmos inteiros, só mais devagar.
option(CHESS_AVX2 "Compila a rede com AVX2 (a CPU precisa ter AVX2)" ON)
if(CHESS_AVX2 AND CMAKE_SYSTEM_PROCESSOR MATCHES "x86_64|AMD64")
  set_source_files_properties(src/nnue.cpp PROPERTIES COMPILE_FLAGS "-mavx2")
  # contar bits numa instrução (CPUs de 2008 em diante). BMI ficaria de fora de CPUs com AVX mas sem AVX2, que ainda rodam.
  add_compile_options(-mpopcnt)
  # o uci.cpp confere a CPU antes de carregar a rede embutida
  set_source_files_properties(src/uci.cpp PROPERTIES COMPILE_DEFINITIONS CHESS_REDE_AVX2)
endif()

set(CHESS_CORE src/bitboard.cpp src/position.cpp src/movegen.cpp src/nnue.cpp)

# Ataques de torre e bispo por PEXT/PDEP com tabela de 16 bits (ADR 0009). Vale para a pasta inteira: a estrutura fica num
# header, e metade dos arquivos com uma versão e metade com outra quebraria o programa. Use uma pasta de build só para ele.
option(CHESS_BMI2 "Ataques por PEXT/PDEP (a CPU precisa ter BMI2)" OFF)
if(CHESS_BMI2)
  if(NOT CMAKE_SYSTEM_PROCESSOR MATCHES "x86_64|AMD64")
    message(FATAL_ERROR "CHESS_BMI2 só existe em x86-64")
  endif()
  add_compile_options(-mbmi2)
  add_compile_definitions(CHESS_BMI2)
  # O aviso de CPU sem BMI2 tem que rodar antes de tudo, então ele mesmo não pode usar BMI2.
  set_source_files_properties(src/cpu_bmi2.cpp PROPERTIES COMPILE_FLAGS "-mno-bmi2")
  list(APPEND CHESS_CORE src/cpu_bmi2.cpp)
endif()

add_executable(chess_engine
  src/main.cpp
  ${CHESS_CORE}
  src/perft.cpp
  src/eval.cpp
  src/search.cpp
  src/uci.cpp
)

target_link_libraries(chess_engine PRIVATE Threads::Threads)

# A rede padrão vai dentro do executável (nets/README.md). Trocar o arquivo refaz o header.
set(ENTRADA ${CMAKE_SOURCE_DIR}/nets/mapinguari-g3.mnue)
set(SAIDA ${CMAKE_BINARY_DIR}/gerado/rede_embutida.h)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${ENTRADA})
include(cmake/embutir.cmake)
target_include_directories(chess_engine PRIVATE ${CMAKE_BINARY_DIR}/gerado)

add_test(NAME datagen_rede
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/datagen_rede.sh $<TARGET_FILE:datagen> $<TARGET_FILE:chess_engine>)
add_test(NAME datagen_inicios
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/datagen_inicios.sh $<TARGET_FILE:datagen>)

# Fuzzing em processo (Fase 5): partidas aleatórias, FENs corrompidos e buscas curtas, conferindo invariantes da Position.
add_executable(fuzz
  tests/fuzz.cpp
  ${CHESS_CORE}
  src/eval.cpp
  src/search.cpp
)
target_link_libraries(fuzz PRIVATE Threads::Threads)

# Gera posições de autojogo para treinar a rede (ADR 0003). Ferramenta à parte: não entra no motor nem no site.
add_executable(datagen
  datagen/datagen.cpp
  ${CHESS_CORE}
  src/eval.cpp
  src/search.cpp
)
target_link_libraries(datagen PRIVATE Threads::Threads)
target_include_directories(datagen PRIVATE ${CMAKE_BINARY_DIR}/gerado)

# Só neste alvo: comportamento indefinido vira parada imediata (modo trap, sem biblioteca de execução, então liga também no
# MinGW) e a libstdc++ confere os índices dos contêineres. O Release define NDEBUG, que desliga os assert. O ASan (memória)
# só existe em Linux: não testado aqui.
include(CheckCXXSourceCompiles)
set(CMAKE_REQUIRED_FLAGS "-fsanitize=undefined -fsanitize-undefined-trap-on-error")
check_cxx_source_compiles("int main() { return 0; }" FUZZ_TEM_UBSAN_TRAP)
unset(CMAKE_REQUIRED_FLAGS)
if(FUZZ_TEM_UBSAN_TRAP)
  target_compile_options(fuzz PRIVATE -fsanitize=undefined -fsanitize-undefined-trap-on-error -D_GLIBCXX_ASSERTIONS)
  target_compile_definitions(fuzz PRIVATE FUZZ_UBSAN=1)
  target_link_options(fuzz PRIVATE -fsanitize=undefined -fsanitize-undefined-trap-on-error)
else()
  message(WARNING "fuzz: o compilador não aceitou -fsanitize=undefined (modo trap); o fuzzer roda SEM UBSan")
endif()

enable_testing()

add_executable(history_test tests/history_test.cpp)
add_test(NAME history COMMAND history_test)

add_executable(see_test tests/see_test.cpp ${CHESS_CORE})
add_test(NAME see COMMAND see_test)

add_executable(attacks_test tests/attacks_test.cpp)
if(CHESS_BMI2)
  target_sources(attacks_test PRIVATE src/cpu_bmi2.cpp)
endif()
add_test(NAME attacks COMMAND attacks_test)

add_executable(nnue_test tests/nnue_test.cpp ${CHESS_CORE})
add_test(NAME nnue COMMAND nnue_test)
# A soma de verificação das chaves da rodada confere a reprodutibilidade (mesma semente, mesmo resultado, em qualquer PC).
# Mudar o fuzzer, o corpus ou o gerador de números aleatórios muda a soma: reconferir e atualizar aqui.
add_test(NAME fuzz_curto COMMAND fuzz 300000 1)
set_tests_properties(fuzz_curto PROPERTIES TIMEOUT 120
                     PASS_REGULAR_EXPRESSION "violacoes=0 checksum=31ac916610c230d7")
add_test(NAME perft_quick
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/perft.sh $<TARGET_FILE:chess_engine> quick)
add_test(NAME perft_keys
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/perft.sh $<TARGET_FILE:chess_engine> keys)
add_test(NAME uci_tactics
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/uci_tactics.sh $<TARGET_FILE:chess_engine>)
add_test(NAME search_baseline
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/search_baseline.sh $<TARGET_FILE:chess_engine>)
add_test(NAME search_baseline_rede
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/search_baseline.sh $<TARGET_FILE:chess_engine> check rede)
add_test(NAME perft_full
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/perft.sh $<TARGET_FILE:chess_engine> full)

# Robustez do UCI com o stdin aberto (python, só biblioteca padrão). No Windows o "python" da Microsoft Store é um
# atalho que não roda nada, por isso "py" vem antes. Sem Python o teste simplesmente não é registrado.
find_program(PYTHON_EXE NAMES py python3 python)
if(PYTHON_EXE)
  add_test(NAME uci_robust
           COMMAND ${PYTHON_EXE} ${CMAKE_SOURCE_DIR}/tests/uci_robust.py $<TARGET_FILE:chess_engine>)
  set_tests_properties(uci_robust PROPERTIES TIMEOUT 180)

  # Fórmulas de docs/matematica.md (só biblioteca padrão; os valores esperados vêm de fontes externas).
  if(EXISTS ${CMAKE_SOURCE_DIR}/../tools/matematica/test_matematica.py)
    add_test(NAME matematica
             COMMAND ${PYTHON_EXE} ${CMAKE_SOURCE_DIR}/../tools/matematica/test_matematica.py)
    set_tests_properties(matematica PROPERTIES TIMEOUT 60)
  endif()
endif()
