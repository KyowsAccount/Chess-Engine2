---
plugin: grill
date: 2026-12-24
target: engine/src/search.cpp, engine/wasm/wasm_api.cpp, app/src (caminho do lance)
style: Paranoid Mode, reduzido a um agente (edge-cases)
addons: nenhum
agents: grill:edge-cases
---

# Grill: por que o Forte e o Máximo entregariam uma peça

Escopo reduzido de propósito: um sintoma só (o usuário viu um cavalo entregue), então rodou só o agente de casos de borda, sem reconhecimento, segurança, testes nem arquitetura. **Nada abaixo foi reproduzido com um teste vermelho.** "Conferido" quer dizer que li as linhas citadas.

## Veredito

Não há corrida entre Workers nem resultado velho aplicado como lance. A causa provável está na busca: tática no horizonte ou tempo. As medições (`tools/medicoes/taticas.md`) mostram o Forte com 99% de ataque e 97% de defesa em problemas, e 4 entregas em 407 lances de partidas.

## Achados

### [HIGH] Quiescência para mesmo em xeque (conferido, `search.cpp:251-290`)
Aceita a avaliação parada com o rei em xeque e só gera capturas e promoções. Não vê fuga nem mate no fim da linha. Evidência externa de ganho: Berserk `04c2dc9da5` (xeques calmos na quiescência, +5,39 e +7,36 Elo).

### [HIGH] O site corta a busca no tempo exato (conferido, `wasm_api.cpp:187-188`, `search.cpp:490-507`)
Sem prazo extra quando a nota do lance escolhido desaba. O `keep_partial` só troca de lance depois de uma busca completa, então não é o culpado. O SPRT nativo não exercita este caminho (`uci.cpp` tem folga de até 3× e nunca liga `keep_partial`). Medido: nas 2 entregas que o Forte repete sem histórico, o Máximo joga outro lance; nos 12 problemas com falha, o Máximo passa em 4. Sem controle de repetição, a evidência é mista.

### [MEDIUM] Futility sem a guarda de mate (conferido, `search.cpp:373` contra `379-380`)
A LMP exige `best > -MATE_BOUND`; a futility, não. Se o primeiro lance leva mate, os quietos podem ser podados e um limite falso de mate vai para a tabela, que no site sobrevive entre lances. Efeito sobre o sintoma: provavelmente raro.

### [MEDIUM] Rótulo e aprofundamento dividem o processador com o lance (não conferido, `main.js`)
Custa profundidade, nunca chega à profundidade 1.

### [LOW] Suspensão do PC ou da aba durante a busca gera lance raso (não conferido)

### [LOW] `engine-client.js`: um timer velho pode resolver o pedido novo depois de `restart()` (não conferido)
Só atinge o cliente de análise (rótulos e barra), não o que joga.

## Fixing Plan

Uma mudança por vez, cada uma com teste vermelho primeiro e SPRT, como manda o `PLANO.md`.

| Ordem | Mudança | Arquivo | Esforço | Depende de |
|---|---|---|---|---|
| 1 | Conjunto fixo de regressão: as 11 falhas de defesa do Forte, confirmadas com juiz fundo e repetidas 3 vezes | `tools/medicoes/` | 30 min | — |
| 2 | Gerar fugas de xeque na quiescência | `search.cpp` | horas + SPRT | 1 |
| 3 | Guarda `best > -MATE_BOUND` na futility | `search.cpp` | minutos + SPRT | 1 |
| 4 | Prazo extra quando a nota cai, no caminho do site | `wasm_api.cpp`, `search.cpp` | horas; medir no WebAssembly | 1 e um PC com wasi-sdk |
| 5 | Teste do timer no `engine-client.js` | `app/src` | 1 h | — |
