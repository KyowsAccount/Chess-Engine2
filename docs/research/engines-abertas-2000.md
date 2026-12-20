# Adversários de teste de código aberto (≈2000 Elo)

Pesquisa em 17/12/2026. Listas CCRL acessadas em computerchess.org.uk: 40/15 (`/ccrl/4040/`, calculada em 14/12/2026) e Blitz (`/ccrl/404/`, calculada em 12/12/2026).

**Atenção:** a antiga lista "40/4" virou "CCRL Blitz", que hoje é 2'+1". Os números abaixo usam essa lista e a 40/15.

## Candidatas

### 1. Vice 1.0 (64-bit)
- Página oficial: https://github.com/bluefeversoft/vice (série de vídeos do autor). Binário: http://www.bluefever.net/Downloads/Vice10.zip
- CCRL 40/15: 1998 (639 partidas). CCRL Blitz 2'+1": 1976 (1113 partidas).
- Licença: MIT (confirmada pela API do GitHub).
- Binário: o repositório não tem GitHub Releases; o zip está no site do autor. Tamanho e download: não verificado (o HEAD não respondeu).
- UCI: não verificado nesta pesquisa.
- Risco: repositório de série didática, sem releases. Engine fraca para o uso.

### 2. Maxwell 3.1-3 (64-bit)
- Página oficial: https://github.com/eboatwright/Maxwell
- CCRL 40/15: 2009 (630 partidas). CCRL Blitz 2'+1": 1983 (1043 partidas).
- Licença: nenhuma. A API retorna `null` e o repositório não tem arquivo LICENSE. Sem licença não há permissão explícita de uso.
- Binário: https://github.com/eboatwright/Maxwell/releases/tag/v3.1-3 — `Maxwell.v3.1.Patch.3.-.Windows.64-bit.zip` (1.652.719 bytes, .zip), publicado em 23/02/2024.
- UCI: sim, o README lista os comandos uci, isready, ucinewgame, position, go, stop e quit.
- Risco: licença ausente; último push em 18/04/2024.

### 3. RamJet 0.13
- Página: http://www.g-sei.org/ramjet/ (fora do ar durante a pesquisa). Descrição em https://chessprogramming.org/RamJet (autor Edoardo Manino, "UCI compliant").
- CCRL 40/15: 2188 (1095 partidas). CCRL Blitz 2'+1": 2141 (948 partidas).
- Licença, binário Windows e versão atual: não verificado.
- Risco: site fora do ar e nenhum repositório oficial encontrado.

### 4. Feuerstein 0.4.6.1
- CCRL 40/15: 2192 (944 partidas). CCRL Blitz 2'+1": 2124 (1250 partidas).
- Página oficial, licença e binário: não verificado (a busca não encontrou a fonte).

### Descartadas
- Weini 0.0.23/0.0.24 (CCRL 2198 / 2148): repositório https://github.com/tryingsomestuff/Weini sem licença, última release em 2018, só .tar.gz (sem Windows).
- Small Potato 0.7.0 (CCRL 2019 / 1956): GPLv2, mas protocolo XBoard/CECP (não UCI) e última atualização em 2013 (SourceForge).

## Recomendação
**Vice 1.0.** É a única com licença que permite o uso (MIT) e com ratings nas duas listas dentro da faixa (1998 e 1976). Antes de usar, é preciso confirmar que o zip baixa e que a engine fala UCI. Maxwell tem binário oficial e UCI verificados, mas sem licença não dá para usar como juiz sem pedir permissão ao autor.

## Pendências
- Vice: testar o download do zip e o UCI.
- RamJet e Feuerstein: achar a página oficial e a licença, se quiser uma terceira opção.
- Firecrawl: 2 chamadas (1ª com 2 créditos; a 2ª sem contagem visível). Limite de 6 não atingido.
