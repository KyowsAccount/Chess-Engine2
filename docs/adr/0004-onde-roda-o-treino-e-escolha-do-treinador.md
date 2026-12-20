# ADR 0004: onde roda o treino e qual treinador usar

**Status:** proposto, **aguarda decisão do usuário** (Fase 3) · **Data:** 2026-12-20, revisado no mesmo dia

## Contexto
Este PC (i3-9100, GT 1030 de 2 GB) provavelmente não treina uma rede, mas isso é **não verificado** nos dois sentidos: o `nvidia-smi` mostra "CUDA 13.0", que é o máximo do driver e não prova suporte da placa pelo PyTorch ou pelo Bullet. Verificação barata: `python -c "import torch; print(torch.cuda.is_available(), torch.cuda.get_arch_list())"` e conferir se a arquitetura da placa aparece. O treino vai para outro PC com GPU. A recusa de instalar Rust vale **para este PC**; não impede o PC de treino de usá-lo, se você aprovar lá.

## Opções de treinador
- **A. Treinador próprio, Python/PyTorch**, para `(768 → N)×2 → 1`. Código nosso, sem licença copiada; dá mais trabalho e exige testar a perda e a quantização.
- **B. Bullet** (MIT, Rust). Caminho comum para redes pequenas. Exige Rust e CUDA no PC de treino; treino só em CPU **não verificado**.
- **C. nnue-pytorch** (GPL-3.0, Python). Feito para a arquitetura do Stockfish; pesado, e a licença contamina quem copiar código.

## Opções de rótulos
- **Do próprio Mapinguari:** como o prompt da Fase 3 pede. Mais lento, e a rede aprende a avaliação do motor.
- **Do Lichess:** 418.731.891 posições avaliadas pelo Stockfish, CC0, só em fluxo. Rótulos mais fortes e de graça, mas **sem resultado de partida** (o formato do ADR 0003 tem a variante com `?`), com qualidade não uniforme, e a avaliação é do Stockfish.
- **Mistura:** Lichess para começar, rótulos próprios nas gerações seguintes.

## Decisão
**Nenhuma ainda.** O formato de dados do ADR 0003 serve às três opções de treinador. Para as opções de rótulo, serve com a variante sem resultado; as linhas do Lichess só treinam com λ = 1.

## Medições que faltam para decidir
- **Velocidade de geração de dados:** já pode ser medida hoje, sem `datagen`, com um laço de `go nodes N` por UCI. Estimativa de guardanapo, **não medida**: ~2,2 milhões de nós/s por núcleo e 5.000 nós por posição dão cerca de 440 posições/s por núcleo.
- **Velocidade da inferência:** micro-benchmark em C++ puro, com pesos aleatórios e N = 256, em ns por avaliação contra a avaliação clássica. O CMake compila só `-O3 -DNDEBUG`, sem `-march`, ou seja, SSE2.
- **Tamanho em disco:** `wc -c` em 100 mil linhas geradas, vezes o alvo de posições.

## Quando decidir
No início da Fase 3, com a GPU do outro PC identificada e as três medições acima feitas.
