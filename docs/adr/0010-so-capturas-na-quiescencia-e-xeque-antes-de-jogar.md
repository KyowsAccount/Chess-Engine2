# ADR 0010: só capturas na quiescência e teste de xeque antes de jogar

**Status:** aceito em 2026-12-31 · **Quem decide:** usuário

## Contexto
A quiescência gerava todos os lances legais e jogava fora 89% deles. A poda de futilidade executava cada lance só para saber se dava xeque, e desfazia na hora 34% dos lances executados.

## Decisão
1. `generate_captures` gera só capturas, en passant e promoções, na mesma ordem relativa. **Só vale fora de xeque.** Em xeque a quiescência continua pedindo a lista completa.
2. `Position::quiet_gives_check` responde antes de `do_move` se um lance legal e quieto dá xeque, contando xeque descoberto e roque. **Não vale para captura nem promoção.**

As duas valem para todos os motores: genérico, BMI2, PGO e WebAssembly. Margens da poda, ordem dos lances, rede G3, níveis e Elos não mudaram.

## Resultado (Astra, AMD EPYC 9V45, em máquina virtual)
Ganho de velocidade sobre o motor anterior, com IC de 95% por blocos. Refiz a conta a partir dos dados brutos, com um script separado, e os números bateram.

| Motor | Blocos | Só A | Só B | A e B |
|---|---:|---:|---:|---:|
| Genérico | 48 | +6,64% | +9,36% | **+15,53% [14,47; 16,65]** |
| BMI2 | 32 | +5,74% | +8,41% | **+14,59% [14,12; 15,04]** |
| PGO | 32 | +6,00% | +7,86% | **+15,09% [14,49; 15,65]** |
| WebAssembly (Chromium) | 64 | +5,28% | +9,85% | **+15,99% [13,98; 17,82]** |

- **Mesma busca:** 58.368 buscas de profundidade fixa, sem diferença de lance, nota, nós ou linha.
- **Buscas muito curtas (D3) no navegador:** a primeira série de A e B juntos nas posições novas foi inconclusiva (−1,37 a 16,09). Uma repetição de 32 blocos deu +11,96% [8,23; 15,73].
- **Níveis por tempo:** Forte e Máximo visitaram cerca de 17% mais nós no mesmo tempo. Em 1 de 24 posições o Máximo trocou de lance, porque terminou uma iteração que antes o relógio cortava. Os níveis de profundidade fixa jogam igual.

## Conferido no i3-9100 depois de integrar
`bench` 79631 e `ctest` 15/15 no genérico e no BMI2; equivalência com 0 divergências em 277.955 e em 20.868 posições; posição disputada do Máximo idêntica ao motor anterior em todas as profundidades até D21. ASan e UBSan: só a Astra rodou, sem alerta.

## Não medido
Velocidade no i3, no Ryzen e no Android; PGO junto com BMI2; Elo. O ganho em % vale para o EPYC.

## Consequências
- No site desde 2027-01-01, compilado com o wasi-sdk 35: +21% de velocidade no Node da nuvem sobre o motor anterior, com os mesmos nós. Com o clang 18 o ganho quase some (+3%).
- **Voltar:** `git revert` do commit que integrou este ADR.

Dados brutos e relatório da Astra: `docs/research/dados/busca-ab/series.zip`. Análise de origem: `docs/research/pext-pdep-sturtevant/relatorio.md`.
