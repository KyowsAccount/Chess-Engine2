// Só entra no build CHESS_BMI2, e é o único arquivo dele compilado sem -mbmi2. Roda antes dos inicializadores dos outros
// arquivos (prioridade 101, a primeira livre): numa CPU sem BMI2 avisa e sai, em vez de cair numa instrução ilegal.
#include <cstdio>
#include <cstdlib>

__attribute__((constructor(101))) static void require_bmi2() {
  __builtin_cpu_init();
  if (__builtin_cpu_supports("bmi2")) return;
  std::puts("info string erro: esta CPU nao tem BMI2; use o motor generico (CHESS_BMI2=OFF)");
  std::fflush(stdout);
  std::_Exit(1);
}
