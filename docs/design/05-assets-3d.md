# 5. Inventário de assets 3D

**Estado**: lista de **especificação**. Nenhum arquivo 3D foi produzido neste pacote — as colunas abaixo descrevem o que encomendar/modelar. Formato padrão: **GLB** (glTF 2.0), materiais PBR metal-rugosidade, texturas **KTX2/BasisU**, geometria com **Draco/Meshopt**. Só ativos próprios ou licenças que permitam redistribuição comercial.

Prioridade: **P0** necessário à nova experiência · **P1** forte ganho · **P2** polimento.

| Asset | Finalidade | Prio. | Triângulos | Mat. | Textura | Instanc. | LOD | Compressão | Animação |
|---|---|---|---|---|---|---|---|---|---|
| Monitor de engenharia (físico) | Setup na garagem | P0 | 3–5 k | 3 (carcaça, tela, LED) | tela 1024×640 dinâmica | não | não | Draco | não (tela atualizada sob demanda) |
| Suporte do monitor + cabos | Integra ao cockpit | P0 | 1–2 k | 1 | 512² | não | não | Draco | não |
| Carro principal (refino de materiais) | Preservar modularidade | P0 | atual (sem aumentar) | reuso | 2048² atlas livery por equipe | não | 3 níveis | Meshopt | rodas, asas, flaps (existentes) |
| Piloto (macacão) | Garagem/grid | P1 | 6–8 k | 3 | 1024² | sim (6 liveries) | 3 (8 k/3 k/800) | Meshopt | idle + sentar (esqueleto 40 ossos) |
| Mecânico | Pit/garagem | P1 | 5–7 k | 2 | 1024² atlas | sim | 3 | Meshopt | 6 clipes (pneu, pistola, sinal, idle) |
| Pistola pneumática | Pit stop | P1 | 800 | 1 | 256² | sim | não | Draco | rotação por transform |
| Carrinho de ferramentas | Garagem | P1 | 1,5–2,5 k | 2 | 512² | sim | não | Draco | gavetas opcionais |
| Suporte de pneus + pilha | Garagem/pit | P1 | 600 | 1 | 512² | sim | 2 | Draco | não |
| Monitores secundários (parede) | Comunicação da equipe | P1 | 400 | 2 | 512² dinâmica | sim | não | Draco | não |
| Equipamento de garagem (macaco, tampa, cones) | Ambientação | P2 | 300–1 k cada | 1 | atlas 1024² | sim | não | Draco | não |
| TecPro (módulo 1 m) | Barreira | P0 | 400 | 1 | 512² (4 adesivos) | **sim (milhares)** | 2 | Draco | não |
| Guard rail (módulo 4 m + poste) | Barreira | P0 | 300 | 1 | 256² | sim | 2 | Draco | não |
| Muro de concreto (módulo 4 m) | Barreira | P0 | 100 | 1 | 512² | sim | 1 | Draco | não |
| Cerca de alambrado (módulo) | Cercamento | P1 | 12 (alfa-test) | 1 | 512² alfa | sim | não | KTX2 | não |
| Placa de distância (300–50 m) | Sinalização | P1 | 40 | 1 | atlas 512² | sim | não | Draco | não |
| Arquibancada (3 módulos) | Cenário | P1 | 1–2 k cada | 2 | 1024² atlas | sim | 3 | Draco | não |
| Público (atlas billboard) | Cenário | P1 | 2 quads/fileira | 1 | 2048² atlas | sim | 2 | KTX2 | UV scroll (sem CPU) |
| Prédios/garagens do circuito | Cenário | P1 | 0,5–3 k | 2 | 1024² atlas | sim | 2 | Draco | não |
| Vegetação (3 espécies) | Cenário | P1 | 80–400 (cards) | 1 | 1024² atlas alfa | **sim** | → billboard a 80 m | KTX2 | vento por shader |
| Placas publicitárias | Patrocínio fictício | P1 | 12 | 1 | atlas 2048² | sim | não | KTX2 | não |
| Asfalto PBR (conjunto) | Superfície | P0 | — | 1 (blend 3 variações) | albedo/normal/ORM 1024² + detail 512² | — | mip + anisotropia | KTX2 | rugosidade por umidade |
| Decals de borracha / zebra | Superfície | P0 | quads | 1 | 512² (1 canal) | sim | não | KTX2 | não |
| Poste de iluminação (noite) | Iluminação | P2 | 150 | 1 emissiva | 256² | sim | 1 | Draco | não |

Total de materiais por cena de circuito: ≤ 28. Atlas compartilhados reduzem trocas de textura.

**Distinção entre conceito e arquivo pronto**
- *Conceito visual*: neste pacote só a direção de arte (documento 01) e os placeholders do protótipo.
- *Arquivo pronto para implementação*: nenhum 3D foi entregue; esta tabela é o briefing de produção. Os SVGs de ícones e diagramas em `assets/svg/` **são** arquivos finais.
