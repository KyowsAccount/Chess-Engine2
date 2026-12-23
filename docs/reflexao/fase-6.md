# Reflexão antes da Fase 6 (o site), 2026-12-22

**1. O que um profissional de ponta faria que não foi pedido?**
- Uma única fonte de cores e tipos para todas as páginas.
- Testes visuais em 375 px e 1440 px, nos dois temas, e uma partida inteira jogada só no teclado (o Lighthouse não prova isso).
- Não trocaria o motor do site sem remedir os níveis: os Elos publicados foram medidos com o motor antigo.

**2. Material bruto de partida.**
O app de verdade (`app/src/`), os logs de medição (`tools/medicoes/logs/`, `docs/elo.md`), os erros reais de partidas do Lichess (Fase 4) e a lenda do Mapinguari (um olho só, boca na barriga, pés virados para trás) junto com a xilogravura de cordel.

**3. Métodos e ferramentas.**
Skills `frontend-design` e `unslop`; Playwright para capturas e para os testes de ponta a ponta; Lighthouse para acessibilidade; fontes OFL recortadas e embutidas (o app é um arquivo só e não usa CDN); desenho em SVG.

**4. O que mostraria que está certo, além de mim e de você?**
Lighthouse com acessibilidade acima de 95 em todas as páginas e nos dois temas, os testes `app/test/e2e*.cjs` passando de verdade (eles pulam em silêncio sem o Playwright) e a sua aprovação das capturas de desktop e celular.

**O que mudou no plano:** o motor do site só muda em commit separado, depois do SPRT e com os níveis remedidos; a força em `UCI_Elo` e os ganhos de SPRT aparecem separados, porque são escalas diferentes.
