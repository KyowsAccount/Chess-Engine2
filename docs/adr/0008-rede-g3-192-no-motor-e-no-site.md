# ADR 0008: rede G3-192 no motor e no site

**Status:** aceito para o motor nativo em 2026-12-30 e publicado no site em 2027-01-01, a pedido do usuário, sem a conferência num Android de verdade · **Quem decide:** usuário

## Contexto
A Astra treinou redes maiores com mais dados e entregou a **G3-192 (40M) (E19-parcial)**: 192 neurônios, 40 milhões de posições. A `g2` (128 neurônios, 30 milhões) está no motor e no site desde 28/12. O navegador tem menos fôlego que o PC, e uma rede maior custa tempo por posição.

## Decisão
1. A `g3` é a rede embutida no motor nativo e no WebAssembly. As duas compilações usam o mesmo arquivo, e o `test_wasm` exige os mesmos lances e nós.
2. A `g2` fica em `engine/nets/`, com a referência dela em `engine/tests/search_baseline_rede_g2.txt`. Voltar é trocar o nome da rede em `engine/CMakeLists.txt`, `engine/wasm/build.sh`, `scripts/sanitizers.sh` e no teste `rede_embutida_e_o_padrao`, copiar `search_baseline_rede_g2.txt` sobre `search_baseline_rede.txt` e recompilar. Só para comparar no nativo, basta `EvalFile`.
3. A busca não muda junto. Mudança de busca continua pedindo SPRT próprio.

## Evidência
| Medida | Resultado | Quem mediu |
|---|---|---|
| Partidas contra a `g2`, 2 s + 20 ms, 768 | **+33,6 Elo** [+15,4; +52,0] | Astra; intervalo refeito aqui a partir dos pares |
| Avançado no WebAssembly, 2.048 | **+29,2 Elo** [+17,1; +41,4] | idem |
| 100 ms por lance no WebAssembly, 200 | +24,4 [−12,2; +61,4], inconclusivo | idem |
| Erro no resultado, 100.447 posições nossas | 0,08502 contra 0,08571 da `g2` | este repositório (`portao.py`) |
| Conta do motor contra a independente | 0 divergências em 506 | este repositório (`verificar.py`) |

## Opções consideradas
- **Manter a `g2`:** menor e mais leve, mas perde nas partidas e no erro.
- **G3-192 de 50 milhões (B):** empate técnico com a escolhida em 5.442 partidas; a escolha foi um desempate.
- **G3-256 de 50 milhões:** perdeu para a B por 9,4 Elo. Mais neurônios não bastaram.

## Consequências
- O motor do site cresce cerca de 98 KB.
- O `datagen` passa a rotular com a `g3`. Dados novos e antigos têm rótulos de redes diferentes.
- Os PGNs e os dados de treino da `g3` não vieram no pacote (estão no `Mapinguari-G3-Provas.zip`, da Astra). Sem eles, não dá para reproduzir o treino, nem provar que a nossa validação ficou fora dele.
- A `g3` não foi medida contra o Stockfish com o relógio da escada (`docs/elo.md`).
