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

add_executable(chess_engine
  src/main.cpp
  src/bitboard.cpp
  src/position.cpp
  src/movegen.cpp
  src/perft.cpp
  src/eval.cpp
  src/search.cpp
  src/uci.cpp
)

target_link_libraries(chess_engine PRIVATE Threads::Threads)

enable_testing()
add_test(NAME perft_quick
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/perft.sh $<TARGET_FILE:chess_engine> quick)
add_test(NAME perft_keys
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/perft.sh $<TARGET_FILE:chess_engine> keys)
add_test(NAME uci_tactics
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/uci_tactics.sh $<TARGET_FILE:chess_engine>)
add_test(NAME search_baseline
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/search_baseline.sh $<TARGET_FILE:chess_engine>)
add_test(NAME perft_full
         COMMAND bash ${CMAKE_SOURCE_DIR}/tests/perft.sh $<TARGET_FILE:chess_engine> full)

# Robustez do UCI com o stdin aberto (python, só biblioteca padrão). No Windows o "python" da Microsoft Store é um
# atalho que não roda nada, por isso "py" vem antes. Sem Python o teste simplesmente não é registrado.
find_program(PYTHON_EXE NAMES py python3 python)
if(PYTHON_EXE)
  add_test(NAME uci_robust
           COMMAND ${PYTHON_EXE} ${CMAKE_SOURCE_DIR}/tests/uci_robust.py $<TARGET_FILE:chess_engine>)
  set_tests_properties(uci_robust PROPERTIES TIMEOUT 180)
endif()
