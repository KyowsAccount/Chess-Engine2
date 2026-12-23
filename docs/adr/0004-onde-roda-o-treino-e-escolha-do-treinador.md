# ADR 0004: onde roda o treino e qual treinador usar

**Status:** aceito em 2026-12-22 (PyTorch nesta máquina, autorizado pelo usuário) · **Data da proposta:** 2026-12-20

## Contexto
A proposta de 2026-12-20 supunha um PC sem GPU útil. A Fase 3 começou noutra máquina: Ryzen 5 5600X, 16 GB, **RTX 3050 de 6 GB** (driver 621.47), que o PyTorch usa por CUDA. O usuário autorizou instalar, desde que isolado e removido no fim.

## Opções de treinador
- **A. Treinador próprio em PyTorch** para `(768 → N)×2 → 1`. Código nosso, sem licença copiada.
- **B. Bullet** (Rust). Exige Rust, que não foi aprovado.
- **C. nnue-pytorch** (GPL-3.0). Feito para a arquitetura do Stockfish; grande demais.

## Decisão
**A**, em `tools/nnue/`, com o ambiente em `%USERPROFILE%\Tools\mapinguari-temp\venv` (fora do repositório, apagado ao terminar). **Rótulos do próprio Mapinguari** (autojogo e posições de partidas humanas do Lichess rotuladas pela busca do motor), como o prompt da Fase 3 pede. O Stockfish 19 é só juiz.

## Consequências
- Os dados e os checkpoints somem com a pasta temporária. O repositório guarda a rede final, as sementes, o commit do `datagen` e os parâmetros do treino, que é o que permite refazer.
