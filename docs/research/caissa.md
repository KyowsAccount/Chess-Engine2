# Caissa
- Repositório: https://github.com/Witek902/Caissa (autor: Michał Witanowski). Descrição no GitHub: "Strong chess engine".
- Licença: MIT (SPDX `MIT`, lido em api.github.com/repos/Witek902/Caissa/license).
- Linguagem: C++ (C++20 segundo o README; build por CMake ou Makefile).
- Commit estudado: master, f5b4b272 (21/11/2026). Última release: 2.0 (19/09/2026). Estudo feito em 17/12/2026.
- Elo CCRL: 3628 no CCRL 40/15 (4 CPU, versão 1.26) e 3745 no CCRL Blitz (8 CPU, versão 1.22), segundo a tabela do README: https://github.com/Witek902/Caissa/blob/master/README.md. Número de partidas: não verificado (a página CCRL não abriu).

## Vantagens que merecem ser incorporadas (ideia (por que) | ganho | custo | pré-requisito)
Busca
- Correction history, tabelas que corrigem a avaliação estática por padrões de peões e de peças (a avaliação clássica erra de forma sistemática) | +6 Elo em 4 threads ao compartilhar as tabelas entre threads: https://github.com/Witek902/Caissa/releases/tag/1.25 | baixo | avaliação estática e paralelismo para o ganho citado.
- Atualizar a correction history quando o melhor lance é captura ruim (SEE) | não verificado isolado (mesma release 1.25) | baixo | SEE.
- Reter history entre buscas (50% para 75%) | +4,34 Elo STC: https://github.com/Witek902/Caissa/releases/tag/1.26 | baixo | history de lances quietos (Mapinguari não tem).
- Aspiration window com média corrida inicializada pela primeira iteração completa, e não por zero | +38 Elo só em buscas de poucos nós fixos; neutro em STC (link 1.26) | baixo | iterative deepening (já existe).
- Ameaças na history (baseado no Berserk) | ganho só no pacote da release, não isolado: https://github.com/Witek902/Caissa/releases/tag/1.13 | médio | history.
- Não atualizar o melhor lance quando o lance pesquisado não supera alfa | release 1.10 diz "cerca de 15 Elo": https://github.com/Witek902/Caissa/releases/tag/1.10 | baixo | nenhum; vale checar o código do Mapinguari.

Poda e extensões (lista no README)
- LMR e null-move | não verificado nesta pesquisa | médio | history bem calibrada (LMR).
- Futility, razoring, ProbCut e singular extensions | não verificado nesta pesquisa | médio a alto | TT com bounds e qsearch sólida.

Tempo (UCI)
- MoveOverhead que de fato reserva tempo | +28 a +63 Elo entre 1+0 e 0,1+0,001: https://github.com/Witek902/Caissa/releases/tag/2.0 | baixo | gerenciamento de tempo.

TT e paralelismo
- Ajuste SMP próprio (cerca de 31 mil partidas a 20+0,2, 8 threads) | +5 Elo em 4 threads: https://github.com/Witek902/Caissa/releases/tag/1.24 | alto | multithread (Lazy SMP ainda não existe no Mapinguari).
- Pré-buscar entradas da correction history junto com a sonda da TT | +2,40 Elo STC (link 1.26) | baixo | correction history.
- TT com páginas grandes e cache de contagem de nós entre iterações (README) | não verificado | baixo a médio | TT.

Treino e NNUE
- Arquitetura atual: (32×768 + 60144 ameaças → 768) × 2 → 16 → 32 → 1, 32 buckets de rei (README) | não verificado isolado | alto | trainer, dados, quantização e SIMD.
- Rede multicamada (2.0) e SCReLU (1.26) | não verificado isolado: https://github.com/Witek902/Caissa/releases/tag/2.0 | alto | o mesmo acima.
- Usar as partidas dos testes SPRT como dados de treino (1.16 somou cerca de 350 M posições): https://github.com/Witek902/Caissa/releases/tag/1.16 | baixo | gerar partidas com a própria engine.
- Descartar partidas de versões antigas (treino progressivo, README) | baixo | versionar os dados.
- Posições extras de um livro de finais (32 M): +50 Elo só naquele livro: https://github.com/Witek902/Caissa/releases/tag/1.26 | médio | ganho específico, não geral.

Testes
- Cada mudança funcional passa por SPRT no OpenBench; mais de 80% das ideias falham (README) | baixo | fastchess (o usuário já autorizou a instalação).
- Gates antes de mesclar: `utils unittest` e `bench` (README) | baixo | comando bench no Mapinguari.

## Desvantagens a evitar
- Treino só em CUDA (GPU NVIDIA); o trainer de CPU foi removido na 2.0: https://github.com/Witek902/Caissa/releases/tag/2.0. Inviável neste PC.
- Rede com 60 mil features de ameaça: treino e inferência mais pesados, sem ganho medido nesta nota.
- Tablebases Syzygy até 7 peças (README): arquivos grandes; tamanho para 6 e 7 peças não verificado, mas 15 GB de disco não bastam para 7.
- O build baixa a rede (.pnn) de outro repositório (Caissa-Nets): depende de rede.
- Ganho marginal: o próprio autor diz que, sem arquitetura nova, ganhar Elo fica mais difícil (release 1.24).
- Escopo extra que o Mapinguari não precisa: FRC/DFRC, multi-PV, NUMA, builds por CPU.
- Grande parte do código recente foi escrita com IA (seção "AI Assistance" do README): revisar antes de aproveitar qualquer trecho.

## Licença e clean-room
- MIT é permissiva: copiar código exige só manter o aviso de copyright e a licença. O Mapinguari também é MIT, então não há conflito.
- Mesmo assim, por regra do projeto, reimplementar as ideias com código próprio. O próprio autor diz que reimplementa ideias de outros motores.
- Não copiar trechos de src/, nem a tabela de parâmetros afinados nem os pesos da rede.

## Fontes consultadas
- README: https://github.com/Witek902/Caissa/blob/master/README.md
- Licença (API): https://api.github.com/repos/Witek902/Caissa/license
- Releases (via gh): https://github.com/Witek902/Caissa/releases (1.10, 1.13, 1.16, 1.24, 1.25, 1.26, 2.0)
- Correction history (CPW, só excerto de busca): https://chessprogramming.org/Static_Evaluation_Correction_History
- Lista CCRL (não abriu; número vem do README): https://www.computerchess.org.uk/ccrl/4040/
