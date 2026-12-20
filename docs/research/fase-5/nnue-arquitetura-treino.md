# NNUE: arquitetura, quantização, ferramentas de treino e hardware

Origem: pesquisador (modelo Haiku), 2026-12-20, sem conectores pagos. As fontes primárias (o `nnue.md` do Stockfish e o README completo do Bullet) **não foram lidas inteiras**; o que veio de trecho ou de cópia secundária está marcado. Descrições próprias, sem código de engine.

## Arquitetura e quantização
- **Stockfish HalfKAv2** ([CPW Stockfish NNUE](https://www.chessprogramming.org/Stockfish_NNUE), verificado): 11 × 64 × 64 = 45.056 entradas por lado; oito sub-redes 512×2 → 16 → 32 → 1, escolhidas por `(número de peças − 1) div 4`. Acumulador de 256 inteiros de 16 bits por perspectiva (soma dos pesos das características ativas mais o bias). Camadas seguintes limitadas a 0..127, pesos de 8 bits, soma em 32 bits, divisão por 64; saída dividida por FV_SCALE = 16 (valor relatado por Ronald de Man, não verificado na fonte original). SIMD: SSE2, AVX2 e, se houver, AVX-512.
- **Atualização incremental:** o wiki confirma o esquema. A razão de um lance do rei forçar recálculo (o índice depende da casa do rei) é coerente, mas **não verificada** em fonte primária. O significado de "hm" em HalfKAv2_hm e a conversão float → inteiro (escalas, formato `.nnue`) **não foram encontrados**.
- **Rede simples "(768 → N)×2 → 1"** (fonte secundária, documentação do crate Rust `noru`, **não verificado** como referência de engine): cerca de 30 peças ativas entre 768 entradas (peça × casa), um acumulador por perspectiva, ativação CReLU (corte em [0,1]) ou SCReLU (corte e quadrado). Constantes de quantização lidas: QA = 127, QB = 64 e SCALE = 400 num modelo do Hugging Face (secundário); os valores 255/64/400 de memória **não foram verificados**.
- **Elo** (verificado, CPW): em agosto de 2020 o Fishtest mostrou o NNUE do Stockfish pelo menos 80 Elo acima da avaliação clássica; o modo híbrido deu cerca de 20 Elo. **Não achei número verificado de Elo para uma rede pequena contra uma avaliação escrita à mão.**

## Ferramentas de treino
- **nnue-pytorch** ([GitHub](https://github.com/official-stockfish/nnue-pytorch)): GPL-3.0, Python/PyTorch. O ambiente documentado usa Docker com CUDA 13.x e driver NVIDIA atualizado, ou Conda; CPU "só para testes".
- **Bullet** ([GitHub](https://github.com/jw1912/bullet)): MIT, Rust. Treina em GPU NVIDIA (CUDA), AMD (ROCm) e Apple (Metal); tem exemplo `(768 → N)×2 → 1`. Treino só em CPU e o formato `bulletformat`: **não verificados**.
- **binpack** (especificação do Stockfish, lida): registro com posição, pontuação, resultado, contador de 50 lances e lances em codificação de tamanho variável. Tamanho médio por posição: **não verificado**.
- Viridithas, Koivisto, Caissa e Obsidian: não pesquisados aqui.

## Viabilidade no PC fraco
- **GT 1030** (Pascal, 2 GB): o `nvidia-smi` mostra driver 582,78 e "CUDA 13.0", que é o máximo do driver, **não prova** que a placa é aceita pelo CUDA ou pelo PyTorch atuais. Compatibilidade **não verificada**. Como o treino vai para outro PC, não bloqueia.
- **Dados:** o CPW cita "bilhões de posições" para o Stockfish (fornecidas pelo Leela). Para uma rede pequena e para a taxa de geração por núcleo, **não há número verificado**.
- **Nuvem:** a FAQ oficial do Colab diz que os recursos não são garantidos e os limites mudam. Os "12 horas" do Colab e as "30 horas de GPU por semana" do Kaggle vêm de sites de terceiros (**não verificados**). Ninguém se cadastrou.

## Lacunas
Conversão float → inteiro e escalas exatas; o que é "hm"; taxa de geração por núcleo e tamanho do conjunto para uma rede pequena; compatibilidade da GT 1030; limites oficiais de Colab e Kaggle.
